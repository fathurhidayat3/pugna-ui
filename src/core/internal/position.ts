/**
 * Placement maths for floating elements.
 *
 * Deliberately not a dependency. Pugna needs three behaviours — offset, flip to
 * the opposite side when there is no room, and shift along the cross axis to
 * stay on screen — which is a fraction of what a general positioning library
 * does. CSS anchor positioning will replace this entirely once it is available
 * everywhere; keeping it small keeps that removal cheap.
 *
 * Coordinates are viewport-relative and meant to be applied with
 * `position: fixed`, which is what a top-layer popover uses anyway. That avoids
 * having to reason about offset parents, transformed ancestors, or scroll
 * containers.
 */

export type Side = "top" | "bottom" | "left" | "right";
export type Alignment = "start" | "end";
export type Placement = Side | `${Side}-${Alignment}`;

export interface PositionOptions {
  placement?: Placement;
  /** Gap between the reference and the floating element, in pixels. */
  offset?: number;
  /** Minimum gap between the floating element and the viewport edge. */
  padding?: number;
  /** Allow flipping to the opposite side when the preferred one does not fit. */
  flip?: boolean;
  /** Allow sliding along the cross axis to stay within the viewport. */
  shift?: boolean;
  /** Size of the arrow, so the flip calculation accounts for it. */
  arrowSize?: number;
}

export interface PositionResult {
  x: number;
  y: number;
  /** The placement actually used, which may differ from the one requested. */
  placement: Placement;
  /** Offset of the arrow along the floating element's cross axis, in pixels. */
  arrow: number;
}

const OPPOSITE: Record<Side, Side> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

function split(placement: Placement): [Side, Alignment | null] {
  const [side, alignment] = placement.split("-") as [Side, Alignment | undefined];
  return [side, alignment ?? null];
}

const isVertical = (side: Side) => side === "top" || side === "bottom";

/** Where the floating box sits for a given side and alignment, before clamping. */
function coordsFor(
  side: Side,
  alignment: Alignment | null,
  reference: DOMRect,
  floating: { width: number; height: number },
  offset: number
): { x: number; y: number } {
  let x = 0;
  let y = 0;

  switch (side) {
    case "top":
      y = reference.top - floating.height - offset;
      break;
    case "bottom":
      y = reference.bottom + offset;
      break;
    case "left":
      x = reference.left - floating.width - offset;
      break;
    case "right":
      x = reference.right + offset;
      break;
  }

  if (isVertical(side)) {
    if (alignment === "start") x = reference.left;
    else if (alignment === "end") x = reference.right - floating.width;
    else x = reference.left + reference.width / 2 - floating.width / 2;
  } else {
    if (alignment === "start") y = reference.top;
    else if (alignment === "end") y = reference.bottom - floating.height;
    else y = reference.top + reference.height / 2 - floating.height / 2;
  }

  return { x, y };
}

/** How far a box at these coordinates spills outside the viewport. */
function overflowOf(
  x: number,
  y: number,
  floating: { width: number; height: number },
  viewport: { width: number; height: number },
  padding: number
) {
  return {
    top: padding - y,
    left: padding - x,
    bottom: y + floating.height - (viewport.height - padding),
    right: x + floating.width - (viewport.width - padding),
  };
}

