# Working on Pugna

Orientation for an AI agent picking this repo up cold. Read this first, then
`CONTEXT.md` for vocabulary and `docs/adr/` for the decisions that are settled.

Harness-agnostic: nothing here assumes a particular tool or model.

---

## What Pugna is

A framework-agnostic design system: a themeable stylesheet, a token set, and
headless JavaScript behaviors. It works in server-rendered and client-rendered
apps, in any framework or none.

It is **not** a component framework. Consumers write their own markup and apply
Pugna's classes to it; behaviors attach to DOM the consumer already owns.

Zero runtime dependencies. Do not add one without a very good reason — the
project explicitly chose to hand-write ~200 lines of placement maths rather than
take a positioning library.

---

## Commands

```bash
npm run build        # tokens -> CSS -> JS + types. Fails on a contrast regression.
npm test             # vitest, ~100 tests
npm run typecheck    # tsc --noEmit
npm run dev          # Vite dev server; docs at /preview/index.html
```

`npm run build` runs `build:tokens`, `build:css`, then `build:js`. The token step
regenerates `src/styles/tokens/_ramps.generated.scss` and **exits non-zero if any
shipped colour pairing drops below its WCAG target**, so a build failure there is
a real finding, not a flake.

Windows note: several scripts wrap file writes and tool invocations in a retry
(`scripts/retry.mjs`, `scripts/write-with-retry.mjs`) because antivirus file
locking intermittently fails a write. If you see a transient EBUSY/EPERM, that is
what those exist for — don't remove them.

---

## Layout

```
src/styles/          The stylesheet (Sass -> plain CSS with custom properties)
  tokens/            Primitives, semantic tokens, generated colour ramps
  base/              Reset and typography
  components/        One file per component
src/core/            Headless behaviors (TypeScript, no framework)
  internal/          Shared plumbing: bindings, scroll lock, positioning, floating
scripts/             Build scripts, including the colour-ramp generator
preview/             The documentation site (plain HTML + the shell in _shell.js)
tests/               Contract tests that compile the CSS and assert on it
docs/adr/            Architecture decision records
CONTEXT.md           Glossary. The vocabulary is enforced; read it before naming things.
```

---

## Non-negotiables

These are invariants. Breaking one is a bug even if nothing fails immediately.

1. **Components read only semantic tokens.** Never a raw hex, px, or duration in
   a component file, and never a primitive token either. `--pg-primary-solid-bg`,
   not `--pg-primary-700`. This is what makes theming and dark mode work.

2. **No DOM access at import time.** Behaviors must be importable in Node.
   Call `assertBrowser()` inside the function, and note that a default parameter
   (`root = document`) evaluates *before* the body and defeats the guard.

3. **Every behavior's `detach()` fully reverses `attach()`.** Route listeners and
   attribute writes through `Bindings` (`src/core/internal/bindings.ts`) so
   registration and reversal are the same call.

4. **Behaviors never create component markup.** The consumer owns their DOM.
   `Toaster.show()` takes a node the caller built — that is the pattern to
   follow, not an exception to it.

5. **Everything is prefixed `pg-` and inside `@layer pugna`.** So consumer CSS
   overrides Pugna without `!important`.

6. **Accessibility is not optional.** State lives in ARIA (`aria-expanded`,
   `aria-current`, `aria-selected`), not in styling-only classes. Interactive
   controls are real `<button>`s. Follow the ARIA authoring practices for
   keyboard behaviour.

7. **Prefer the platform.** `<dialog>` over a div, `<details>` over scripted
   accordions, native `<select>` over a scripted listbox, the popover API over a
   hand-managed overlay, `inert` over a hand-rolled focus trap. Most of the
   behaviors here are thin because of this.

---

## Traps this codebase has already hit

Each of these cost real debugging time. Several have a regression test; the test
name is given where one exists.

**Non-animatable properties in an open-state rule.**
`display` is transitioned with `allow-discrete`, so it is held at its open value
until the exit finishes — but any *other* layout property declared only in
`[open]` or `:popover-open` reverts on the first exit frame, while the element is
still visible. `flex-direction: column` in `.pg-modal[open]` made the dialog jump
from 244px to 572px on its way out. Put layout properties in the base rule.
→ `tests/discrete-transitions.test.ts`

**The UA stylesheet for `[popover]`.**
It sets `position`, `inset: 0`, `margin: auto`, `border`, `padding`, **and
`overflow: auto`**. Every popover component must answer all of them. The tooltip
draws its arrow outside its own box, so inherited `overflow: auto` turned that
into scrollable overflow and rendered a real scrollbar — with arrow buttons —
eating 15px of the tooltip's width.
→ `tests/popover-ua-defaults.test.ts`

