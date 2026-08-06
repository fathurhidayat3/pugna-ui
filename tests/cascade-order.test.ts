import { describe, it, expect } from "vitest";
import * as sass from "sass";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const css = sass.compile(resolve(ROOT, "src/styles/index.scss"), {
  loadPaths: [resolve(ROOT, "src/styles")],
  style: "expanded",
  sourceMap: false,
}).css;

/**
 * Guards a component that is composed on top of another one.
 *
 * A drawer is markup-wise a modal: `class="pg-modal pg-drawer pg-drawer--end"`,
 * and every geometry and motion decision it makes is an override of something
 * `_modal.scss` already declared. Both files live in `pugna.components`, so a
 * bare `.pg-drawer` rule ties `.pg-modal` on specificity and the winner falls
 * through to registration order — which `index.scss` keeps alphabetical, so
 * drawer is emitted FIRST and loses every contested declaration.
 *
 * This shipped. The drawer rendered as an ordinary centred dialog: modal's
 * `margin: auto` beat `margin: 0`, its 32rem `inline-size` beat the drawer
 * size, its `border-radius` beat the square edge, and its `scale`/`translate`
 * beat the edge slide, so the panel scaled in from the middle of the screen.
 * Nothing failed — the component simply was not the component.
 *
 * So the assertion is not "these declarations exist" (they did). It is "these
 * declarations WIN", resolved the way a browser resolves them: specificity
 * first, source order only to break a tie.
 */

interface Rule {
  selector: string;
  body: string;
  /** Enclosing at-rule preludes, outermost first. */
  context: string[];
  order: number;
}

interface Element {
  tag: string;
  classes: string[];
  attributes: string[];
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Flattens the stylesheet to style rules, each carrying its at-rule context. */
function parse(source: string): Rule[] {
  const rules: Rule[] = [];
  const context: string[] = [];
  let prelude = "";
  let index = 0;
  let order = 0;

  while (index < source.length) {
    const character = source[index]!;

    if (character === "{") {
      const head = prelude.trim();
      prelude = "";

      if (head.startsWith("@")) {
        context.push(head);
        index += 1;
        continue;
      }

      let depth = 1;
      let end = index + 1;
      while (end < source.length && depth > 0) {
        if (source[end] === "{") depth += 1;
        else if (source[end] === "}") depth -= 1;
        end += 1;
      }

      rules.push({
        selector: head,
        body: source.slice(index + 1, end - 1),
        context: [...context],
        order: order++,
      });
      index = end;
      continue;
    }

    if (character === "}") {
      context.pop();
      prelude = "";
      index += 1;
      continue;
    }

    prelude += character;
    index += 1;
  }

  return rules;
}

/** Splits a declaration block, ignoring semicolons that cannot occur in values. */
function declarations(body: string): { property: string; value: string }[] {
  return body
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colon = part.indexOf(":");
      return {
        property: part.slice(0, colon).trim(),
        value: part.slice(colon + 1).trim(),
      };
    })
    .filter((declaration) => declaration.property.length > 0);
}

const TOKEN = /^(?:([a-zA-Z][\w-]*)|\.([\w-]+)|\[([^\]]+)\])/;

/**
 * Matches a compound selector against the element, and returns its specificity
 * as a single comparable number. Anything with a combinator, pseudo-class or
 * pseudo-element is out of scope here and reported as no match.
 */
function match(compound: string, element: Element): number | null {
  if (/[\s>+~:]/.test(compound)) return null;

  let rest = compound;
  let classes = 0;
  let tags = 0;

  while (rest.length > 0) {
    const token = TOKEN.exec(rest);
    if (!token) return null;

    const [whole, tag, className, attribute] = token;
    if (tag !== undefined) {
      if (tag !== element.tag && tag !== "*") return null;
      tags += 1;
    } else if (className !== undefined) {
      if (!element.classes.includes(className)) return null;
      classes += 1;
    } else if (attribute !== undefined) {
      if (!element.attributes.includes(attribute)) return null;
      classes += 1;
    }

    rest = rest.slice(whole!.length);
  }

  return classes * 100 + tags;
}

function specificity(selector: string, element: Element): number | null {
  let best: number | null = null;
  for (const compound of selector.split(",")) {
    const found = match(compound.trim(), element);
    if (found !== null && (best === null || found > best)) best = found;
  }
  return best;
}

/**
 * Longhands the stylesheet sets through a shorthand. Only the shorthands this
 * pairing actually contests are listed; an unexpected multi-value shorthand
 * throws rather than being silently mis-expanded.
 */
const SHORTHANDS: Record<string, string[]> = {
  "margin-inline-start": ["margin-inline", "margin"],
  "margin-inline-end": ["margin-inline", "margin"],
  "margin-block-start": ["margin-block", "margin"],
  "border-start-start-radius": ["border-radius"],
};

