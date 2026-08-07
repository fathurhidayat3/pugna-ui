# Roadmap

Where Pugna is, and what is left.

Status is honest rather than aspirational: "done" means built, tested, and
verified in a browser. 1.1.1 is published; see [CHANGELOG.md](CHANGELOG.md) for
what each release contains and the limitations it ships with.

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
(checkbox / radio / switch), code block, divider, drawer, empty state, field,
file input, floating action button, input / select / textarea, kbd, layout
shell, list, menu, modal, nav, pagination, progress, range, skeleton, spinner,
table, tabs, toast, tooltip.

**Behaviors**
`Modal`, `Menu`, `Tooltip`, `Toaster`, `Tabs`, `Sidebar`, `PasswordToggle`,
`Dismissible`, and `autoInit` for the no-build case.

**For agents**
- `llms.txt` and `llms-full.txt`, generated from the documentation and shipped
  in the package, so they describe the installed version rather than whatever is
  deployed.
- An installable skill, and a CLI: `setup` to do the whole first run in one
  command, `init` to set an assistant up, `page` to write a starter page,
  `check` to fail a build on a class this version does not define, and
  `component` / `tokens` / `rules` to look one thing up. Every documented
  invocation is `npx pugna-ui`, which resolves before the package is a
  dependency; `npx pugna` does not.

**Starter pages**
Copyable templates ship in the package and `pugna page` writes them into a
project: `dashboard`, `content-list`, `sign-in`, `shop`, `property-landing`,
`record-detail`.
Unlike the documentation's patterns they carry no `pat-` class, so a page copied
out of one renders as it looks here. A test runs `check` over the directory and
fails on a borrowed class, and their rows are written out rather than generated —
markup built by a loop is markup `check` cannot see, which is how a
`pg-badge--neutral` sat unstyled on the published site for two releases.

**Infrastructure**
- Vite library build, ESM + IIFE, with type declarations.
- 189 tests, including CSS contract tests that compile the stylesheet and assert
  on it.
- Releases publish from a version tag through npm trusted publishing: no token
  exists to leak or expire, and provenance is attached automatically.
- Documentation site with a generated search index and scroll-spy.
- A visually-hidden utility, the one utility Pugna ships, in its own cascade
  layer so it wins without extra specificity.
- Zero runtime dependencies.

---

## Next

Ordered by what keeps the system trustworthy, not by what is most visible.
Everything here comes before the last component, deliberately: a component
added to a system that cannot yet catch its own regressions is one more thing
to verify by hand.

The order is set by evidence rather than instinct. A recent manual pass found
four real defects, and what would have caught each is the argument for the
sequence below:

| Defect | Caught by |
| --- | --- |
| Inverse card text at 2.08:1, both schemes | axe |
| Drawer rendering as a centred modal | visual regression |
| Choice controls sitting 1.85px below their label | visual regression |
| Rail collapsing to blank rows | neither — the links kept their accessible names |

Two of four are visual, one is contrast, and one is neither. That last row is
worth keeping in view: a harness narrows the gap, it does not close it.

### 1. Automated accessibility testing

Playwright plus `axe-core`, run over every documentation page, in both colour
schemes and all five themes.

The current tests cover logic and CSS contracts. They do not catch a missing
label or a broken focus order, and the token build only checks pairings someone
thought to list — the inverse-surface failure shipped because nothing was
looking at it.

### 2. Visual regression baseline

Screenshots per component, per scheme, per theme, compared on every change.

This is promoted out of publishing because it is what would have caught the
largest share of recent defects. Both the drawer and the choice-control
misalignment were correct-looking CSS that produced the wrong picture, which no
assertion about the stylesheet can see. It shares the Playwright harness with
the accessibility pass, so once that exists the marginal cost is small — which
is the other reason these two sit together and first.

### 3. Continuous integration

Build, test, typecheck, the accessibility pass, and the visual comparison, on
every pull request.

Promoted out of publishing for the same reason: a guard that only runs when
someone remembers to run it is a guard with a gap in it. This is the point at
which the three items above stop depending on discipline.

### 4. Remaining components

| Component | Notes |
| --- | --- |
| Combobox | The only one left, and the only genuinely hard one — see below. |

**Combobox** deserves its own note. A native `<select>` covers most cases and is
already the recommended default. A custom combobox is only worth building for
search-as-you-type and multi-select, and it is the component most often shipped
broken: it needs the full `role="combobox"` pattern, `aria-activedescendant`,
managed focus that never leaves the input, and correct behaviour on mobile. It
should be built last, deliberately, not squeezed in — and it is the component
that benefits most from the three items above already being in place.

### 5. Documentation site

- Move from hand-written HTML to a static site generator. The current pages
  share a shell through `preview/_shell.js`, and the navigation is already plain
  data in `preview/_nav.js`, so the content ports directly.
- Live editable examples, so a reader can change a class and see the result.
- Per-component API tables generated from the TypeScript declarations rather
  than written by hand, so they cannot drift.

### 6. Starter pages and patterns

**Record detail is done**, and with it every screen archetype has a template.
It is the canonical partner to `content-list` — a list leads somewhere — and
the only honest home for the five components no other page exercised:
`progress`, `skeleton`, `spinner`, `tooltip` and `kbd`, because a detail view
is where something is actually fetched. It is the second page written as a
template with the pattern generated from it.

**Settings was considered and skipped.** It would have covered `tabs`,
`accordion`, `switch`, `radio`, `range`, `file input` and `divider`, but the
property landing took all but `file input` while being a screen someone would
actually ship. Coverage is a reason to choose between candidates, not a reason
to build a page nobody asked for.

**Collapse patterns into templates.** `preview/property-landing.html` and
`preview/record-detail.html` are generated from their templates by a short
transform — paths, title, and the docs shell. The other four are still two copies
of one idea, and `_pattern.css` exists only to serve them. Finishing this means
the thing a reader sees and the thing they copy are the same file, and the
`pat-` trap stops being something the reference has to warn about. Worth doing
before more patterns are added, since each one added first doubles the work.

### 7. Post-1.0 publishing work

- Changesets for versioning. The CHANGELOG exists and starts at 1.0.0.
- Release automation is done: `.github/workflows/release.yml` publishes on a
  version tag, checks the tag against `package.json`, and authenticates through
  trusted publishing, so `git push origin vX.Y.Z` is the whole release. Run it
  from the default branch — a run started on the tag executes that tag's copy of
  the workflow, which is how 1.1.0 failed three times.

1.0.0 shipped ahead of the accessibility and visual-regression work above, which
is a deliberate trade rather than an oversight: the limitations are listed in the
changelog so an adopter can weigh them, and closing them is what 1.1 is for.

---

## Open, from surveying how others do this

**An MCP server.** Retrieval — `search("dropdown")`, `get("Menu")` — rather than
one file. It scales past what fits in a context window and lets an agent ask by
intent rather than by name. Against it: 36 kB of reference is not yet a context
problem, and a server is infrastructure to host, version and keep available,
where a text file in the package is none. Worth revisiting if the reference
outgrows a single read, or if consumers ask for it.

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
