---
status: accepted
---

# The public API surface, and what semantic versioning covers

Pugna publishes as `pugna-ui`, starting at `1.0.0`. Semantic versioning applies
from that first release forward. The surface it covers is named below, and so is
the surface it does not.

## Versioning starts at first publish

Nothing has ever been published. `pugna` on npm is an unrelated package by
another author, so the name was never available and was never used.

This matters more than it sounds. Semantic versioning constrains a version
number relative to previously published versions — it is a statement about
compatibility with something a consumer might already have installed. With
nothing published there is no such thing, so no change made before `1.0.0` is a
breaking change, whatever it did. `.pg-field--floating` was removed during
development and the commit is marked `refactor(field)!` with a
`BREAKING CHANGE:` trailer; that is accurate about the code and irrelevant to
consumers, and a changelog generated for `1.0.0` should not announce a break
against a version that never existed.

The repository's own history is not a version series either. An earlier
generation of this codebase exists under the `v0-legacy` tag and was never
published. It is kept as history and carries no compatibility relationship to
anything.

## Why 1.0.0 rather than 0.x

`0.x` would be the more cautious number, and it says "anything may change".
Starting at `1.0.0` is a deliberate commitment: the token architecture, the
class naming, and the behavior lifecycle have been through a full pass and are
not expected to move.

The cost is real and is accepted — from here, changing any covered name is a
major version. That is the point. A design system whose class names churn is a
design system nobody can build on, and the discipline is worth more than the
freedom.

## What is covered

A breaking change to any of these requires a major version.

- **Exported behaviors and their types.** Everything `src/core/index.ts`
  exports: `Modal`, `Menu`, `Tooltip`, `Toaster`, `Tabs`, `Sidebar`,
  `Dismissible`, `PasswordToggle`, `autoInit`, and the option and result types
  named alongside them.
- **Class names.** Every `pg-` prefixed class the stylesheet ships, including
  variant, size, and state modifiers.
- **Semantic tokens.** The `--pg-` custom properties that name a job:
  `--pg-surface-default`, `--pg-text-muted`, `--pg-border-strong`, and the
  intent, spacing, radius, motion, and type scales.
- **Data attributes.** `data-pg-modal`, `data-pg-scheme`, `data-pg-theme`,
  `data-pg-numeric`, and the rest of the `data-pg-*` contract that auto-init
  and the behaviors read.
- **Entry points.** `pugna-ui`, `pugna-ui/css`, `pugna-ui/tokens.css`,
  `pugna-ui/scss`.

## What is not covered

These may change in a minor version.

- **Primitive tokens.** `--pg-neutral-700`, `--pg-lime-500`, and every other
  raw ramp step. `CONTEXT.md` already says consumers may read them but should
  not build against them; this makes that a versioning position rather than
  advice. A theme hue or a chroma curve must be tunable without a major, or the
  colour system freezes on release day.
- **Generated ramp values.** The specific colours `build-tokens.mjs` emits.
  Contrast targets are guaranteed; particular hex values are not.
- **Anything under `src/core/internal/`.** `computePosition` was exported from
  there and is not any more. `Placement`, `Side` and `Alignment` remain
  exported because `MenuOptions` and `TooltipOptions` name them and a consumer
  cannot type a call without them — a type that appears in a public signature
  is public wherever its file sits.
- **The documentation site.** `preview/` is not in the published package
  (`files: ["dist", "src/styles"]`).
- **Compiled output structure.** Filenames inside `dist/` beyond the declared
  entry points.

## Consequences

- **Retuning a ramp is a minor version; renaming a class is a major one.** That
  asymmetry is the whole design. Colour is expected to move and is insulated by
  the semantic tier; names are what consumers type into their markup.
- **A new export is a minor version, and withdrawing one is a major.** So the
  bar for adding to the public surface is higher after 1.0.0 than before it,
  which is why `computePosition` was withdrawn before the tag rather than
  after.
- **The covered list has to be maintained.** A new behavior or token tier that
  ships without being added here is covered by nothing, and the first argument
  about whether some change was breaking will be settled by whoever is shipping
  at the time. Adding a component already has a definition of done in
  `AGENTS.md`; this list belongs to it.
