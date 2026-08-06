---
status: accepted
---

# Pugna names a Typeface and bundles none

`--pg-font-sans` names Figtree first and falls back to the platform sans. Pugna
ships no font binary, no `@font-face`, and no download step. A Consumer who
wants the system's own voice loads Figtree themselves, in one line; a Consumer
who does nothing gets `ui-sans-serif, system-ui` and a working design system.

The documentation site self-hosts Figtree under `preview/`, which is not part of
the published package (`files: ["dist", "src/styles"]`).

## Why not bundle it

Bundling is the obvious way to guarantee every Consumer sees the same face, and
it is what a design system that owns its brand would do. Pugna does not own the
Consumer's brand. It is a guest in someone else's application, and most
applications that install a component library already have a typeface chosen by
someone who does not work here. A bundled font is then dead weight the Consumer
pays for and immediately overrides.

The same call has already been made once, for the same reason: Pugna bundles no
icon set. The three control glyphs it needs are CSS masks in
`tokens/_primitives.scss` rather than image files, so icons remain the
Consumer's choice. A Typeface is the larger version of that decision, and
answering it differently would leave the project shipping assets for one
category and refusing them for another with no principle separating the two.

## Why Figtree

The fallback is what most Consumers actually render, so the named Typeface's
job is to sit alongside the fallback without changing the layout — not to
replace it.

Measured, x-height as a share of cap-height: Figtree 0.714, system-ui 0.714,
Public Sans 0.712, Plus Jakarta Sans 0.720, Onest 0.746, Inter 0.753, Nunito
0.694. Figtree is the only candidate that matches the fallback exactly, so the
same `--pg-text-sm` reads at the same apparent size whether or not the font
loaded. Inter would make the documentation and a default install visibly
different sizes.

Matching x-height is not matching metrics, and the distinction is worth stating
because it is easy to overclaim: Figtree sets about 3% wider than the fallback
(1118px against 1088px for the same string at the same size), so line breaks can
still move when the webfont arrives. What does not happen is the text changing
apparent size, which is the shift a reader actually notices. Removing the
remaining 3% means a `size-adjust` override on the fallback, which is a change
to make when something demands it rather than pre-emptively.

Nunito, the previous name, is a rounded geometric face. Its mechanics are
sound — tabular figures work, and `I`/`l` are distinguishable, both verified
rather than assumed — but rounded terminals commit the system to a narrower
range of products than Pugna is meant to cover, and its 0.694 x-height is the
furthest of the candidates from the fallback it stands in for.

A neutral grotesque was considered and rejected. Helvetica in particular is not
installed on Windows at all, so naming it reintroduces the per-platform
inconsistency this decision exists to avoid, and it would sit against soft radii
and Themes named `candy` and `mint` — the system's character is already
committed in `--pg-radius-*` and in the Theme set.

## Consequences

- **The documentation renders in a face most Consumers will not have.** This is
  the trap that this ADR exists to make explicit: before it was written, the
  token named a font nothing in the package delivered, and the state read as an
  oversight rather than a decision. The README and the Tokens page now both say
  so, and give the one line that closes the gap.
- **The Typeface is a Primitive Token, so a Consumer overrides it like any
  other value.** Setting `--pg-font-sans` on `:root` is the supported path; no
  build step, no fork.
- **No `@font-face` may appear in the published stylesheet.** Adding one is how
  this decision gets quietly reversed, so it is asserted rather than trusted —
  `tests/no-bundled-assets.test.ts`.
- **The type scale is tuned for a 0.714 x-height ratio.** A future change of
  named Typeface is not a one-line token edit unless the candidate matches that
  ratio; otherwise `--pg-text-*` and `--pg-leading-*` need retuning with it.
