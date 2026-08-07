import * as sass from "sass";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * The compiled stylesheet, compiled once and shared.
 *
 * A CSS contract test asserts on what the stylesheet SAYS, so it has to read
 * the real output rather than the Sass source: layers, `@media` blocks and the
 * selectors a mixin expands into are all decided by the compiler.
 */
export const css = sass.compile(resolve(ROOT, "src/styles/index.scss"), {
  loadPaths: [resolve(ROOT, "src/styles")],
  style: "expanded",
  sourceMap: false,
}).css;

export interface Rule {
  selector: string;
  /** Enclosing at-rule preludes, outermost first. */
  context: string[];
}

/**
 * Selectors of rules whose body declares the given custom property, with the
 * at-rules they sit inside.
 *
 * Normalised, because Sass's expanded output is not the source: it strips the
 * quotes from attribute selectors, so `[data-pg-theme="candy"]` is emitted as
 * `[data-pg-theme=candy]`, and it carries preceding comments into the selector
 * text. Matching the source spelling finds nothing and reports it as a missing
 * rule, which is a test failing for a reason that has nothing to do with the
 * stylesheet.
 */
export function rulesDeclaring(property: string): Rule[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const declares = new RegExp(`(^|;|\\{)\\s*${property}\\s*:`);
  const found: Rule[] = [];
  const context: string[] = [];
  let prelude = "";
  let i = 0;

  while (i < source.length) {
    const ch = source[i]!;
    if (ch === "{") {
      const head = prelude.trim();
      prelude = "";
      if (head.startsWith("@")) {
        context.push(head);
        i += 1;
        continue;
      }
      let depth = 1;
      let end = i + 1;
      while (end < source.length && depth > 0) {
        if (source[end] === "{") depth += 1;
        else if (source[end] === "}") depth -= 1;
        end += 1;
      }
      const body = source.slice(i + 1, end - 1);
      if (declares.test(body)) {
        found.push({
          selector: head.replace(/["']/g, "").replace(/\s+/g, " "),
          context: [...context],
        });
      }
      i = end;
      continue;
    }
    if (ch === "}") {
      context.pop();
      prelude = "";
      i += 1;
      continue;
    }
    prelude += ch;
    i += 1;
  }
  return found;
}

export function selectorsDeclaring(property: string): string[] {
  return rulesDeclaring(property).map((r) => r.selector);
}
