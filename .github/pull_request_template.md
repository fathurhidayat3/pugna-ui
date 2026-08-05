<!--
  Delete the sections that do not apply.
  The full reasoning behind each item is in AGENTS.md; this is the short form.
-->

## What and why

<!-- What changed, and the reason. If it fixes a defect, say what the defect
     actually was — the failure, not the symptom. -->

## Checklist

Items marked **[auto]** already fail the build if wrong; the rest are on you.

### Any change

- [ ] `npm run build && npm test && npm run typecheck`
- [ ] Verified in a real browser by **measuring** — computed styles, rects, ARIA
      state — not by looking. Transitions disabled first, or the numbers are the
      animation's start frame rather than the result.
- [ ] Checked in both colour schemes and at least one non-default theme.

### New or changed component

- [ ] Could the platform do this instead? `<dialog>`, `<details>`,
      `<progress>`, `popover` and a plain `<select>` each removed a behavior
      from this library.
- [ ] Semantic tokens only — no hex, no raw px, no `oklch()` in a component.
- [ ] Logical properties throughout (`inline-size`, `padding-inline`), never
      `left`/`right`/`width`.
- [ ] Container queries where the component responds to its own width.
- [ ] Animation answers `prefers-reduced-motion` — element stays, movement goes.
- [ ] **[auto]** Density applied at the point of use, not baked into a token.
- [ ] **[auto]** No non-animatable layout property in an open-state rule if
      `display` transitions with `allow-discrete`.
- [ ] **[auto]** A popover answers every UA default, and is listed in
      `POPOVER_COMPONENTS`.

### New or changed behavior

- [ ] Nothing touches the DOM at import time; `assertBrowser()` runs inside the
      function body, not in a default parameter.
- [ ] Everything routed through `Bindings`, so `detach()` reverses it.
- [ ] `detach()` is idempotent and restores attributes to their prior state,
      including their absence.
- [ ] State transitions are idempotent and driven from every path — a platform
      event may be queued, or may not fire at all.
- [ ] Keyboard support follows the ARIA authoring practices for the pattern.
- [ ] Events named `pg:<component>:<event>`; a cancelable one is a request and
      carries a `reason`.

### Documentation

- [ ] Section on the right page, grouped by what the component is **for**.
- [ ] Entry in `preview/_nav.js` — nothing reachable only by URL.
- [ ] **[auto]** A snippet for **every variant**, not only the base component.
- [ ] `node scripts/build-docs-index.mjs` run so search finds it.

### Tests

- [ ] Covers my logic, not the platform's — natives stubbed and made to
      misbehave.
- [ ] Teardown detaches every behavior; module-level state leaks otherwise.
- [ ] **Any new guard was verified to fail when the fix is reverted.** Checks in
      this repo have passed while the thing they checked was broken.
