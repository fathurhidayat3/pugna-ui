import { Bindings, assertBrowser, type Behavior } from "./internal/bindings.js";
import { Modal } from "./modal.js";
import { PasswordToggle } from "./password-toggle.js";
import { Dismissible } from "./dismissible.js";
import { Sidebar } from "./sidebar.js";
import { Tabs } from "./tabs.js";
import { Menu } from "./menu.js";
import { Tooltip } from "./tooltip.js";

/**
 * Attaches Behaviors declaratively, for consumers with no build step and no
 * component lifecycle — the plain-HTML and server-rendered-template case.
 *
 * Applications built on a framework should attach explicitly instead, so that
 * detach lines up with component unmount.
 *
 *   <button data-pg-modal="#confirm">Delete</button>
 *   <dialog class="pg-modal" id="confirm"> ... </dialog>
 */

/**
 * Dialog -> its attached Modal. Triggers must open through the Behavior rather
 * than calling showModal() themselves, or the scroll lock and events are
 * skipped and the two paths drift apart.
 */
const attached = new WeakMap<HTMLDialogElement, Modal>();
const attachedToggles = new WeakSet<Element>();

export interface AutoInitResult {
  behaviors: Behavior[];
  detach(): void;
}

export function autoInit(scope?: ParentNode): AutoInitResult {
  // Deliberately not a default parameter: `scope = document` would be
  // evaluated before the function body and throw a bare ReferenceError during
  // server rendering, before the guard below could explain what went wrong.
  assertBrowser("autoInit");
  const root: ParentNode = scope ?? document;

  const bindings = new Bindings();
  const behaviors: Behavior[] = [];

  for (const dialog of root.querySelectorAll<HTMLDialogElement>("dialog.pg-modal")) {
    // Scanning twice must not double-bind; this is what makes autoInit safe to
    // call again after markup is injected.
    if (attached.has(dialog)) continue;

    const modal = Modal.attach(dialog, {
      closeOnEscape: dialog.dataset.pgCloseOnEscape !== "false",
      closeOnBackdrop: dialog.dataset.pgCloseOnBackdrop !== "false",
    });
    attached.set(dialog, modal);
    behaviors.push(modal);
    bindings.add(() => {
      modal.detach();
      attached.delete(dialog);
    });
  }

  // Floating components are wired from the trigger, which names its target.
  for (const trigger of root.querySelectorAll<HTMLElement>("[data-pg-menu]")) {
    if (attachedToggles.has(trigger)) continue;
    const menu = document.querySelector<HTMLElement>(trigger.dataset.pgMenu!);
    if (!menu) {
      console.warn(`Pugna: no menu matches "${trigger.dataset.pgMenu}".`, trigger);
      continue;
    }
    const behavior = Menu.attach(trigger, menu, {
      placement: (trigger.dataset.pgPlacement as never) ?? undefined,
    });
    attachedToggles.add(trigger);
    behaviors.push(behavior);
    bindings.add(() => {
      behavior.detach();
      attachedToggles.delete(trigger);
    });
  }

  for (const trigger of root.querySelectorAll<HTMLElement>("[data-pg-tooltip]")) {
    if (attachedToggles.has(trigger)) continue;
    const tip = document.querySelector<HTMLElement>(trigger.dataset.pgTooltip!);
    if (!tip) {
      console.warn(`Pugna: no tooltip matches "${trigger.dataset.pgTooltip}".`, trigger);
      continue;
    }
    const behavior = Tooltip.attach(trigger, tip, {
      placement: (trigger.dataset.pgPlacement as never) ?? undefined,
    });
    attachedToggles.add(trigger);
    behaviors.push(behavior);
    bindings.add(() => {
      behavior.detach();
      attachedToggles.delete(trigger);
    });
  }

  for (const group of root.querySelectorAll<HTMLElement>(".pg-tabs")) {
    if (attachedToggles.has(group)) continue;
    try {
      const tabs = Tabs.attach(group, {
        activation: group.dataset.pgActivation === "manual" ? "manual" : "automatic",
      });
      attachedToggles.add(group);
      behaviors.push(tabs);
      bindings.add(() => {
        tabs.detach();
        attachedToggles.delete(group);
      });
    } catch (error) {
      console.warn("Pugna:", (error as Error).message, group);
    }
  }

  for (const app of root.querySelectorAll<HTMLElement>(".pg-app")) {
    if (attachedToggles.has(app)) continue;
    const sidebar = Sidebar.attach(app);
    attachedToggles.add(app);
    behaviors.push(sidebar);
    bindings.add(() => {
      sidebar.detach();
      attachedToggles.delete(app);
    });
  }

  for (const alert of root.querySelectorAll<HTMLElement>(".pg-alert--dismissible")) {
    if (attachedToggles.has(alert)) continue;
    const dismissible = Dismissible.attach(alert);
    attachedToggles.add(alert);
    behaviors.push(dismissible);
    bindings.add(() => {
      dismissible.detach();
      attachedToggles.delete(alert);
    });
  }

  for (const button of root.querySelectorAll<HTMLButtonElement>(
    "button[data-pg-password-toggle]"
  )) {
    if (attachedToggles.has(button)) continue;
    try {
      const toggle = PasswordToggle.attach(button);
      attachedToggles.add(button);
      behaviors.push(toggle);
      bindings.add(() => {
        toggle.detach();
        attachedToggles.delete(button);
      });
    } catch (error) {
      // One misconfigured toggle must not abort the whole scan.
      console.warn("Pugna:", (error as Error).message, button);
    }
  }

  // Delegated, so triggers added to the DOM later still work without rescanning.
  bindings.on<ParentNode & EventTarget, MouseEvent>(
    root as ParentNode & EventTarget,
    "click",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const trigger = target.closest<HTMLElement>("[data-pg-modal]");
      if (!trigger) return;

      const selector = trigger.dataset.pgModal;
      if (!selector) return;

      const dialog = document.querySelector<HTMLDialogElement>(selector);
      if (!(dialog instanceof HTMLDialogElement)) {
        console.warn(`Pugna: no <dialog> matches "${selector}".`);
        return;
      }
      event.preventDefault();
      // Go through the Behavior so the scroll lock and events happen; fall back
      // only if this dialog was never scanned.
      const modal = attached.get(dialog);
      if (modal) modal.open();
      else dialog.showModal();
    }
  );

  return {
    behaviors,
    detach: () => bindings.destroy(),
  };
}
