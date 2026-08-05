---
status: accepted
---

# Prefixed classes inside a cascade layer

Every class Pugna ships is prefixed `pg-` and every rule is wrapped in
`@layer pugna`. Unprefixed names like `.btn`, `.card`, `.table` and `.active`
collide with Bootstrap, with most application CSS, and eventually with
themselves. A distributed package cannot claim the global namespace the way a
copy-paste template can.

The cascade layer solves the other half of the problem: unlayered Consumer CSS
always beats layered CSS regardless of specificity, so a Consumer's utility
class or one-off override wins without `!important` and without specificity
escalation on our side.

## Consequences

- Variants and sizes are explicit modifiers — `pg-btn pg-btn--primary
  pg-btn--lg` — so a modifier always reads as belonging to its block, and every
  usage of a component is greppable.
- Pugna's own rules stay at low specificity, because they never need to win a
  specificity race. Neither `!important` nor selector chains like
  `a[role="button"][href]:visited` appear anywhere in the stylesheet.
- Consumers must use the prefixed names; there is no unprefixed alias.
- Consumers on very old browsers without `@layer` get Pugna's styles applied at
  normal cascade order. Acceptable — `@layer` predates our `color-mix` floor.
