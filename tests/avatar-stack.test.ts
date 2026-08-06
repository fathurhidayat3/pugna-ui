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
 * In a stacked group, earlier avatars must paint OVER later ones.
 *
 * Painting order otherwise follows the DOM, so each avatar is covered by the
 * one after it — and the overlap eats the side of the circle where the second
 * of two initials sits. A stack of "FH AK DP" rendered as "F A D" with a sliver
 * of the next letter showing, and the ring made it worse rather than better,
 * because it is drawn in the surface colour outside the circle and takes
 * another 2px off the letter underneath.
 *
 * This is worth a guard rather than a comment because the component already had
 * the comment. `_avatar.scss` stated that the order was reversed "so earlier
 * avatars sit on top" while no rule in the file did it, and the result looked
 * close enough to correct to survive review — a stack of overlapping circles
 * reads as a stack of overlapping circles either way. Nothing failed; the
 * initials were simply unreadable.
 */
interface StackRule {
  index: number;
  zIndex: number;
}

function stackRules(): StackRule[] {
  const rules: StackRule[] = [];
  const pattern =
    /\.pg-avatar-group\s+\.pg-avatar:nth-child\((\d+)\)\s*\{([^}]*)\}/g;

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(css))) {
    const zIndex = /z-index:\s*(-?\d+)/.exec(match[2]!);
    if (!zIndex) continue;
    rules.push({ index: Number(match[1]), zIndex: Number(zIndex[1]) });
  }

  return rules.sort((a, b) => a.index - b.index);
}

/** The declaration a rule wins for one property, within a selector's block. */
function declaration(selector: RegExp, property: string): string | undefined {
  const block = selector.exec(css);
  if (!block) return undefined;
  return new RegExp(`${property}:\\s*([^;]+);`).exec(block[1] ?? block[0])?.[1];
}

describe("avatar stack", () => {
  const rules = stackRules();

  it("assigns a paint order to every avatar in the stack", () => {
    // Anti-vacuity: a typo in the selector would otherwise make every
    // assertion below pass against an empty list.
    expect(rules.length).toBeGreaterThanOrEqual(4);
    expect(rules.map((rule) => rule.index)).toEqual(
      rules.map((_, position) => position + 1)
    );
  });

  it("puts earlier avatars above later ones", () => {
    const descending = rules.every(
      (rule, position) => position === 0 || rules[position - 1]!.zIndex > rule.zIndex
    );

    expect(
      descending,
      "Each avatar is covered by the next one, which clips its initials. " +
        `Got: ${rules.map((r) => `${r.index}:${r.zIndex}`).join(" ")}`
    ).toBe(true);
  });

  it("raises a hovered avatar above every resting one", () => {
    // The hover lift exists so a reader can identify one avatar in the stack.
    // If it merely ties the highest resting value, hovering the first avatar
    // does nothing at all and hovering a later one still loses to its
    // neighbours — the escape hatch for the overlap stops working.
    const hover = declaration(
      /\.pg-avatar-group\s+\.pg-avatar:hover\s*\{([^}]*)\}/,
      "z-index"
    );

    expect(hover, "no hover z-index found").toBeDefined();
    expect(hover).toContain("--pg-z-raised");

    const highestResting = Math.max(...rules.map((rule) => rule.zIndex));
    // --pg-z-raised is 10; the resting values have to stay below it.
    expect(
      highestResting,
      "A resting avatar sits at or above the hover layer, so the hover lift " +
        "cannot bring an avatar to the front."
    ).toBeLessThan(10);
  });

  it("overlaps by a quarter, which is what the initials clear", () => {
    // Coverage is overlap + ring. At a third the strip reached past the start
    // of two centred capitals; the ring is 2px and is not free.
    const overlap = declaration(
      /\.pg-avatar-group\s+\.pg-avatar:not\(:first-child\)\s*\{([^}]*)\}/,
      "margin-inline-start"
    );

    expect(overlap).toBeDefined();
    expect(overlap).toContain("-0.25");
  });
});
