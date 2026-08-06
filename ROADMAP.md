# Roadmap

Where Pugna v2 is, and what is left before it can be published.

Status is honest rather than aspirational: "done" means built, tested, and
verified in a browser. Nothing here is published to npm yet.

---

## Done

**Foundations**
- Two-tier token system — primitives and semantic tokens as runtime custom
  properties.
- Colour ramps generated in OKLCH from five theme hues, chroma-clipped to sRGB.
- Contrast verification in the build: 290 semantic pairings across five themes
  in both colour schemes. A regression fails the build.
- Light and dark schemes, orthogonal to theme, switchable per subtree.
- Density scalar, applied at the point of use.
- Spacing, type, radius, elevation, motion, and z-index scales.

**Components**
Accordion, alert, avatar, badge, breadcrumb, button, card, choice controls
(checkbox / radio / switch), drawer, empty state, field, input / select /
textarea, layout shell, list, menu, modal, nav, pagination, progress,
skeleton, table, tabs, toast, tooltip.

**Behaviors**
`Modal`, `Menu`, `Tooltip`, `Toaster`, `Tabs`, `Sidebar`, `PasswordToggle`,
`Dismissible`, and `autoInit` for the no-build case.

**Infrastructure**
- Vite library build, ESM + IIFE, with type declarations.
- 133 tests, including CSS contract tests that compile the stylesheet and assert
  on it.
- Documentation site with a generated search index and scroll-spy.
- A visually-hidden utility, the one utility Pugna ships, in its own cascade
  layer so it wins without extra specificity.
- Zero runtime dependencies.

---

## Next

### 1. Remaining components

Ordered by how often an admin interface actually needs them.

| Component | Notes |
| --- | --- |
| Combobox | The only one left, and the only genuinely hard one — see below. |

**Combobox** deserves its own note. A native `<select>` covers most cases and is
already the recommended default. A custom combobox is only worth building for
search-as-you-type and multi-select, and it is the component most often shipped
broken: it needs the full `role="combobox"` pattern, `aria-activedescendant`,
managed focus that never leaves the input, and correct behaviour on mobile. It
should be built last, deliberately, not squeezed in.

### 2. Automated accessibility testing

The current tests cover logic and CSS contracts. They do not catch a missing
label or a broken focus order. Add Playwright plus `axe-core`, run over every
documentation page, in both colour schemes and all five themes.

This is the highest-value remaining infrastructure work: nearly every defect
found by manual review so far has been an accessibility or contrast issue that a
machine could have caught.

### 3. Documentation site

- Move from hand-written HTML to a static site generator. The current pages
  share a shell through `preview/_shell.js`, and the navigation is already plain
  data in `preview/_nav.js`, so the content ports directly.
- Live editable examples, so a reader can change a class and see the result.
- Per-component API tables generated from the TypeScript declarations rather
  than written by hand, so they cannot drift.

### 4. Publishing

- Decide the package name. `pugna` is unverified on npm.
- Changesets for versioning, and a CHANGELOG.
- CI: build, test, typecheck, and the accessibility pass on every pull request.
- A visual regression baseline, so a token change that shifts every component is
  visible in review rather than discovered later.

---

## Considered and deliberately not doing

**Framework wrapper packages.** `@pugna/react` and friends are the obvious next
ask. They stay out until there is real usage to shape them: a wrapper written
before anyone has integrated the plain version tends to encode guesses. The CSS
and behaviors are designed so wrappers can be added later as thin layers without
redesigning anything.

**A CSS-in-JS or utility-class build.** Pugna is a stylesheet. Consumers who
want utilities have Tailwind, and the cascade layer means it composes with it
cleanly.

**Icons.** Pugna bundles none beyond two control glyphs used as CSS masks.
Icons are a slot; every consumer already has an icon set and does not need a
second one.

**A charting component.** Out of scope for a design system. The token layer is
public, so a chart library can be themed with it.

---

## Known limitations

Recorded so they are decisions rather than surprises.

- **The rail does not scroll.** A collapsed sidebar is icon-only and therefore
  short; the hover-flyout labels have to escape the sidebar, which is
  incompatible with a scroll container. A nav long enough to overflow a rail
  needs grouping instead.
- **Rail flyout labels are CSS, not the Tooltip behavior.** They cannot flip or
  shift to stay on screen. Moving them onto `Tooltip` would fix that and is
  worth doing when the rail gets more attention.
- **The rail requires icons.** It is icon-only by construction, so a nav whose
  items carry no `.pg-nav__icon` collapses to blank rows. A text nav opts out
  with `.pg-app--no-rail` rather than the rail degrading on its own — degrading
  would mean guessing which of the two the consumer meant.
- **No right-to-left testing yet.** Logical properties are used throughout, so
  it should largely work, but "should" is not "verified".
- **`field-sizing: content` on textarea** is progressive enhancement; where it
  is unsupported the textarea simply does not auto-grow.
- **The accordion's height animation** requires `interpolate-size` and
  `::details-content`. Elsewhere it opens instantly, which is correct behaviour
  rather than a broken state.
