---
status: accepted
---

# Prefixed classes inside a cascade layer

Every class Pugna ships is prefixed `pg-` and every rule is wrapped in
`@layer pugna`. v1 claimed `.btn`, `.card`, `.table`, `.sidebar`, `.tree`, and
`.active` in the global namespace, which collides with Bootstrap, with most
application CSS, and with itself. As a distributed package rather than a
copy-paste template, Pugna cannot own unprefixed names.

The cascade layer solves the other half of the problem: unlayered Consumer CSS
always beats layered CSS regardless of specificity, so a Consumer's utility
class or one-off override wins without `!important` and without specificity
escalation on our side.

## Consequences

- Variants and sizes become explicit modifiers — `pg-btn pg-btn--primary
  pg-btn--lg` rather than v1's `btn btn-primary btn-lg` — so a modifier is
  always readable as belonging to its block, and every usage of a component is
  greppable.
- All v1 markup breaks. Accepted: this is a rewrite of an abandoned project with
  no published package and no known Consumers.
- Pugna's own rules can stay at low specificity, since it no longer needs to win
  arms races. v1 resorted to `!important` and to `a[role="button"][href]:visited`
  chains; neither is needed under layers.
- Consumers on very old browsers without `@layer` get Pugna's styles applied at
  normal cascade order. Acceptable — `@layer` predates our `color-mix` floor.
