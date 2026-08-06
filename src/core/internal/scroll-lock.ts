/**
 * Page scroll lock, reference counted.
 *
 * Counted because modals stack: a confirm dialog opened from inside a drawer
 * must not unlock the page when only it closes. The count lives at module
 * scope so every Behavior in the app shares one lock.
 */

let locks = 0;
let restore: (() => void) | null = null;

export function lockScroll(): void {
  if (typeof document === "undefined") return;

  if (locks === 0) {
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingInlineEnd;

    /**
     * Measure what hiding the overflow actually did to the content, rather
     * than inferring it from the scrollbar's width. The two are not the same
     * number, and the difference decides whether compensating is a fix or a
     * bug.
     *
     * The base reset asks for a stable scrollbar gutter, so the gutter outlives
     * the lock and the content box does not move at all — measured, with the
     * lock applied and no compensation: body 1011px before, 1011px locked.
     * Padding by the scrollbar's width there would shift the page 15px on the
     * way IN, which is the jolt this exists to prevent, pointing the other way.
     * A consumer who overrides the gutter gets a real 15px, and the same line
     * compensates for it. Overlay-scrollbar platforms are the same case at 0.
     *
     * `offsetWidth`, not a rect: a rect includes transforms, and a transformed
     * page would report a gap that layout never had.
     */
    const before = body.offsetWidth;
    body.style.overflow = "hidden";
    const gap = body.offsetWidth - before;

    // Only when the content really did reclaim the scrollbar's space.
    if (gap > 0) {
      const current = parseFloat(getComputedStyle(body).paddingInlineEnd) || 0;
      body.style.paddingInlineEnd = `${current + gap}px`;
    }

    restore = () => {
      body.style.overflow = previousOverflow;
      body.style.paddingInlineEnd = previousPadding;
    };
  }

  locks++;
}

export function unlockScroll(): void {
  if (locks === 0) return;
  locks--;
  if (locks === 0) {
    restore?.();
    restore = null;
  }
}