export function computePosition(
  reference: Element,
  floating: HTMLElement,
  options: PositionOptions = {}
): PositionResult {
  const {
    placement = "bottom",
    offset = 8,
    padding = 8,
    flip = true,
    shift = true,
    arrowSize = 0,
  } = options;

  // The reference is measured visually: where it actually appears is where the
  // floating element must point, transforms included.
  const referenceRect = reference.getBoundingClientRect();

  /**
   * The floating element is measured by LAYOUT size, not by its rect.
   *
   * getBoundingClientRect includes transforms, and these elements animate in
   * with a scale. Measuring mid-animation returned a box ~3% too small, which
   * fed a wrong width into end-alignment, flip decisions, shift clamping and
   * the arrow offset — so a menu aligned to its trigger's trailing edge landed
   * several pixels off and settled into place as the animation finished.
   * offsetWidth/offsetHeight are unaffected by transforms.
   *
   * They are zero for a non-rendered or non-HTML element, where the rect is the
   * only thing left to go on.
   */
  const floatingRect = floating.getBoundingClientRect();
  const size = {
    width: floating.offsetWidth || floatingRect.width,
    height: floating.offsetHeight || floatingRect.height,
  };
  const viewport = {
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  };

  let [side, alignment] = split(placement);
  const gap = offset + arrowSize;

  let { x, y } = coordsFor(side, alignment, referenceRect, size, gap);

  if (flip) {
    const overflow = overflowOf(x, y, size, viewport, padding);
    // Only the main axis is a flip decision; the cross axis is what shift is for.
    const spills = overflow[side] > 0;

    if (spills) {
      const opposite = OPPOSITE[side];
      const candidate = coordsFor(opposite, alignment, referenceRect, size, gap);
      const candidateOverflow = overflowOf(candidate.x, candidate.y, size, viewport, padding);

      // Flip only if the other side is genuinely better, so a tooltip larger
      // than the viewport does not oscillate.
      if (candidateOverflow[opposite] < overflow[side]) {
        side = opposite;
        x = candidate.x;
        y = candidate.y;
      }
    }
  }

  if (shift) {
    if (isVertical(side)) {
      const maxX = viewport.width - size.width - padding;
      x = Math.min(Math.max(x, padding), Math.max(padding, maxX));
    } else {
      const maxY = viewport.height - size.height - padding;
      y = Math.min(Math.max(y, padding), Math.max(padding, maxY));
    }
  }

  // The arrow tracks the reference's centre even after shifting, then stays
  // inside the floating box so it never pokes out of a rounded corner.
  let arrow = 0;
  if (arrowSize > 0) {
    if (isVertical(side)) {
      const centre = referenceRect.left + referenceRect.width / 2;
      arrow = centre - x;
      arrow = Math.min(Math.max(arrow, arrowSize), size.width - arrowSize);
    } else {
      const centre = referenceRect.top + referenceRect.height / 2;
      arrow = centre - y;
      arrow = Math.min(Math.max(arrow, arrowSize), size.height - arrowSize);
    }
  }

  return {
    x: Math.round(x),
    y: Math.round(y),
    placement: (alignment ? `${side}-${alignment}` : side) as Placement,
    arrow: Math.round(arrow),
  };
}

/**
 * Keeps a floating element positioned while it is open.
 *
 * Scroll is listened for in the capture phase so that scrolling ANY ancestor
 * updates the position, not only the window — a menu inside a scrolling table
 * would otherwise drift away from its trigger.
 */
export function autoPosition(
  reference: Element,
  floating: HTMLElement,
  options: PositionOptions,
  onUpdate: (result: PositionResult) => void
): () => void {
  let frame = 0;

  const apply = () => onUpdate(computePosition(reference, floating, options));

  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(apply);
  };

  /**
   * The first placement is synchronous, deliberately.
   *
   * Throttling it through requestAnimationFrame left the popover painted at the
   * UA's default position — pinned to the top of the viewport — for one frame
   * before it jumped to the trigger. Subsequent updates stay throttled, since
   * those fire on scroll and resize where coalescing is what we want.
   */
  apply();

  window.addEventListener("scroll", update, { capture: true, passive: true });
  window.addEventListener("resize", update, { passive: true });

  // Catches the floating element changing size while open — a menu filtering
  // its items, or a tooltip whose text is swapped.
  const observer =
    typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
  observer?.observe(floating);
  observer?.observe(reference);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", update, { capture: true });
    window.removeEventListener("resize", update);
    observer?.disconnect();
  };
}
