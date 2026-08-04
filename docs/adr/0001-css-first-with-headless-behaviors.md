---
status: accepted
---

# CSS-first classes with headless behaviors, not Web Components

Pugna must work in server-rendered and client-rendered apps across any
framework. We ship a stylesheet of prefixed classes plus framework-free
JavaScript Behaviors that attach to DOM the Consumer already owns — not custom
elements. A Consumer's server can render final HTML with our classes on it, and
the stylesheet applies at first paint with no JavaScript involved at all.

## Considered options

**Web Components.** The obvious answer to "framework agnostic", and rejected
deliberately, because a future reader will otherwise suggest it again:

- Custom elements only upgrade after their JavaScript loads. On an SSR page that
  means a flash of unstyled content and layout shift on every page load — the
  exact problem a design system should not introduce.
- Server rendering them requires Declarative Shadow DOM, which is still awkward
  and does not remove the upgrade step.
- Shadow DOM makes Consumer-side style overrides hard on purpose, which fights
  the "rebrandable" goal.
- Form-associated elements need `ElementInternals` to participate in a native
  `<form>`; every input in the system pays that cost.
- React below 19 passes objects and events to custom elements poorly, and they
  do not work in React Server Components.

**CSS-only, no JavaScript.** Rejected: modals, tabs, comboboxes, and menus
cannot meet keyboard and screen-reader requirements without focus management.
The checkbox-hack versions of these are inaccessible.

## Consequences

- Behaviors must have no import-time side effects. v1's JavaScript ran
  `document.querySelectorAll` at module scope, which throws during SSR. All
  work now happens inside an explicit attach call.
- Every Behavior must return a detach that fully reverses itself, so client-side
  routing and component unmount do not leak listeners or trap focus.
- Consumers own their markup, so our documented anatomy is a contract we can
  only enforce through documentation and dev-time warnings.
- Framework wrappers (React/Vue/Svelte) remain possible later as thin layers
  over the same CSS and Behaviors, without redesigning anything.
