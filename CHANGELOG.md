# Changelog

Notable changes to Pugna UI. This project follows [semantic versioning];
[ADR 0005](docs/adr/0005-public-api-surface-and-versioning.md) settles what the
public API surface is and therefore what a breaking change means.

The changelog starts at 1.0.0. Nothing before it was published, so nothing
before it can have broken anyone.

[semantic versioning]: https://semver.org

## 1.3.0

### Added

`record-detail`, the last screen archetype, and the partner `content-list` was
pointing at: a list leads somewhere. An invoice, because the `dashboard`
template's "Recent invoices" table already names one — so the two screens
describe the same record rather than two unrelated demos.

It is the first page that has to admit it is fetching, which is what makes it
the honest home for the five components no other template exercised. The three
loading indicators are not interchangeable, and the page is arranged around the
difference: a skeleton for content whose shape is known in advance, a spinner
for work whose shape and duration are both unknown, and a determinate
`<progress>` for a quantity that can actually be measured. A tooltip names each
icon-only control, which has an accessible name and no visible one, and a `kbd`
teaches a shortcut that is wired rather than drawn.

Everything that appears and disappears ships in the markup and moves only its
`hidden` attribute, so every class stays visible to `pugna check`. It is the
second page written as a template with the documentation's copy generated from
it.

### Fixed

The skeleton and the tooltip each carry a treatment that exists *because* the
surface under them is dark, and each gated it on `data-pg-scheme="dark"` alone.
The token layer does not — it flips on `prefers-color-scheme` as well, so a page
that never sets the attribute still renders dark on a dark OS. On that page the
two rules written for exactly that situation did not run: the skeleton kept
sweeping 55% white across a dark panel, and the tooltip kept a surface darker
than the card it floated over rather than lighter. Both now answer the media
query too, guarded so a subtree pinned back to light is not dragged dark.

## 1.2.0

### Added

Four more starter pages, so every screen the documentation shows now has a
copyable twin: `dashboard`, `content-list`, `sign-in` and `property-landing`
join `shop`. `npx pugna-ui page <name>` writes any of them into a project.

`property-landing` is the first that is not an admin screen. A property site's
hero *is* its search, which is the one arrangement that needs controls nothing
else here exercises — a range for budget, a switch for a real boolean, a radio
group, tabs for Buy / Rent / New builds, a tooltip, an accordion built on native
`<details>`. It is also the first page written as a template with the
documentation's copy generated from it, rather than the two being maintained
separately.

### Fixed

`pg-badge--neutral` does not exist, and the content-list pattern had been
rendering an unstyled badge with it since it was added. The class was built at
runtime as `pg-badge--${intent}`, where `pugna check` cannot see it — which is
why the templates write their rows out instead. A bare `pg-badge` is already
the neutral one.

The sign-in screen marked both the email and the password `aria-invalid` when a
credential was rejected. The message is deliberately vague, because saying which
one was wrong tells an attacker which addresses have accounts — but marking both
fields claims the opposite, and asks a screen-reader user to fix two controls
when one of them may be perfect. A malformed field is now a field error with a
message beside it; a rejected credential is carried by the alert alone.

A section of the AI page shipped inside `llms-full.txt` as a component called
"Starting from a whole page", carrying three shell commands fenced as `html`.
The filter that separates components from prose strips `<code>` before looking
for a `pg-` class, and matched only the bare tag — so a `<code class="pg-code-inline">`
in a sentence carried the very class being tested for.

## 1.1.1

### Fixed

Every documented command said `npx pugna`. That resolves in exactly one place:
a project that has already installed pugna-ui, where `node_modules/.bin/pugna`
exists. Anywhere else — a fresh directory, the moment before the first install
— npx looks for a registry package named `pugna`, finds nothing, and fails with
`could not determine executable to run`.

The package declares both `pugna` and `pugna-ui` as binaries, and `npx
pugna-ui` resolves in both cases, so the short form bought nothing and broke
the first command a new reader ran. Corrected in the README, on the
documentation site, in `--help`, in the two error messages `check` prints, and
in the instructions `init` writes into a project.

A test now asserts it across the documentation and the CLI. The difference is
invisible from inside a checkout that has both bins on `PATH`, which is why
remembering it was not going to work.

## 1.1.0

### Added

`pugna setup` — the composition of the four commands someone had to know to ask
for. From an empty project:

```bash
npx pugna-ui setup --page shop
```

It installs the package if it is not there, writes the agent instructions and
the skill, and copies in a starting page. Reachable through `npx` before Pugna
is a dependency, because the first run is by definition in a project that does
not have it yet.

`pugna page <name>` — writes a starter page into the project. `--out` chooses
the path and creates directories on the way; it refuses to overwrite without
`--force`, since the caller is usually an assistant running unattended.

`templates/` ships with the package, and is the answer to "give me a starting
point" that the documentation site's patterns were being used for and are not
suited to. Every class in a template is either one the stylesheet defines or
one the file's own `<style>` block defines, so a page copied out of it cannot
render half-styled the way a pattern does. `templates.test.ts` runs `check`
over the directory and fails on a `pat-` class, so both halves are enforced.

