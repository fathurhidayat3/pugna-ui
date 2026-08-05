---
status: accepted
---

# Two-tier tokens as runtime CSS custom properties

All design values are CSS custom properties resolved at runtime, in two tiers:
primitives hold raw values, semantic tokens name a job, and component styles
consume the semantic tier only. Themes and Color Schemes are selectors that
remap the semantic tier — so one stylesheet contains all five Themes in both
light and dark, switchable at runtime and overridable per subtree.

## Why not compile-time themes

Swapping Sass variables at build time and emitting one complete stylesheet per
Theme is the obvious alternative. It makes runtime switching impossible,
prevents a dark mode, prevents a Consumer rebranding without forking the build,
and multiplies bytes by the Theme count.

Why two tiers rather than one: a flat palette of four or five slots encodes no
jobs. A single pale slot ends up serving as both the page background and a
button fill, and a single deep slot as both body text and a dark button fill.
Under a dark Color Scheme those uses must move in opposite directions, so no
remapping of such a palette can produce a working dark mode. The semantic tier
separates those jobs permanently.

## Consequences

- **Alpha manipulation must change form.** Sass cannot alpha-adjust a runtime
  custom property, so `rgba($var, 0.n)` is unavailable. Translucency is written
  as `color-mix(in oklab, var(--token) N%, transparent)` instead. `color-mix`
  has been available in every major browser since 2023; that is our floor.
- **Colors are generated ramps, not hand-picked hexes.** Each Theme's hue
  produces an 11-step ramp in OKLCH, so hover, active, subtle, and border states
  are derived rather than faked. Expressing hover as an opacity change is the
  cheap alternative, and it collides with disabled — which is also an opacity
  change — leaving the two states visually indistinguishable.
- **Foreground is a token, never a literal.** Every ramp step that can host text
  ships a paired on-color meeting 4.5:1. This is not cosmetic: pairing white
  text with each Theme's primary — the obvious thing to reach for — gives
  1.69:1 (default), 1.81:1 (mint), 1.91:1 (comfort), 3.07:1 (sport), and 3.12:1
  (candy). Every one fails WCAG AA, on the system's most-used control.
- Values that custom properties cannot reach — media query conditions in
  particular — stay as Sass variables and are documented as build-time only.