**`dialog.close()` does not reliably fire `close`.**
The spec *queues* the event rather than firing it synchronously, and some engines
skip it entirely for a programmatic close. Releasing the scroll lock from that
event stranded the lock permanently — the page became unscrollable forever.
Reconcile state idempotently in `close()` instead.
→ `modal.test.ts`, "close is reconciled, not merely observed"

**`getBoundingClientRect()` includes transforms.**
Floating elements animate in with a scale, so measuring them mid-animation
returned a box 3% too small and put end-aligned menus several pixels off. Measure
layout size with `offsetWidth`/`offsetHeight`.
→ `internal/position.test.ts`, "measuring the floating element"

**A custom property's `var()` resolves on the element that declares it.**
`--pg-control-height-md: calc(2.25rem * var(--pg-density))` written on `:root`
resolves `--pg-density` against `:root` and inherits the finished
`calc(2.25rem * 1)`. A subtree setting `--pg-density` could never reach it, so
density silently did nothing at all in every component that used a control
token. Multiply by a scalar at the point of **use**, never where the token is
declared.
→ `tests/density.test.ts`

**The scroll lock is reference counted at module scope.**
Deliberately — stacked modals share one lock. It means a test that opens
something without closing it leaks a count into the next test. Detach everything
in `afterEach`.

**Vite copies `publicDir` into `outDir` even in library mode.**
`publicDir: false` in `vite.config.ts` stops the published package swallowing
whatever sits in `public/`.

**Transitions do not advance in a non-compositing browser pane.**
When verifying computed styles from an automation tool, a transitioned property
reads its *start* value and looks like a bug. Inject
`* { transition: none !important }` before measuring, or you will chase
phantoms — this happened repeatedly.

---

## Adding a component

1. Check `CONTEXT.md` — does a term already exist for this? Use it.
2. `src/styles/components/_name.scss`, wrapped in `@layer pugna.components`.
   Semantic tokens only. Document the anatomy in a header comment.
3. Register it in `src/styles/index.scss`.
4. Behavior only if the platform cannot do it. If you write one:
   `src/core/name.ts`, a private constructor with a static `attach()`, a
   `detach()`, and `Bindings` for everything.
5. Export from `src/core/index.ts`; wire declarative init in
   `src/core/auto-init.ts` if it makes sense without a build step.
6. Tests in `src/core/name.test.ts`. Test *your* logic, not the platform's —
   stub `showModal`, `showPopover` etc. and control their behaviour.
7. Document it: add a section to the right page in `preview/`, and add the entry
   to `preview/_nav.js`. Every page must be reachable from the sidebar.
8. `npm run build && npm test && npm run typecheck`.

### Where a component goes in the docs

Grouped by what it is **for**, not by how it renders — Foundations, Layout,
Actions, Forms, Data display, Feedback, Overlays, Patterns. Menu is under
Actions and Tooltip under Feedback even though both are popovers.

---

## Verifying visual work

Tests catch logic; they do not catch layout. When a change is visible, drive a
real browser and **measure** — read computed styles, rects, and ARIA state rather
than asserting it looks right. Disable transitions first (see the trap above).

The docs site is the test bed: `npm run dev`, then `/preview/index.html`.

---

## Conventions

- Two spaces, no semicolon-free style; TypeScript is `strict` with
  `noUncheckedIndexedAccess`.
- Comments explain **why**, never what. If a line is load-bearing for a
  non-obvious reason, say so — most of the trap list above exists as a comment at
  the site of the fix.
- British/American spelling is mixed in prose (`colour` in comments, `color` in
  token names). Token and API names are American; keep it that way.
- Commit messages: conventional commits, imperative subject, body explaining the
  reasoning. Long bodies are welcome and normal here.
- Do not reference the project's own history in code or docs. Explain why the
  current approach is right on its own terms.

---

## Roadmap

[ROADMAP.md](ROADMAP.md) holds the plan: what is done, what is next and in what
order, what was considered and deliberately rejected, and the known limitations
that are decisions rather than bugs. Read the rejected list before proposing
framework wrapper packages or an icon set — both were declined on purpose.

## State

Shipped components: accordion, alert, badge, button, card, choice controls
(checkbox/radio/switch), drawer, field, input/select/textarea, layout shell,
list, menu, modal, nav, table, tabs, toast, tooltip.

Behaviors: `Modal`, `Menu`, `Tooltip`, `Toaster`, `Tabs`, `Sidebar`,
`PasswordToggle`, `Dismissible`, plus `autoInit`.

Not built yet: avatar, breadcrumb, pagination, progress, skeleton, empty state,
combobox. Docs search and scroll-spy are in progress. No Playwright/axe pass yet.

Nothing is published to npm.
