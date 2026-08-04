import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Modal } from "./modal.js";

/**
 * showModal()/close() are always stubbed here so the tests exercise Pugna's own
 * logic — scroll locking, close negotiation, event emission, teardown — against
 * a platform whose behaviour we control.
 *
 * `firesCloseEvent` matters: the HTML spec has close() QUEUE the close event
 * rather than fire it synchronously, and real engines have been observed not
 * firing it at all for a programmatic close. A Modal that depends on that event
 * to release the page scroll lock strands the lock forever, so both platforms
 * are covered.
 */
function makeDialog({ firesCloseEvent = true } = {}): HTMLDialogElement {
  const dialog = document.createElement("dialog") as HTMLDialogElement;
  dialog.className = "pg-modal";
  dialog.innerHTML = `
    <div class="pg-modal__body">
      <button id="inside">ok</button>
      <button data-pg-dismiss="modal" id="dismiss">Cancel</button>
    </div>`;

  dialog.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  dialog.close = function (this: HTMLDialogElement, returnValue?: string) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    if (returnValue !== undefined) this.returnValue = returnValue;
    if (firesCloseEvent) this.dispatchEvent(new Event("close"));
  };

  document.body.appendChild(dialog);
  return dialog;
}

let dialog: HTMLDialogElement;
const created: Modal[] = [];

/**
 * The scroll lock is reference counted at module scope, deliberately, so that
 * stacked modals share one lock. That means a test which leaves a modal open
 * leaks a count into the next one — so every Modal made here is detached
 * afterwards, exactly as a real consumer's component teardown would.
 */
function attach(target: HTMLDialogElement, options?: Parameters<typeof Modal.attach>[1]) {
  const modal = Modal.attach(target, options);
  created.push(modal);
  return modal;
}

beforeEach(() => {
  document.body.innerHTML = "";
  document.body.style.overflow = "";
  dialog = makeDialog();
});

afterEach(() => {
  for (const modal of created) modal.detach();
  created.length = 0;
  document.body.innerHTML = "";
});

describe("Modal.attach", () => {
  it("rejects anything that is not a <dialog>", () => {
    const div = document.createElement("div");
    expect(() => Modal.attach(div as unknown as HTMLDialogElement)).toThrow(/<dialog>/);
  });

  it("does not open the dialog merely by attaching", () => {
    Modal.attach(dialog);
    expect(dialog.open).toBe(false);
  });
});

describe("open and close", () => {
  it("emits pg:modal:open and pg:modal:close", () => {
    const modal = attach(dialog);
    const opened = vi.fn();
    const closed = vi.fn();
    dialog.addEventListener("pg:modal:open", opened);
    dialog.addEventListener("pg:modal:close", closed);

    modal.open();
    expect(modal.isOpen).toBe(true);
    expect(opened).toHaveBeenCalledOnce();

    modal.close();
    expect(modal.isOpen).toBe(false);
    expect(closed).toHaveBeenCalledOnce();
  });

  it("ignores a second open", () => {
    const modal = attach(dialog);
    const opened = vi.fn();
    dialog.addEventListener("pg:modal:open", opened);
    modal.open();
    modal.open();
    expect(opened).toHaveBeenCalledOnce();
  });

  it("locks page scroll while open and restores it after", () => {
    const modal = attach(dialog);
    modal.open();
    expect(document.body.style.overflow).toBe("hidden");
    modal.close();
    expect(document.body.style.overflow).toBe("");
  });

  it("leaves scroll alone when lockScroll is off", () => {
    const modal = attach(dialog, { lockScroll: false });
    modal.open();
    expect(document.body.style.overflow).toBe("");
    modal.close();
  });

  it("keeps the page locked until the last of two stacked modals closes", () => {
    const second = makeDialog();
    const a = attach(dialog);
    const b = attach(second);

    a.open();
    b.open();
    expect(document.body.style.overflow).toBe("hidden");

    b.close();
    expect(document.body.style.overflow).toBe("hidden");

    a.close();
    expect(document.body.style.overflow).toBe("");
  });
});

