---
name: building-with-pugna
description: Build interfaces with the Pugna design system by quoting its reference instead of recalling class names. Use when writing or changing markup in a project that has pugna-ui installed or pg- classes in it, when wiring a Pugna behavior such as Modal, Menu or Toaster, when theming or adding dark mode, or when a pg- class appears to do nothing.
---

# Building with Pugna

Pugna is a stylesheet, not a component library. You own the markup; its classes
style what you already wrote. So the work is **quoting** the right anatomy, not
recalling a component name.

Quoting matters more here than in most libraries. A wrong class name is not an
error — it is valid markup wearing a class that does nothing, and it renders as
an unstyled element that looks like a CSS bug. Nothing fails, so nothing tells
you. `pg-button`, `pg-button--primary` and `pg-card-header` are all plausible
and all inert; the real names are `pg-btn`, `pg-btn--primary` and
`pg-card__header`.

Three questions worth answering before you start, because getting one wrong is
the signal that you are recalling rather than reading: what is the class for a
button; in `pg-btn--outline pg-btn--danger`, which is the variant and which the
intent; what element is a modal and which classes does a drawer carry. The
reference below answers all three.

## Locate

Find the component in the reference before writing any markup.

- `node_modules/pugna-ui/llms-full.txt` — every component and its markup
- `node_modules/pugna-ui/llms.txt` — the rules deciding how classes combine

Prefer the installed copy over the hosted one at
https://fathurhidayat3.github.io/pugna-ui/llms-full.txt — it ships inside the
package, so it describes the version this project actually has.

**Done when** you have the reference section for the component in front of you.
If the reference has no section for what you need, Pugna does not ship it —
compose it from the components it does ship, or write your own markup and style
it with Pugna's tokens.

## Quote

Start from the reference's markup and edit the content, keeping the element
structure and the class names exactly as written.

The **anatomy** is a contract: `.pg-card__header` styles a header *because it
sits inside* `.pg-card`, and a card whose parts are renamed or reparented loses
its padding, its dividers and its radius. The same holds for `pg-field`,
`pg-modal`, `pg-nav`, `pg-table` and `pg-code`.

**Done when** every element and class in your markup traces back to a line in
the reference.

## Vary along the axes

Three independent axes combine; reach for one of each, and leave out the ones
you want at their default.

- **Variant** — emphasis: `--solid` (default), `--subtle`, `--outline`, `--ghost`
- **Intent** — meaning: `--primary` (default), `--accent`, `--info`, `--success`, `--warning`, `--danger`, `--neutral`
- **Size** — scale: `--sm`, `--md` (default), `--lg`

`class="pg-btn pg-btn--outline pg-btn--danger"` is an outlined danger button.
A bare `pg-btn` is already solid, primary and medium.

Composed components carry both class names, because the second only overrides
the first: `class="pg-modal pg-drawer pg-drawer--end"`,
`class="pg-btn pg-fab"`.

**Done when** every modifier you wrote belongs to one of the three axes.

## Satisfy the contract

Four obligations Pugna's CSS assumes you have met:

1. **State lives in the attribute that carries it** — `disabled`,
   `aria-expanded`, `aria-current="page"`, `aria-selected`, `aria-invalid`,
   `aria-pressed`, `open`. Pugna styles these directly, so the appearance and
   the behaviour cannot disagree.
2. **Reach for the native element** — `<dialog class="pg-modal">`,
   `<details class="pg-accordion__item">`, `<select class="pg-select">`,
   `<progress class="pg-progress">`, `<table class="pg-table">`. Focus order and
   keyboard support come from the browser.
3. **Icons are slots** — Pugna ships none. Pass any SVG as a child. An icon-only
   control gets its own `aria-label`.
4. **Behaviors attach and detach** — `Modal`, `Menu`, `Tooltip`, `Toaster`,
   `Tabs`, `Sidebar`, `PasswordToggle`, `Dismissible`. Attach after the element
   exists, detach on unmount; importing one is safe on a server, calling it is
   not. Drawer and accordion need no behavior at all.

**Done when** each of the four has been considered for the markup you wrote.

## Verify

Confirm every class you used is real, against the stylesheet the project
actually installed:

```bash
grep -ohE 'class(Name)?="[^"]*"' path/to/your/files | grep -o 'pg-[a-z0-9_-]*' | sort -u |
  while read -r c; do
    grep -q "\.$c[^a-z0-9_-]" node_modules/pugna-ui/dist/pugna.css || echo "MISSING: $c"
  done
```

Read out of `class` attributes rather than the whole file, so that
`--pg-space-4` in an inline style and `data-pg-modal` on a trigger are not
reported as missing classes. A name ending in `--` is a template interpolation
(`pg-badge--${intent}`) and needs checking by eye instead.

**Done when** the command prints nothing.

## Styling around it

Pugna's rules sit in `@layer pugna`, so any unlayered rule you write beats them
whatever its specificity — override with ordinary CSS, and keep `!important`
for other people's problems.

Build on the semantic tokens so your own styles follow the active theme:
`--pg-surface-default`, `--pg-text-default`, `--pg-text-muted`,
`--pg-border-subtle`, `--pg-primary-solid-bg`, `--pg-danger-text`, and the same
shape for every intent.

Theme and colour scheme are two attributes and are orthogonal —
`data-pg-theme="candy"` and `data-pg-scheme="dark"` — and either works on any
element, so a subtree can run its own. Set them server-side where you can;
applying a stored preference after paint is what causes a flash of the wrong
theme.