### Changed

`pugna init` now prints the three next steps. An assistant reads its
instruction file at startup, so the session that installs `CLAUDE.md` is
precisely the session that will not act on it; printing the steps is what makes
the run that installed them able to use them.

`pugna --version` still reports the version. `pugna setup --version 1.0.1` now
pins what gets installed rather than printing the version and exiting.

## 1.0.1

### Fixed

The Patterns section of `llms-full.txt` listed `preview/app.html` and its three
siblings. `preview/` is not in `files`, so those paths resolved to nothing in
every project that installed the package — an agent following the reference
found no file and fell back to recalling the markup, which is the single
outcome the reference exists to prevent.

They are now links to the documentation site, qualified with what a pattern
actually is: `pat-` classes come from the documentation's own stylesheet and
ship nowhere, so a pattern copied wholesale renders half-styled with an empty
console. Read them for arrangement; take the `pg-` markup only.

Guarded by a test that compares every repository path named in the reference
against `files`, so a section naming `docs/` or `tests/` fails the same way
rather than shipping the same bug under a different directory.

## 1.0.0

First published release.

### The stylesheet

Thirty-one components, each one a set of classes applied to markup the consumer
owns: accordion, alert, avatar, badge, breadcrumb, button, card, choice controls
(checkbox / radio / switch), code block, divider, drawer, empty state, field,
file input, floating action button, input / select / textarea, kbd, layout
shell, list, menu, modal, nav, pagination, progress, range, skeleton, spinner,
table, tabs, toast, and tooltip.

Variant, intent, and size are independent axes rather than an enumeration, so
seven intents across four variants cost eleven rule blocks instead of
twenty-eight and a new intent costs one.

### Tokens

Two tiers — primitives with no meaning attached, and semantic tokens naming a
job. Component styles read only the semantic tier, which is what makes theming
and dark mode a remapping rather than an edit.

Five themes (`default`, `comfort`, `candy`, `sport`, `mint`) and two colour
schemes, orthogonal: every theme exists in both, and either can be set on any
element so a subtree runs its own. Colour ramps are generated in OKLCH and
chroma-clipped to sRGB.

The build verifies 290 contrast pairings across every theme in both schemes and
exits non-zero on a regression, so a palette that fails WCAG cannot ship.

### Behaviors

`Modal`, `Menu`, `Tooltip`, `Toaster`, `Tabs`, `Sidebar`, `PasswordToggle`,
`Dismissible`, and `autoInit` for pages with no build step. Drawer and accordion
need none, which is the goal rather than an omission.

Every behavior attaches to DOM the consumer already owns and never creates
component markup. `detach()` reverses `attach()` completely, including restoring
attributes to their absence — this is what makes them safe inside client-side
routing and component unmount.

### For AI assistants

`llms.txt` and `llms-full.txt` ship inside the package, so they describe the
installed version rather than whatever is deployed to a docs site. The full
reference is generated from the documentation, which a test holds to having
copyable markup for every documented variant.

A `pugna` CLI, with no dependencies:

- `pugna check` reports every `pg-` class in a project that this version does not
  define, and exits non-zero. It is the only thing in a normal toolchain that
  catches the failure — a wrong class name parses as valid HTML, matches no rule,
  and renders unstyled with an empty console.
- `pugna init` writes agent instructions into `AGENTS.md`, `CLAUDE.md` or
  `.cursorrules` and installs the skill, rewriting its own block in place.
- `pugna component`, `pugna tokens`, and `pugna rules` print one part of the
  reference.

An installable agent skill at `skills/building-with-pugna`.

### Distribution

ESM with type declarations, zero runtime dependencies. Entry points:
`pugna-ui`, `pugna-ui/css`, `pugna-ui/tokens.css`, and `pugna-ui/scss`. Modern
Node (20.19+, 22.12+) can `require()` the behaviors; older runtimes need
`import`.

Pugna names a typeface and deliberately ships none — see
[ADR 0004](docs/adr/0004-named-typeface-not-bundled.md).

### Known limitations at 1.0.0

These are decisions and gaps rather than surprises, recorded so adopters can
judge them:

- **No automated accessibility or visual-regression testing yet.** The suite
  covers logic and CSS contracts; it does not catch a missing label, a broken
  focus order, or a layout defect. Those are found by measuring in a browser
  until the Playwright and `axe-core` pass lands.
- **No combobox.** A native `<select>` is the recommended default. The custom
  combobox is deliberately last, being the component most often shipped broken.
- **Right-to-left is unverified.** Logical properties are used throughout, so it
  should largely work, but "should" is not "tested".
- **The range control's filled track** is drawn in Firefox and not in Chromium,
  which cannot paint it without a script. It is a progressive enhancement.
- **The collapsed sidebar rail requires icons**; a text-only nav opts out with
  `.pg-app--no-rail`.
