---
status: accepted
---

# Two-tier tokens as runtime CSS custom properties

All design values are CSS custom properties resolved at runtime, in two tiers:
primitives hold raw values, semantic tokens name a job, and component styles
consume the semantic tier only. Themes and Color Schemes are selectors that
remap the semantic tier — so one stylesheet contains all five Themes in both
light and dark, switchable at runtime and overridable per subtree.

## Why not the v1 approach

v1 swapped four Sass variables at build time and emitted one complete stylesheet
per Theme. That made runtime switching impossible, prevented a dark mode,
prevented a Consumer rebranding without forking the build, and multiplied bytes
by the Theme count.

More fundamentally, v1's four slots encoded no jobs. `$light` served as page
background *and* as a button fill; `$dark` served as body text *and* as a dark
button fill. Under a dark Color Scheme those uses must move in opposite
directions, so no remapping of the v1 palette can produce a working dark mode.
The semantic tier exists to separate those jobs permanently.

## Consequences

- **Alpha manipulation must change form.** Sass cannot alpha-adjust a runtime
  custom property, and v1 has 57 `rgba($var, 0.n)` calls. These become
  `color-mix(in oklab, var(--token) N%, transparent)`. `color-mix` has been
  available in every major browser since 2023; that is our floor.
- **Colors are generated ramps, not hand-picked hexes.** Each Theme's hue
  produces an 11-step ramp in OKLCH, so hover, active, subtle, and border states
  are derived rather than faked. v1 expressed every hover as `opacity: .8`,
  which is also how it expressed disabled — the two states were visually
  indistinguishable.
- **Foreground is a token, never a literal.** Every ramp step that can host text
  ships a paired on-color meeting 4.5:1. This is not cosmetic: v1 rendered
  `.btn-primary` as white text on the Theme's primary in all five Themes, giving
  1.69:1 (default), 1.81:1 (mint), 1.91:1 (comfort), 3.07:1 (sport), and 3.12:1
  (candy). Every one fails WCAG AA, on the system's most-used control.
- Values that custom properties cannot reach — media query conditions in
  particular — stay as Sass variables and are documented as build-time only.
