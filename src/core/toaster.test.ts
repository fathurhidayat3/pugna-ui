import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Toaster } from "./toaster.js";

let region: HTMLElement;
const created: Toaster[] = [];

function attach(options?: Parameters<typeof Toaster.attach>[1]) {
  const toaster = Toaster.attach(region, options);
  created.push(toaster);
  return toaster;
}

function makeToast(label = "Saved"): HTMLElement {
  const el = document.createElement("div");
  el.className = "pg-toast";
  el.innerHTML = `<p class="pg-toast__title">${label}</p>
    <button data-pg-dismiss="toast">Close</button>`;
  return el;
}

const live = () => region.querySelectorAll("[data-pg-toast]:not([data-pg-leaving])").length;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `<div class="pg-toast-region" role="region" aria-live="polite"></div>`;
  region = document.querySelector(".pg-toast-region")!;
});

afterEach(() => {
  for (const t of created) t.detach();
  created.length = 0;
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("show", () => {
  it("appends the consumer's node rather than building one", () => {
    const toaster = attach();
    const node = makeToast();
    const handle = toaster.show(node);

    expect(handle.element).toBe(node);
    expect(node.parentElement).toBe(region);
    expect(node.hasAttribute("data-pg-toast")).toBe(true);
  });

  it("auto-dismisses after the duration", () => {
    const toaster = attach({ duration: 3000 });
    toaster.show(makeToast());
    expect(live()).toBe(1);

    vi.advanceTimersByTime(2999);
    expect(live()).toBe(1);

    vi.advanceTimersByTime(2);
    expect(live()).toBe(0);
  });

  it("keeps a toast with duration 0 until dismissed", () => {
    const toaster = attach();
    const handle = toaster.show(makeToast(), { duration: 0 });

    vi.advanceTimersByTime(60_000);
    expect(live()).toBe(1);

    handle.dismiss();
    expect(live()).toBe(0);
  });

  it("trims the OLDEST toast past the limit, never the newest", () => {
    const toaster = attach({ limit: 2, duration: 0 });
    toaster.show(makeToast("first"));
    toaster.show(makeToast("second"));
    toaster.show(makeToast("third"));

    const titles = [...region.querySelectorAll(".pg-toast__title")]
      .filter((t) => !t.closest("[data-pg-leaving]"))
      .map((t) => t.textContent);
    expect(titles).toEqual(["second", "third"]);
  });
});

describe("pausing", () => {
  it("holds the timer while the pointer is over the stack", () => {
    const toaster = attach({ duration: 1000 });
    toaster.show(makeToast());

    vi.advanceTimersByTime(600);
    region.dispatchEvent(new Event("pointerenter"));

    // Well past the original deadline; still there because it is paused.
    vi.advanceTimersByTime(5000);
    expect(live()).toBe(1);

    region.dispatchEvent(new Event("pointerleave"));
    // Only the remaining 400ms should be left, not a fresh 1000ms.
    vi.advanceTimersByTime(399);
    expect(live()).toBe(1);
    vi.advanceTimersByTime(2);
    expect(live()).toBe(0);
  });

  it("marks paused toasts so the stylesheet can freeze a progress indicator", () => {
    const toaster = attach({ duration: 1000 });
    const handle = toaster.show(makeToast());

    region.dispatchEvent(new Event("pointerenter"));
    expect(handle.element.hasAttribute("data-pg-paused")).toBe(true);

    region.dispatchEvent(new Event("pointerleave"));
    expect(handle.element.hasAttribute("data-pg-paused")).toBe(false);
  });

  it("does not resume while focus is still inside the region", () => {
    const toaster = attach({ duration: 1000 });
    const handle = toaster.show(makeToast());
    const button = handle.element.querySelector("button")!;

    region.dispatchEvent(new Event("focusin"));
    // Focus moving to another control INSIDE the region must not resume.
    region.dispatchEvent(
      Object.assign(new Event("focusout"), { relatedTarget: button })
    );
    vi.advanceTimersByTime(5000);
    expect(live()).toBe(1);
  });
});

describe("dismissal", () => {
  it("closes from a dismiss control inside the toast", () => {
    const toaster = attach({ duration: 0 });
    const handle = toaster.show(makeToast());

    handle.element.querySelector<HTMLButtonElement>("[data-pg-dismiss='toast']")!.click();
    expect(live()).toBe(0);
  });

  it("emits pg:toast:dismiss once, even if dismissed twice", () => {
    const toaster = attach({ duration: 0 });
    const handle = toaster.show(makeToast());
    const seen = vi.fn();
    handle.element.addEventListener("pg:toast:dismiss", seen);

    handle.dismiss();
    handle.dismiss();
    expect(seen).toHaveBeenCalledOnce();
  });

  it("clear() empties the stack", () => {
    const toaster = attach({ duration: 0 });
    toaster.show(makeToast());
    toaster.show(makeToast());
    expect(live()).toBe(2);

    toaster.clear();
    expect(live()).toBe(0);
  });
});

describe("detach", () => {
  it("removes outstanding toasts and stops their timers", () => {
    const toaster = attach({ duration: 1000 });
    toaster.show(makeToast());

    toaster.detach();
    expect(live()).toBe(0);

    // A stranded timer firing against a detached toaster would throw here.
    expect(() => vi.advanceTimersByTime(5000)).not.toThrow();
  });

  it("stops responding to dismiss clicks", () => {
    const toaster = attach({ duration: 0 });
    const node = makeToast();
    toaster.show(node);
    toaster.detach();

    // Re-add manually; the Behavior should no longer be listening.
    region.appendChild(node);
    node.removeAttribute("data-pg-leaving");
    node.querySelector<HTMLButtonElement>("[data-pg-dismiss='toast']")!.click();
    expect(node.isConnected).toBe(true);
  });
});
