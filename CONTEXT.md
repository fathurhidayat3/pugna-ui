# Pugna — Domain Context

Pugna is a framework-agnostic design system: a stylesheet, a token set, and a
set of headless JavaScript behaviors, distributed as a package and usable from
plain HTML, React, Vue, Svelte, Astro, or any server-rendered template language.

This file is a glossary. It defines what words mean in this project and nothing
else. Implementation decisions live in `docs/adr/`.

---

## Core vocabulary

### Design System

The whole product: tokens, stylesheet, behaviors, and documentation, taken
together. Not any one of those parts alone.

### Consumer

An application that installs Pugna. Consumers write their own markup and apply
Pugna classes to it. Pugna does not own the consumer's markup, component tree,
or router.

### Token

A named design value. Tokens are the only values that appear in component
styles; no component style contains a raw hex, pixel size, or duration.

Tokens exist in exactly two tiers:

- **Primitive Token** — a raw value with no meaning attached. `--pg-lime-500`,
  `--pg-space-4`, `--pg-duration-fast`. Names describe *what the value is*.
  Consumers may read these but should not build against them.
- **Semantic Token** — a value with a job. `--pg-color-surface`,
  `--pg-color-text-muted`, `--pg-color-border-strong`. Names describe *what the
  value is for*. Component styles consume only this tier.

A Semantic Token resolves to a Primitive Token. Changing a Theme or Color Scheme
means remapping Semantic Tokens onto different Primitive Tokens. It never means
editing a component's styles.

### Theme

A brand personality: `default`, `comfort`, `candy`, `sport`, `mint`. A Theme
decides *which hues* the system uses. It says nothing about light or dark.

A Theme is not a stylesheet. All Themes live in one stylesheet and are selected
at runtime.

### Color Scheme

`light` or `dark`. A Color Scheme decides *which direction the lightness runs* —
whether surfaces are pale and text is deep, or the reverse.

**Theme and Color Scheme are orthogonal.** Every Theme exists in both Color
Schemes; `candy` is a Theme, `dark` is a Color Scheme, and `candy dark` is a
valid, supported combination.

> Why the distinction is enforced: it is tempting to use "light" and "dark" as
> palette slot names as well — a pale surface colour and a deep text colour. A
> palette that does so cannot express a dark Color Scheme, because those two
> slots have to move in opposite directions when the scheme flips. The words are
> therefore reserved for Color Scheme, and slots are named for their job
> (`surface`, `text`) instead.

### Ramp

An ordered series of Steps generated from one hue, used to derive every state a
color needs — rest, hover, active, subtle background, border, focus ring.

### Step

One entry in a Ramp, identified by a number (`50`…`950`). Higher number means
more contrast against the Color Scheme's base surface, in both light and dark.

### Accent

The Theme's second hue, used for highlights, charts, and decoration where
Primary would be too loud or would imply an action.

> Accent is never a lighter tint of Primary. A "secondary" slot tends to collect
> both jobs — sometimes a real second hue, sometimes just a pale version of the
> first — and the two cannot be themed or reasoned about together. A lighter
> tint of Primary is a low Step of the Primary Ramp; Accent is always a distinct
> hue.

### On-color

The foreground color guaranteed to meet the contrast target when placed on a
given background Step. Every Step that can host text has a paired On-color.
On-color is always a token; a component never hardcodes `white` or `black`.

### Density

A global scalar that compresses or expands spacing and control heights without
changing the design's proportions. `comfortable` (default) and `compact`.
Density affects space and size only. It never affects color, radius, or type.

---

## Anatomy vocabulary

### Component

A reusable, named piece of interface with defined anatomy, variants, sizes, and
states — Button, Card, Modal, Table. A Component is a design concept; it is
realised as classes and, when it needs interaction, an accompanying Behavior.

A layout region is *not* a Component. Page shell, header, and footer are Layout.

### Layout

The structural regions of a page shell: app frame, sidebar, header, content
area, footer. Layout is styled by Pugna but is composed by the Consumer.

### Behavior

The headless JavaScript that gives a Component its interactive semantics —
focus management, keyboard handling, ARIA state, open/close lifecycle. A
Behavior is attached to existing DOM. It never creates the Component's markup
and never imposes a framework.

A Behavior is always reversible: whatever it attaches, it can detach.

### Surface

The elevated container primitive: a bounded region with its own background,
border, radius, and elevation. Card, panel, popover, and modal body are all
Surfaces at different elevations.

> Panel, well, box and card are the same concept. Shipping them as separate
> components produces near-duplicate styles that drift apart; they are one
> Surface with variants.

### Variant / Size / State

Three separate axes, never mixed:

- **Variant** — the intent or emphasis: `primary`, `danger`, `ghost`, `outline`.
- **Size** — the physical scale: `sm`, `md`, `lg`.
- **State** — a condition the element is currently in: hover, focus-visible,
  active, disabled, loading, selected, invalid.

State is expressed by real DOM state (`:hover`, `:disabled`, `[aria-expanded]`,
`[data-state]`) wherever possible, not by a class the Consumer must toggle.

### Slot

A position in a Component's anatomy where the Consumer places arbitrary content —
a Card's header, a Button's leading icon. Pugna styles the position; the
Consumer supplies the content. This is how Pugna stays icon-library-agnostic.

### Floating Action Button

A single, persistent action pinned to the viewport rather than placed in the
flow of the page — the trigger for a chat panel, a compose button. It is a
position and a scale applied to a Button, not a control of its own.

> Why the name is worth pinning down: a control that fans out into several
> choices is a Menu whose trigger happens to float. Calling both a Floating
> Action Button loses the thing the name is for — that there is exactly one
> action, chosen because it is the one worth following the reader down the page.

### Pattern

A composed example built from Components to demonstrate real usage — a
dashboard, a login page, a settings form. Patterns are documentation and
reference, not shipped API. Consumers copy them; they do not import them.

---

## Distribution vocabulary

### Stylesheet

The compiled CSS that Pugna ships. One file containing all Themes and both
Color Schemes. Not one file per Theme.

### Typeface

The font family the Design System is drawn in. Pugna *names* a Typeface in
`--pg-font-sans`; it does not *ship* one. Naming and shipping are separate acts,
and the distinction is the whole point of the word appearing here.

> Why the distinction is enforced: a token naming a family that no `@font-face`
> in the package delivers looks identical to a bug, and was read as one. A
> Consumer who loads the named Typeface gets the system's voice; a Consumer who
> loads nothing gets the platform sans and a design system that still works.
> Neither is a failure state. See `docs/adr/0004`.

### Auto-init

The optional entry point that scans the document once and attaches Behaviors to
elements carrying Pugna's data attributes. It exists so that no-build,
plain-HTML Consumers get interactivity without writing JavaScript. Applications
with a component lifecycle attach Behaviors explicitly instead.

### Attach / Detach

The two halves of a Behavior's lifecycle. Attach wires listeners and ARIA to a
DOM node; Detach removes everything Attach added and restores what it changed.
Detach is mandatory, not optional — it is what makes Pugna safe inside
client-side routing and component unmount.