interface Winner {
  value: string;
  selector: string;
  layer: string | undefined;
}

/**
 * The winning declaration for one property, resolved over every rule that
 * matches the element in the given at-rule context.
 */
function winner(
  property: string,
  element: Element,
  rules: Rule[],
  inStartingStyle = false
): Winner | undefined {
  const names = [property, ...(SHORTHANDS[property] ?? [])];
  let champion: (Winner & { weight: number; order: number }) | undefined;

  for (const rule of rules) {
    const starting = rule.context.some((at) => at.startsWith("@starting-style"));
    if (starting !== inStartingStyle) continue;
    // Media-conditional rules are asserted separately, at a stated width.
    if (rule.context.some((at) => at.startsWith("@media"))) continue;

    const weight = specificity(rule.selector, element);
    if (weight === null) continue;

    for (const declaration of declarations(rule.body)) {
      if (!names.includes(declaration.property)) continue;
      if (declaration.property !== property && /\s/.test(declaration.value)) {
        throw new Error(
          `Cannot expand multi-value shorthand \`${declaration.property}: ` +
            `${declaration.value}\` on ${rule.selector} — teach this test how.`
        );
      }
      if (champion && (weight < champion.weight || (weight === champion.weight && rule.order < champion.order))) {
        continue;
      }
      champion = {
        value: declaration.value,
        selector: rule.selector,
        layer: rule.context.find((at) => at.startsWith("@layer")),
        weight,
        order: rule.order,
      };
    }
  }

  return champion;
}

const RULES = parse(stripComments(css));

const drawerEnd: Element = {
  tag: "dialog",
  classes: ["pg-modal", "pg-drawer", "pg-drawer--end"],
  attributes: ["open"],
};

const drawerEndClosed: Element = { ...drawerEnd, attributes: [] };

const drawerBottom: Element = {
  tag: "dialog",
  classes: ["pg-modal", "pg-drawer", "pg-drawer--bottom"],
  attributes: ["open"],
};

function resolved(property: string, element: Element, inStartingStyle = false): Winner {
  const found = winner(property, element, RULES, inStartingStyle);
  expect(found, `no rule declares ${property} for this element`).toBeDefined();
  return found!;
}

describe("drawer overrides the modal it is composed on", () => {
  it("resolves against rules from both components", () => {
    // Anti-vacuity: the element model must match the modal's own rules too, or
    // every assertion below would pass by finding nothing to contest.
    expect(resolved("background", drawerEnd).selector).toBe(".pg-modal");
    expect(resolved("inline-size", drawerEnd).selector).toContain(".pg-drawer");
  });

  it("puts both components in the same cascade layer", () => {
    // Specificity only decides the winner within one layer. If these ever
    // diverge, the reasoning in _drawer.scss stops holding.
    expect(resolved("background", drawerEnd).layer).toBe("@layer pugna.components");
    expect(resolved("inline-size", drawerEnd).layer).toBe("@layer pugna.components");
  });

  it("anchors the panel to its edge instead of centring it", () => {
    expect(resolved("margin-inline-start", drawerEnd).value).toBe("auto");
    expect(resolved("margin-inline-end", drawerEnd).value).toBe("0");
    expect(resolved("margin-block-start", drawerEnd).value).toBe("0");
  });

  it("takes the drawer's own size and full block extent", () => {
    expect(resolved("inline-size", drawerEnd).value).toContain("--pg-drawer-size");
    expect(resolved("max-block-size", drawerEnd).value).toBe("100dvh");
    expect(resolved("block-size", drawerEnd).value).toBe("100dvh");
  });

  it("sizes itself in percentages, never viewport units", () => {
    // `100vw` counts the classic scrollbar, so a panel asked to fill the width
    // resolves ~15px wider than the visible viewport and hangs off the very
    // edge it is anchored to. A percentage resolves against the initial
    // containing block, which is the width actually on screen.
    const offenders: string[] = [];

    for (const rule of RULES) {
      if (!rule.selector.includes(".pg-drawer")) continue;
      for (const { property, value } of declarations(rule.body)) {
        const sizing = /^(--pg-drawer-size|inline-size|max-inline-size)$/.test(property);
        if (sizing && /\d+vw\b/.test(value)) {
          offenders.push(`${rule.selector} { ${property}: ${value} }`);
        }
      }
    }

    expect(offenders, "Use a percentage of the containing block instead.").toEqual([]);
  });

  it("squares off the edge it is flush against", () => {
    expect(resolved("border-start-start-radius", drawerEnd).value).toBe("0");
    // The bottom sheet rounds its leading corners only, over the same shorthand.
    expect(resolved("border-start-start-radius", drawerBottom).value).toContain(
      "--pg-radius-xl"
    );
  });

  it("slides from the edge rather than scaling from the centre", () => {
    expect(resolved("translate", drawerEndClosed).value).toBe("100% 0");
    expect(resolved("translate", drawerEnd).value).toBe("0 0");
    expect(resolved("translate", drawerEnd, true).value).toBe("100% 0");
    expect(resolved("scale", drawerEnd).value).toBe("1");
    expect(resolved("translate", drawerBottom, true).value).toBe("0 100%");
  });

  it("enters opaque, including on first paint", () => {
    // A panel crossing the screen must not cross-fade with the backdrop, and
    // the modal's @starting-style is what would otherwise make it.
    expect(resolved("opacity", drawerEnd).value).toBe("1");
    expect(resolved("opacity", drawerEnd, true).value).toBe("1");
  });

  it("keeps display and overlay discrete after replacing the transition", () => {
    // The drawer redeclares `transition` wholesale, so it owns the pair that
    // keeps the element in the top layer for the length of the exit.
    const transition = resolved("transition", drawerEnd);
    expect(transition.selector).toContain(".pg-drawer");
    expect(transition.value).toMatch(/display\s+[^,]*allow-discrete/);
    expect(transition.value).toMatch(/overlay\s+[^,]*allow-discrete/);
  });

  it("never states a drawer rule the modal could outrank", () => {
    // The rule above is a property-by-property check; this one stops a new
    // unscoped selector being added tomorrow.
    const unscoped = RULES.map((rule) => rule.selector)
      .filter((selector) => selector.includes(".pg-drawer"))
      .flatMap((selector) => selector.split(","))
      .map((compound) => compound.trim())
      // The handle is drawer-only anatomy; nothing in the modal contests it.
      .filter((compound) => !compound.startsWith(".pg-drawer__"))
      .filter((compound) => !compound.includes(".pg-modal"));

    expect(
      unscoped,
      "A `.pg-drawer` selector ties `.pg-modal` on specificity, and drawer is " +
        "registered first, so the modal wins. Name both classes."
    ).toEqual([]);
  });
});

