# Pugna UI

![license](https://img.shields.io/badge/license-MIT-blue.svg)

A framework-agnostic design system for admin interfaces: a themeable
stylesheet, design tokens, and headless behaviors that work in any
server-rendered or client-rendered app.

Five themes — `default`, `comfort`, `candy`, `sport`, `mint` — each in light and
dark, switchable at runtime from a single stylesheet.

## Start a project

One command, from an empty project. It installs Pugna, writes the instructions
your AI assistant reads, and drops in a starting page:

```bash
npx pugna-ui setup --page shop
```

Then open `shop.html`. Its `pg-` classes are Pugna's; the `app-` classes in its
`<style>` block are yours to rename or delete. `npx pugna page --list` prints
the other starting pages.

Nothing below is skipped by this — it is the four commands in the rest of this
file, run in the order that works.

## Install

Already have a project, or want the pieces yourself:

```bash
npm install pugna-ui
```

```bash
pnpm add pugna-ui
```

```bash
yarn add pugna-ui
```

```bash
bun add pugna-ui
```

## Use

Pugna styles markup you write yourself. There is no wrapper component and no
framework requirement.

```html
<link rel="stylesheet" href="node_modules/pugna-ui/dist/pugna.css">

<button class="pg-btn">Save</button>
<button class="pg-btn pg-btn--outline pg-btn--danger">Delete</button>
```

Interactive components attach a behavior. Nothing touches the DOM at import
time, so importing during server rendering is safe.

```js
import { Modal } from "pugna-ui";

const modal = Modal.attach(document.querySelector("#confirm"));
modal.open();
modal.detach(); // reverses everything it did
```

For plain HTML with no build step, one call wires everything on the page:

```js
import { autoInit } from "pugna-ui";
autoInit();
```

### Typeface

Pugna names Figtree and ships no font. Out of the box you get your platform's
sans — the design system works, it just speaks in the system voice. To render it
the way the documentation does, load Figtree yourself:

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400..700&display=swap">
```

Or override the token and use your own, which is the expected thing for an
application that already has a brand face:

```css
:root { --pg-font-sans: "Your Face", ui-sans-serif, system-ui, sans-serif; }
```

Figtree is named rather than bundled on purpose, and the reasoning is in
[ADR 0004](docs/adr/0004-named-typeface-not-bundled.md). Short version: your
brand is not ours to choose, and Figtree shares an x-height with the fallback,
so the two render at the same apparent size — text does not jump a size when the
webfont arrives, though it sets about 3% wider, so line breaks can still move.

### Entry points

| Import | What it is |
| --- | --- |
| `pugna-ui` | Behaviors (ESM, typed) |
| `pugna-ui/css` | The full stylesheet |
| `pugna-ui/tokens.css` | Tokens only, no component styles |
| `pugna-ui/scss` | Sass sources, for building your own subset |

Behaviors are ESM. Modern Node (20.19+, 22.12+) can `require()` them; older
runtimes need `import`.

## Working with an AI assistant

A class API has one failure mode nothing else catches: a class that does not
exist parses fine, matches no rule, and renders an unstyled element with an
empty console. No linter knows which strings are class names, and no type
checker sees inside one.

```bash
npx pugna check              # every pg- class you use is one that exists
npx pugna init               # set your assistant up (AGENTS.md, CLAUDE.md, .cursorrules)
npx pugna component fab      # print a component's markup
npx pugna page shop          # a whole page to start from, no invented classes
```

`check` exits non-zero, so it belongs in CI whether or not an assistant wrote
the markup. The full reference an assistant reads ships in the package as
`llms.txt` and `llms-full.txt`, so it always describes the installed version.

## Theming

Themes and color schemes are independent. Set either on any element, and the
subtree follows — a dark sidebar inside a light app costs one attribute.

```html
<html data-pg-theme="candy" data-pg-scheme="dark">
```

Leave `data-pg-scheme` off to follow the operating system preference.

Components read only semantic tokens (`--pg-surface-default`,
`--pg-text-muted`), never raw colors. Re-theming means remapping those; it never
means editing a component.

```css
:root {
  --pg-primary-solid-bg: oklch(55% 0.18 265);
}
```

Every color pairing the stylesheet ships is verified against WCAG AA at build
time, in all five themes and both schemes. If a change drops a real pairing
below its target, the build fails rather than shipping it.

## Accessibility

Not an afterthought. Several components are shaped by it:

- Modal is a native `<dialog>`, so focus containment, focus restore, and
  top-layer stacking come from the platform.
- Tabs follow the ARIA authoring practices, with roving tabindex and arrow keys.
- The sidebar drawer marks the rest of the page `inert`.
- Every control is labelled through a real `<label for>`.
- One `:focus-visible` ring, applied system-wide.
- `prefers-reduced-motion` zeroes the duration tokens, so no component has to
  remember to check.

## Development

```bash
npm install
node scripts/build.mjs
npm test
npm run dev        # landing page at /, documentation at /preview
```

Build the whole thing with `node scripts/build.mjs`. On Windows, chaining
`npm run` scripts intermittently fails to spawn — unrelated to compilation — so
the build runs as a single Node process instead.

## Browser support

Modern evergreen browsers. The floor is set by three platform features:

| Feature | Used for | Available since |
| --- | --- | --- |
| `@layer` | Letting your CSS override Pugna without `!important` | 2022 |
| `color-mix()` | Every hover, ghost fill, and tinted shadow | 2023 |
| Popover API | Menu and tooltip: top layer, light dismiss, Escape | 2024 |

Menu and tooltip degrade to a `z-index`-positioned fallback where the popover
API is missing, but they are no longer guaranteed to escape an ancestor's
`overflow: hidden` there. Everything else is unaffected.

## Contributing

[AGENTS.md](AGENTS.md) is the working guide: commands, invariants, the traps this
codebase has already hit, and the definition of done for adding a component.
The pull request template is the short form of that checklist.

## Roadmap

What is built, what is next, and what was deliberately left out:
[ROADMAP.md](ROADMAP.md).

## License

MIT. By [Fathur Hidayat](https://github.com/fathurhidayat3).
