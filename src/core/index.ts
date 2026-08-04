/**
 * Pugna behaviors.
 *
 * Framework-free interaction logic that attaches to DOM the consumer already
 * owns. Nothing in this module touches `document` at import time, so importing
 * it during server rendering is safe — see docs/adr/0001.
 */

export { Modal } from "./modal.js";
export type { ModalOptions, ModalCloseReason } from "./modal.js";

export { Menu } from "./menu.js";
export type { MenuOptions } from "./menu.js";

export { Tooltip } from "./tooltip.js";
export type { TooltipOptions } from "./tooltip.js";

export type { Placement, Side, Alignment } from "./internal/position.js";
export { computePosition } from "./internal/position.js";

export { Toaster } from "./toaster.js";
export type { ToasterOptions, ToastOptions, ToastHandle } from "./toaster.js";

export { Tabs } from "./tabs.js";
export type { TabsOptions } from "./tabs.js";

export { Sidebar } from "./sidebar.js";
export type { SidebarOptions, SidebarMode, SidebarState } from "./sidebar.js";

export { Dismissible } from "./dismissible.js";
export type { DismissibleOptions } from "./dismissible.js";

export { PasswordToggle } from "./password-toggle.js";
export type { PasswordToggleOptions } from "./password-toggle.js";

export { autoInit } from "./auto-init.js";
export type { AutoInitResult } from "./auto-init.js";

export type { Behavior } from "./internal/bindings.js";

export const version = "2.0.0-alpha.0";