/**
 * The FAB is the second component composed on another one, and it is the case
 * where alphabetical registration happens to be on its side: `fab` is emitted
 * after `button`, so a bare `.pg-fab` rule would win the tie today.
 *
 * That is precisely why it is worth a test. Nothing about the drawer's failure
 * was visible either until the render was wrong, and "it works because f sorts
 * after b" is not a decision anyone made — it survives until a component named
 * `action-button` is added, or until the registration list is reordered for a
 * reason that has nothing to do with this pairing.
 */
const fab: Element = {
  tag: "button",
  classes: ["pg-btn", "pg-btn--primary", "pg-fab"],
  attributes: [],
};

describe("fab overrides the button it is composed on", () => {
  it("resolves against rules from both components", () => {
    // Anti-vacuity: the intent and variant rules must reach this element, or
    // the assertions below contest nothing.
    expect(resolved("background-color", fab).selector).toContain(".pg-btn");
    expect(resolved("--pg-btn-solid-bg", fab).selector).toBe(".pg-btn--primary");
  });

  it("takes the reach-target height rather than the control height", () => {
    const height = resolved("--pg-btn-height", fab);
    expect(height.selector).toContain(".pg-fab");
    expect(height.value).toContain("--pg-control-height-xl");
    // Reassigning the button's own local property is what keeps density,
    // icon sizing and the loading spinner working without being restated.
    expect(height.value).toContain("--pg-density");
  });

  it("is a circle, pinned, and elevated", () => {
    expect(resolved("--pg-btn-radius", fab).value).toContain("--pg-radius-full");
    expect(resolved("position", fab).value).toBe("fixed");
    expect(resolved("box-shadow", fab).value).toContain("--pg-shadow-lg");
  });

  it("sits below anything that deliberately covers the page", () => {
    // A toast landing in the same corner must cover the FAB, not the reverse.
    expect(resolved("z-index", fab).value).toBe("var(--pg-z-sticky)");
  });

  it("never states a fab rule the button could outrank", () => {
    const unscoped = RULES.map((rule) => rule.selector)
      .filter((selector) => selector.includes(".pg-fab"))
      .flatMap((selector) => selector.split(","))
      .map((compound) => compound.trim())
      // Splitting on every comma also splits the inside of `:not(a, b, c)`,
      // which the button's state rules use throughout. Those fragments are not
      // selectors of their own; the ones being checked all name the class.
      .filter((compound) => compound.includes(".pg-fab"))
      .filter((compound) => !compound.startsWith(".pg-fab__"))
      .filter((compound) => !compound.includes(".pg-btn"));

    expect(
      unscoped,
      "A `.pg-fab` selector ties `.pg-btn` on specificity and wins only because " +
        "of where `fab` sorts in index.scss. Name both classes."
    ).toEqual([]);
  });
});