describe("close is reconciled, not merely observed", () => {
  it("releases the scroll lock on a platform that never fires close", () => {
    const silent = makeDialog({ firesCloseEvent: false });
    const modal = attach(silent);

    modal.open();
    expect(document.body.style.overflow).toBe("hidden");

    modal.close();
    expect(silent.open).toBe(false);
    expect(document.body.style.overflow).toBe("");
  });

  it("still emits pg:modal:close on a platform that never fires close", () => {
    const silent = makeDialog({ firesCloseEvent: false });
    const modal = attach(silent);
    const closed = vi.fn();
    silent.addEventListener("pg:modal:close", closed);

    modal.open();
    modal.close();
    expect(closed).toHaveBeenCalledOnce();
  });

  it("emits pg:modal:close exactly once when the platform does fire close", () => {
    const modal = attach(dialog);
    const closed = vi.fn();
    dialog.addEventListener("pg:modal:close", closed);

    modal.open();
    modal.close();
    expect(closed).toHaveBeenCalledOnce();
  });

  it("handles a close driven entirely by the platform", () => {
    const modal = attach(dialog);
    const closed = vi.fn();
    dialog.addEventListener("pg:modal:close", closed);

    modal.open();
    dialog.close(); // e.g. a <form method="dialog"> submit
    expect(closed).toHaveBeenCalledOnce();
    expect(document.body.style.overflow).toBe("");
  });
});

describe("close negotiation", () => {
  it("closes on Escape and reports the reason", () => {
    const modal = attach(dialog);
    const reasons: string[] = [];
    dialog.addEventListener("pg:modal:request-close", (e) => {
      reasons.push((e as CustomEvent<{ reason: string }>).detail.reason);
    });

    modal.open();
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));

    expect(reasons).toEqual(["escape"]);
    expect(modal.isOpen).toBe(false);
  });

  it("stays open when request-close is cancelled", () => {
    const modal = attach(dialog);
    dialog.addEventListener("pg:modal:request-close", (e) => e.preventDefault());

    modal.open();
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));

    expect(modal.isOpen).toBe(true);
  });

  it("ignores Escape entirely when closeOnEscape is off", () => {
    const modal = attach(dialog, { closeOnEscape: false });
    const requested = vi.fn();
    dialog.addEventListener("pg:modal:request-close", requested);

    modal.open();
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));

    expect(modal.isOpen).toBe(true);
    expect(requested).not.toHaveBeenCalled();
  });

  it("closes from a dismiss trigger inside the dialog", () => {
    const modal = attach(dialog);
    modal.open();
    dialog.querySelector<HTMLButtonElement>("#dismiss")!.click();
    expect(modal.isOpen).toBe(false);
  });

  it("does not close when a non-dismiss control inside is clicked", () => {
    const modal = attach(dialog);
    modal.open();
    dialog.querySelector<HTMLButtonElement>("#inside")!.click();
    expect(modal.isOpen).toBe(true);
  });
});

describe("detach", () => {
  it("stops responding to events it previously handled", () => {
    const modal = attach(dialog);
    modal.open();
    modal.detach();

    const requested = vi.fn();
    dialog.addEventListener("pg:modal:request-close", requested);
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(requested).not.toHaveBeenCalled();
  });

  it("closes an open dialog and releases the scroll lock", () => {
    const modal = attach(dialog);
    modal.open();
    expect(document.body.style.overflow).toBe("hidden");

    modal.detach();
    expect(dialog.open).toBe(false);
    expect(document.body.style.overflow).toBe("");
  });

  it("is safe to call twice", () => {
    const modal = attach(dialog);
    modal.open();
    modal.detach();
    expect(() => modal.detach()).not.toThrow();
    expect(document.body.style.overflow).toBe("");
  });

  it("does not strand the scroll lock when one of two modals is detached", () => {
    const second = makeDialog();
    const a = attach(dialog);
    const b = attach(second);
    a.open();
    b.open();

    b.detach();
    expect(document.body.style.overflow).toBe("hidden");

    a.detach();
    expect(document.body.style.overflow).toBe("");
  });
});
