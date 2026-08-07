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
npm test             # vitest, ~195 tests
npm run typecheck    # tsc --noEmit
npm run dev          # Vite dev server; docs at /preview/index.html
npm run build:site   # Assembles _site/ — what any static host publishes
node bin/pugna.mjs check preview index.html   # every pg- class used is one that exists
```

Run that last one after touching markup anywhere in this repo. A class the
stylesheet does not define renders unstyled with an empty console, so no linter,
type checker or test sees it — it found `pg-alert--dismissible` on a working
demo, inert, on its first run.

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
                     Patterns load _preview.js instead: the harness that keeps
                     theme and scheme controls OUT of the pattern's own chrome.
templates/           Starter pages `pugna page` copies into a consumer project.
                     Unlike preview/, these carry no `pat-` class: every class
                     is either one the stylesheet ships or one the file defines
                     itself. templates.test.ts enforces both.
tests/               Contract tests that compile the CSS and assert on it
docs/adr/            Architecture decision records
CONTEXT.md           Glossary. The vocabulary is enforced; read it before naming things.
llms.txt             For an agent building WITH Pugna, not on it: the rules that
                     decide how classes combine. Hand-written, and its class
                     names are asserted against the stylesheet.
llms-full.txt        Every component and its markup, generated from the docs.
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

**A component composed on top of another ties it on specificity.**
A drawer is `class="pg-modal pg-drawer pg-drawer--end"`, and every rule it has
is an override of one the modal already wrote. Both files sit in
`pugna.components`, so a bare `.pg-drawer` rule ties `.pg-modal` and the winner
falls through to registration order — which is alphabetical, so drawer is
emitted first and lost every contested declaration. The drawer rendered as a
centred dialog that scaled in from the middle of the screen. Nothing failed; the
component simply was not the component. Name both classes in the selector.
→ `tests/cascade-order.test.ts`

**A comment described behaviour that no rule implemented.** `_avatar.scss` said
the stacked group reversed its paint order "so earlier avatars sit on top —
otherwise each one is obscured by the next". Nothing in the file did it, so each
avatar *was* obscured by the next: the overlap plus the 2px ring ate the side of
the circle holding the second of two initials, and "FH AK DP" rendered as
"F A D". It survived because a stack of overlapping circles looks like a stack
of overlapping circles either way — the defect was in what you could read, not
in what you could see. Two lessons, and the second is the expensive one: CSS
cannot count siblings from the end, so a reversed paint order has to be
enumerated; and a comment stating an invariant is not evidence the invariant
holds. Grep the file for the rule before believing it.
→ `tests/avatar-stack.test.ts`

**A local custom property declared on the component cannot be set from
outside.** `--pg-fab-inset` was written on `.pg-btn.pg-fab` itself, and a value
on the element beats an inherited one — so a page could never lift the button
clear of a bottom bar without reaching the button directly, which is exactly the
case where the thing doing the lifting does not know the button exists. A knob
meant to be turned from above is a `var()` **fallback**, not a declaration.

**`overscroll-behavior: contain` on a code block stops the page.** It was added
to keep a listing scrolled to its horizontal end from handing the gesture on —
real, and worth containing. On the block axis it means a wheel over any code
block halts the document, including the majority with nothing to scroll
vertically, so a reader has to move the pointer off the sample to carry on.
Contain the axis with the problem: `overscroll-behavior-x`.

**`100vw` is wider than the page.** It counts the classic scrollbar, so a panel
told to fill the width resolves ~15px past the edge it is anchored to and hangs
off-screen. Use a percentage of the containing block.

**The scroll lock measured the scrollbar, not the page.**
`lockScroll()` hides the page's overflow and padded the body by
`innerWidth - clientWidth` to stand still. Two different numbers: with a stable
scrollbar gutter the content never moves, and padding it by the scrollbar's
width introduces the jolt the padding exists to prevent. It also released
synchronously with `close()`, so the reclaimed 15px landed mid-exit, while the
dialog was still visible and re-centring against a viewport that had just
changed width — it slid from x=265 to x=257 on its way out. Measure what hiding
the overflow did to `body.offsetWidth`, and hold the gutter so it does nothing.
→ `src/core/internal/scroll-lock.test.ts`, `tests/scrollbar-gutter.test.ts`

**A declared colour beats an inherited one, so base-layer colours defeat
inversion.** `_typography.scss` painted `h1`–`h6` with
`color: var(--pg-text-default)`. `.pg-card--inverse` sets
`color: var(--pg-text-inverse)` on the card and the title never listened — in
the light scheme it painted itself the same `neutral-900` the inverse surface
uses as its *background*, so the title was not low-contrast but exactly
invisible, and the dark scheme mirrored it. Headings inherit now. The token
contract could not catch this: the build verifies that `--pg-surface-inverse`
and `--pg-text-inverse` pair at AA, and they do — what was wrong is which token
the component applied.

**`em` resolves against the element that declares it, not the one you mean.**
The choice controls centred themselves on their label with
`calc((var(--pg-leading-snug) * 1em - var(--pg-choice-size)) / 2)`. The `em` is
on the `<input>`, and the reset gives form controls `font: inherit`, so it
measured the 16px inherited from the row while aligning to a 14px label — every
checkbox, radio and switch sat 1.85px low. Name the size you are aligning to
(`var(--pg-text-sm)`); a relative unit silently measures the wrong element. This
is the same shape as the density trap above.

**A rail is icon-only, and that is a contract.**
`.pg-app[data-pg-sidebar="collapsed"]` shrinks the sidebar to 60px and hides the
labels. A nav whose items carry no `.pg-nav__icon` therefore collapses to a
column of blank rows — which is what this project's own documentation sidebar
did. A text nav opts out with `.pg-app--no-rail`, and every rail rule carries
`:not(.pg-app--no-rail)` so the collapsed state is inert rather than undone
downstream.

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

This is the definition of done. Items marked **[auto]** are enforced by a test
and will fail the build; everything else is on you, so read those twice.

### 1. Before writing anything

- [ ] Check `CONTEXT.md`. If a term exists for this concept, use it. If the
      component introduces a new one, add it there — that file is a glossary,
      not a spec, so no implementation detail goes in it.
- [ ] Ask whether the platform already does this. `<dialog>`, `<details>`,
      `<progress>`, `popover`, and a plain `<select>` each removed an entire
      behavior from this library. A component built on a native element gets
      focus handling, keyboard support, and assistive-technology semantics that
      are correct without being written.
- [ ] Check `ROADMAP.md` under *Considered and deliberately not doing* before
      building something adjacent.

### 2. Styles — `src/styles/components/_name.scss`

- [ ] Header comment documenting the **anatomy** (the class structure) and any
      decision a reader would otherwise undo.
- [ ] Wrapped in `@layer pugna.components`.
- [ ] Every class prefixed `pg-`.
- [ ] **Semantic tokens only.** No hex, no raw px, no `oklch()` in a component.
      If you need a value that does not exist, add a token.
- [ ] Variant, intent, and size are **separate axes**. Intent classes assign
      local custom properties; variant classes decide which to paint with. Seven
      intents times four variants is eleven rules this way, not twenty-eight —
      see `_button.scss`.
- [ ] **Logical properties** throughout: `inline-size`, `padding-inline`,
      `inset-inline-start`. Never `left`/`right`/`width`.
- [ ] **[auto]** Density applied **at the point of use** —
      `calc(var(--pg-control-height-md) * var(--pg-density))`. A custom property
      resolves `var()` against the element that *declares* it, so a token
      pre-multiplying density at `:root` bakes in `1` and silently ignores every
      subtree override — `tests/density.test.ts`.
- [ ] Container queries where the component should respond to **its own** width.
      A media query is right only for the viewport itself.
- [ ] Any animation answers `prefers-reduced-motion`. Keep the element visible;
      remove only the movement.
- [ ] **[auto]** If it transitions `display` with `allow-discrete`, no
      non-animatable layout property (`flex-direction`, `position`,
      `grid-auto-flow`) may live in the open-state rule —
      `tests/discrete-transitions.test.ts`.
- [ ] **[auto]** If it becomes a popover, answer every UA default: `inset`,
      `margin`, `overflow`, `border`, `padding`, and add it to
      `POPOVER_COMPONENTS` in `tests/popover-ua-defaults.test.ts`.
- [ ] Register in `src/styles/index.scss`, alphabetically.

### 3. Behavior — only if the platform cannot do it

Drawer and accordion have none. That is the goal, not a shortcut.

- [ ] `src/core/name.ts`: private constructor, static `attach()`, `detach()`.
- [ ] **Nothing touches the DOM at import time.** Call `assertBrowser()` inside
      the function body — not via a default parameter, which is evaluated before
      the guard can run.
- [ ] Every listener and attribute write goes through `Bindings`, so `detach()`
      reverses them without a separate teardown list to forget.
- [ ] `detach()` is idempotent and restores attributes to their prior state,
      including their absence.
- [ ] Events are `pg:<component>:<event>`, bubbling. A cancelable event is named
      as a request (`pg:modal:request-close`) and carries a `reason`.
- [ ] Do not depend on a single event to reconcile state. Platform events can be
      queued or absent; make the state transition idempotent and call it from
      every path.
- [ ] Keyboard support follows the ARIA authoring practices for that pattern.
- [ ] Export from `src/core/index.ts`. Wire `src/core/auto-init.ts` if it is
      usable without a build step.

### 4. Tests

- [ ] `src/core/name.test.ts` covers **your** logic, not the platform's. Stub
      `showModal`/`showPopover` and control what they do — including making them
      behave badly.
- [ ] Teardown detaches every behavior. Module-level state (the scroll lock is
      reference counted) leaks between tests otherwise.
- [ ] Prove a new guard fails when the fix is removed. Two checks in this repo
      passed while the thing they checked was genuinely broken.

### 5. Documentation

- [ ] A section on the right page in `preview/`, grouped by what the component
      is **for** — Foundations, Layout, Actions, Forms, Data display, Feedback,
      Overlays, Patterns. Menu sits under Actions and Tooltip under Feedback
      even though both are popovers.
- [ ] An entry in `preview/_nav.js`. Nothing may be reachable only by URL.
- [ ] **[auto]** A code snippet for **every variant**, not only the base
      component — `tests/docs-snippets.test.ts`. A reader who can see the avatar
      group and cannot copy it has been shown nothing.
- [ ] **[auto]** Snippets are escaped. An unescaped `<` renders a live button
      where its source should be.
- [ ] Snippets are written, not pasted from the demo: minimum markup, plus the
      parts that are easy to get wrong.
- [ ] `node scripts/build-docs-index.mjs` so search finds it. `npm run build`
      does this and regenerates `llms-full.txt` from the same pages, so the
      agent-facing reference cannot drift from the documentation.

### 6. Before calling it done

- [ ] `npm run build && npm test && npm run typecheck`.
- [ ] Drive it in a real browser and **measure** — see *Verifying visual work*.
      Tests do not catch layout.
- [ ] Check it in both colour schemes and at least one non-default theme.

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

Shipped components: accordion, alert, avatar, badge, breadcrumb, button, card,
choice controls (checkbox/radio/switch), code block, divider, drawer, empty
state, field, file input, floating action button, input/select/textarea, kbd,
layout shell, list, menu, modal, nav, pagination, progress, range, skeleton,
spinner, table, tabs, toast, tooltip.

The code block ships colour slots and no lexer — `data-pg-token` on a span,
filled by whatever produced the highlighted output. The FAB is composed on the
button, so every rule in `_fab.scss` names `.pg-btn` as well.

Behaviors: `Modal`, `Menu`, `Tooltip`, `Toaster`, `Tabs`, `Sidebar`,
`PasswordToggle`, `Dismissible`, plus `autoInit`. Drawer and accordion
deliberately have none.

Utilities: `.pg-visually-hidden` and its focusable variant, in the utilities
layer. That layer is for accessibility helpers only; everything else is a
component.

Not built yet: combobox — the last one, and deliberately last, since it is the
component most often shipped broken.

Automated guards, and what they do **not** cover. The token build verifies 290
contrast pairings. Nine CSS contract tests compile the stylesheet and assert on
it: `density` (tokens stay unscaled and components apply the scalar themselves),
`discrete-transitions`, `popover-ua-defaults`, `docs-snippets`, `cascade-order`
(a composed component's overrides actually win), `scrollbar-gutter`,
`no-bundled-assets` (the package names a typeface and ships none — ADR 0004),
`inverse-surface` (a surface that inverts hands its text tier over), and
`os-dark-scheme` (a treatment that exists because the surface is dark also runs
when dark came from the OS rather than from an attribute).

None of them catch a missing label, a broken focus order, or a layout defect.
That is what the outstanding Playwright/axe pass is for; until it exists, those
are found by measuring in a browser or not at all.

Published to npm as `pugna-ui`. A version tag is the whole release:
`.github/workflows/release.yml` builds, tests and publishes from it through
trusted publishing, so no token exists anywhere and provenance is attached
automatically. `npm publish` runs `prepack`, which is what makes the build, the
tests and the typecheck a gate the release cannot skip.
