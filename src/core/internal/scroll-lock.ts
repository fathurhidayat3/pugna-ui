/**
 * Page scroll lock, reference counted.
 *
 * Counted because modals stack: a confirm dialog opened from inside a drawer
 * must not unlock the page when only it closes. The count lives at module
 * scope so every Behavior in the app shares one lock.
 */

let locks = 0;
let restore: (() => void) | null = null;

/** Width of the classic scrollbar, or 0 on overlay-scrollbar platforms. */
function scrollbarWidth(): number {
  return window.innerWidth - document.documentElement.clientWidth;
}

export function lockScroll(): void {
  if (typeof document === "undefined") return;

  if (locks === 0) {
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingInlineEnd;
    const gap = scrollbarWidth();

    body.style.overflow = "hidden";
    // Without this the page visibly jolts sideways as the scrollbar vanishes.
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
