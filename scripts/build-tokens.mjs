/**
 * Generates Pugna's colour ramps and verifies them.
 *
 * Every theme is defined by hues and chroma peaks only. Lightness and relative
 * chroma come from one shared curve, so all five themes are structurally
 * identical and a new theme costs three numbers.
 *
 * The script does three jobs:
 *   1. builds each ramp in OKLCH,
 *   2. clips any step that falls outside the sRGB gamut,
 *   3. picks and CHECKS the on-colour for every step against WCAG AA.
 *
 * It fails loudly rather than emitting a ramp whose foreground is unreadable.
 * Pairing white text with a bright brand colour is the obvious thing to reach
 * for and fails AA in every one of these themes, so the check is not academic.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeWithRetry } from "./write-with-retry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/* ------------------------------------------------------------------ *
 * Colour maths — OKLCH <-> sRGB, plus WCAG contrast
 * ------------------------------------------------------------------ */

const linearToSrgb = (c) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
const srgbToLinear = (c) =>
  c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

/** OKLCH (L 0..1, C, H degrees) to linear sRGB, unclamped so gamut can be tested. */
function oklchToLinearRgb(L, C, H) {
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.089484178 * a - 1.291485548 * b;

  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = ([r, g, b]) =>
  [r, g, b].every((c) => c >= -0.000005 && c <= 1.000005);

/**
 * Largest chroma <= target that still fits in sRGB at this L and H.
 * Binary search: cheaper than a full gamut map and visually indistinguishable
 * at the precision we emit.
 */
function clipChroma(L, C, H) {
  if (inGamut(oklchToLinearRgb(L, C, H))) return C;
  let lo = 0;
  let hi = C;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinearRgb(L, mid, H))) lo = mid;
    else hi = mid;
  }
  return lo;
}

function oklchToHex(L, C, H) {
  const rgb = oklchToLinearRgb(L, C, H).map((c) =>
    Math.round(Math.min(1, Math.max(0, linearToSrgb(c))) * 255)
  );
  return "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");
}

const relLuminance = (L, C, H) => {
  const [r, g, b] = oklchToLinearRgb(L, C, H).map((c) => Math.min(1, Math.max(0, c)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastFromLum = (a, b) => {
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
};

const hexLuminance = (hex) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) =>
    srgbToLinear(parseInt(h.slice(i, i + 2), 16) / 255)
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * A translucent foreground resolved against what sits behind it.
 *
 * `color-mix(in oklab, C N%, transparent)` yields C at alpha N, and the alpha
 * is then composited by the browser in sRGB — so the interpolation space of
 * the mix does not enter into it, and this is a straight per-channel blend.
 * Verified against the rendered result rather than assumed.
 */
const overlay = (fgHex, bgHex, alpha) => {
  const channels = (hex) =>
    [0, 2, 4].map((i) => parseInt(hex.replace("#", "").slice(i, i + 2), 16));
  const [fg, bg] = [channels(fgHex), channels(bgHex)];
  return (
    "#" +
    fg
      .map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
};

/* ------------------------------------------------------------------ *
 * The shared curve
 * ------------------------------------------------------------------ */

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

/**
 * Lightness per step. Tuned so each theme's source colour lands around step
 * 400-500, which keeps Pugna's bright, high-lightness character instead of
 * normalising it into a generic mid-tone palette.
 */
const LIGHTNESS = {
  50: 0.975, 100: 0.945, 200: 0.895, 300: 0.84, 400: 0.78, 500: 0.71,
  600: 0.63, 700: 0.55, 800: 0.465, 900: 0.38, 950: 0.28,
};

/** Chroma as a fraction of the theme's peak. Saturation crests mid-ramp. */
const CHROMA_SCALE = {
  50: 0.16, 100: 0.3, 200: 0.55, 300: 0.78, 400: 0.94, 500: 1.0,
  600: 0.99, 700: 0.92, 800: 0.8, 900: 0.65, 950: 0.48,
};

/**
 * Neutrals share the lightness curve but carry only a trace of the theme hue,
 * and extend past it at both ends: step 0 is the paper/on-dark-fill colour and
 * step 1000 is the ink/dark-scheme canvas. Those two extremes are what every
 * on-colour resolves to, so the ramp has to reach further than the hue ramps.
 */
const NEUTRAL_STEPS = [0, ...STEPS, 1000];
const NEUTRAL_LIGHTNESS = { ...LIGHTNESS, 0: 1.0, 1000: 0.15 };
const NEUTRAL_CHROMA = {
  0: 0, 50: 0.002, 100: 0.003, 200: 0.005, 300: 0.007, 400: 0.009, 500: 0.011,
  600: 0.012, 700: 0.013, 800: 0.013, 900: 0.012, 950: 0.01, 1000: 0.008,
};

/* ------------------------------------------------------------------ *
 * Theme definitions
 *
 * Hues and chroma peaks are measured from the original palette, so each theme
 * keeps its identity; the hex each one came from is noted beside it. Where the
 * source palette's second colour was only a lighter tint of the primary, the
 * accent hue is drawn from something already present in that theme rather than
 * invented.
 * ------------------------------------------------------------------ */

const THEMES = {
  default: {
    label: "Default",
    primary: { hue: 120.6, chroma: 0.175 }, // source #b5d43c lime
    accent: { hue: 210, chroma: 0.13 },     // sky; the source secondary was only a lime tint
    neutral: { hue: 120 },                  // source dark #434738 is green-tinted grey
  },
  comfort: {
    label: "Comfort",
    primary: { hue: 68.4, chroma: 0.156 },  // source #ffa939 amber
    accent: { hue: 214.5, chroma: 0.09 },   // source secondary #b8d8e0, a real second hue
    neutral: { hue: 256 },                  // source dark #09264a navy
  },
  candy: {
    label: "Candy",
    primary: { hue: 352.5, chroma: 0.215 }, // source #f752a7 hot pink
    accent: { hue: 270, chroma: 0.16 },     // violet, drawn from the source dark #131e77 indigo
    neutral: { hue: 269 },
  },
  sport: {
    label: "Sport",
    primary: { hue: 40.9, chroma: 0.167 },  // source #eb6e3d burnt orange
    accent: { hue: 90.1, chroma: 0.14 },    // source secondary #ffd764, a real second hue
    neutral: { hue: 293.5 },                // source dark #2d2b36 violet-tinted
  },
  mint: {
    label: "Mint",
    primary: { hue: 186.3, chroma: 0.109 }, // source #5bd3c7 teal
    accent: { hue: 152, chroma: 0.1 },      // soft green; the source secondary was plain grey
    neutral: { hue: 200 },                  // the source dark was pure grey; a hair of cool
  },
};

/** Status colours are theme-independent: danger must read as danger everywhere. */
const STATUS = {
  info: { hue: 249.1, chroma: 0.143 },    // source #4fa4f3
  success: { hue: 183.9, chroma: 0.127 }, // source #2bcbba
  warning: { hue: 85.5, chroma: 0.146 },  // source #ffcc54
  danger: { hue: 26.7, chroma: 0.198 },   // source #f6554d
};

/* ------------------------------------------------------------------ *
 * Ramp construction
 * ------------------------------------------------------------------ */

const AA_TEXT = 4.5; // WCAG 2.2 AA, normal text
const AA_NON_TEXT = 3.0; // WCAG 2.2 AA, UI components and graphics

function buildRamp(
  { hue, chroma },
  { steps = STEPS, lightness = LIGHTNESS, scale = CHROMA_SCALE } = {}
) {
  const ramp = steps.map((step) => {
    const L = lightness[step];
    const target = chroma * scale[step];
    const C = clipChroma(L, target, hue);
    return {
      step, L, C, hue,
      clipped: C < target - 0.0005,
      hex: oklchToHex(L, C, hue),
      lum: relLuminance(L, C, hue),
    };
  });
  ramp.at = (step) => ramp.find((e) => e.step === step);
  return ramp;
}

const buildNeutralRamp = ({ hue }) =>
  buildRamp(
    { hue, chroma: 1 },
    { steps: NEUTRAL_STEPS, lightness: NEUTRAL_LIGHTNESS, scale: NEUTRAL_CHROMA }
  );

/**
 * Pick the readable foreground for a step from the neutral ramp's extremes.
 * Steps in the mid band may legitimately fail both — a colour at L~0.6 cannot
 * have AA contrast with either paper or ink. Those steps are decorative
 * (borders, icons, chart fills) and the semantic layer never puts text on them.
 */
function resolveOnColor(entry, neutral) {
  const paper = neutral.at(0);
  const ink = neutral.at(1000);
  const vsPaper = contrastFromLum(entry.lum, paper.lum);
  const vsInk = contrastFromLum(entry.lum, ink.lum);
  const usePaper = vsPaper >= vsInk;
  return {
    on: usePaper ? 0 : 1000,
    ratio: Math.max(vsPaper, vsInk),
    textSafe: Math.max(vsPaper, vsInk) >= AA_TEXT,
  };
}

/**
 * Status ramps are theme-independent, so they are built once. They still have
 * to be checked against each theme's neutral, because the pairings that use
 * them — solid fill against paper-white text, link text against the page —
 * involve both.
 */
const STATUS_RAMPS = Object.fromEntries(
  Object.entries(STATUS).map(([name, def]) => [name, buildRamp(def)])
);

/**
 * The inverse text tier's mix percentages, read out of the stylesheet that
 * declares them.
 *
 * The light and dark blocks state the same pair, so both are collected and
 * required to agree — if the two schemes ever diverge, one of them is going
 * unchecked, and picking either silently would hide that.
 */
function readInverseMix() {
  const source = readFileSync(resolve(ROOT, "src/styles/tokens/_semantic.scss"), "utf8");
  const mix = {};

  for (const tier of ["muted", "subtle"]) {
    const found = [
      ...source.matchAll(
        new RegExp(
          `--pg-text-inverse-${tier}:\\s*color-mix\\([^;]*?(\\d+(?:\\.\\d+)?)%`,
          "g"
        )
      ),
    ].map((match) => Number(match[1]));

    if (found.length === 0) {
      throw new Error(
        `Could not read --pg-text-inverse-${tier} from _semantic.scss. The ` +
          `contract check for the inverse surface reads its percentages from ` +
          `there; it must not fall back to a guess.`
      );
    }
    if (new Set(found).size > 1) {
      throw new Error(
        `--pg-text-inverse-${tier} is declared as ${found.join("% and ")}% in ` +
          `different Color Schemes. One of them would go unverified.`
      );
    }

    mix[tier] = found[0] / 100;
  }

  return mix;
}

/**
 * The pairings the semantic layer actually ships. These are contracts: if one
 * breaks, a real component becomes unreadable, so the build fails. Steps
 * outside this list are free to sit in the crossover band.
 */
function contractChecks(primary, accent, neutral) {
  const ink = neutral.at(1000);
  const paper = neutral.at(0);
  const c = (a, b) => contrastFromLum(a.lum, b.lum);

  const cases = [];
  // Every intent in `$intents` gets the same token set from the same mixin —
  // primary, accent, and the four status ramps alike — but only the first two
  // were ever checked. The four status ramps do pass, and passed before they
  // were listed here; the point is that nothing was verifying it. Half the
  // shipped intents sat outside a build step whose whole purpose is to make
  // contrast a thing that fails loudly rather than a thing someone notices.
  const intents = [["primary", primary], ["accent", accent], ...Object.entries(STATUS_RAMPS)];
  for (const [name, ramp] of intents) {
    cases.push(
      // Light scheme
      [`${name} solid fill / paper text`, c(ramp.at(700), paper), AA_TEXT],
      [`${name} subtle fill / deep text`, c(ramp.at(100), ramp.at(900)), AA_TEXT],
      [`${name} link text / paper`, c(ramp.at(800), paper), AA_TEXT],
      // Only borders that CARRY MEANING owe 3:1 — input outlines, focus rings,
      // selected states. Decorative card edges and dividers use neutral-200 and
      // are deliberately not tested here.
      [`${name} interactive border / paper`, c(ramp.at(600), paper), AA_NON_TEXT],
      [`${name} focus ring / paper`, c(ramp.at(700), paper), AA_NON_TEXT],
      // Dark scheme: surfaces come from the deep neutrals, accents from the light end
      [`${name} solid fill / ink text (dark)`, c(ramp.at(400), ink), AA_TEXT],
      [`${name} link text / ink (dark)`, c(ramp.at(300), ink), AA_TEXT],
      [`${name} border / ink (dark)`, c(ramp.at(600), ink), AA_NON_TEXT]
    );
  }
  // Neutral surface/text pairs carry the majority of any admin UI.
  cases.push(
    ["body text / paper", c(neutral.at(900), paper), AA_TEXT],
    ["muted text / paper", c(neutral.at(700), paper), AA_TEXT],
    ["body text / ink (dark)", c(neutral.at(200), ink), AA_TEXT],
    ["muted text / ink (dark)", c(neutral.at(400), ink), AA_TEXT]
  );

  /**
   * The inverse surface, where a card flips to the opposite end of the neutral
   * ramp and takes its text tier with it.
   *
   * Checked because this is where the ramp maths stops being the whole story.
   * Every pairing above is one shipped token against another; these are a
   * translucent token composited over a surface, and the card variant got them
   * wrong in a way no step-to-step check could see — muted body copy landed at
   * 2.08:1 in the light scheme and 1.70:1 in dark, because the token it read
   * was mixed for the page rather than for the card under it.
   *
   * The percentages are READ from `_semantic.scss` rather than restated here.
   * Stating them twice would mean this check silently stopped describing what
   * ships the first time someone tuned the stylesheet — the check would still
   * pass, against numbers no longer in the product. Parsing the source of
   * truth means a tuned value is re-verified automatically, and a value that
   * cannot be found fails the build rather than defaulting to something.
   */
  const INVERSE_MIX = readInverseMix();
  for (const [scheme, surface, text] of [
    ["light", neutral.at(900), neutral.at(0)],
    ["dark", neutral.at(100), neutral.at(1000)],
  ]) {
    const label = scheme === "dark" ? " (dark)" : "";
    cases.push([`inverse surface / its text${label}`, c(text, surface), AA_TEXT]);
    for (const [tier, alpha] of Object.entries(INVERSE_MIX)) {
      const composited = hexLuminance(overlay(text.hex, surface.hex, alpha));
      cases.push([
        `inverse surface / ${tier} text${label}`,
        contrastFromLum(composited, surface.lum),
        AA_TEXT,
      ]);
    }
  }
  return cases.map(([label, ratio, min]) => ({ label, ratio, min, pass: ratio >= min }));
}

/* ------------------------------------------------------------------ *
 * Emit
 * ------------------------------------------------------------------ */

const fmt = (n, p = 4) => String(Number(n.toFixed(p)));
const oklchValue = ({ L, C, hue }) =>
  `oklch(${fmt(L * 100, 2)}% ${fmt(C)} ${fmt(hue, 2)})`;

function rampBlock(name, ramp, indent = "  ") {
  return ramp
    .map((e) => `${indent}--pg-${name}-${e.step}: ${oklchValue(e)};`)
    .join("\n");
}

const problems = [];
const report = [];
const contracts = [];

let css = `/**
 * GENERATED FILE — do not edit.
 * Run \`npm run build:tokens\` to regenerate. Source: scripts/build-tokens.mjs
 *
 * Primitive colour ramps. These carry no meaning; the semantic layer in
 * _semantic.scss decides what each step is FOR. Components never read these.
 */

@layer pugna.tokens {
`;

// Status ramps are global — emitted once, outside any theme selector.
css += `:root {\n`;
for (const [name, def] of Object.entries(STATUS)) {
  css += `  /* ${name} */\n${rampBlock(name, buildRamp(def))}\n\n`;
}
css = css.replace(/\n\n$/, "\n");
css += `}\n\n`;

for (const [key, theme] of Object.entries(THEMES)) {
  const primary = buildRamp(theme.primary);
  const accent = buildRamp(theme.accent);
  const neutral = buildNeutralRamp(theme.neutral);

  for (const [rampName, ramp] of [["primary", primary], ["accent", accent]]) {
    for (const entry of ramp) {
      const { on, ratio, textSafe } = resolveOnColor(entry, neutral);
      report.push({
        theme: key, ramp: rampName, step: entry.step, hex: entry.hex,
        on, ratio, textSafe, clipped: entry.clipped,
      });
    }
  }

  for (const check of contractChecks(primary, accent, neutral)) {
    contracts.push({ theme: key, ...check });
    if (!check.pass) {
      problems.push(
        `${key}: ${check.label} is ${check.ratio.toFixed(2)}:1, needs ${check.min}:1`
      );
    }
  }

  // The default theme also owns :root, so a consumer gets a working system
  // with no data-theme attribute at all.
  const selector = key === "default" ? `:root,\n[data-pg-theme="default"]` : `[data-pg-theme="${key}"]`;

  css += `/* ${theme.label} */\n${selector} {\n`;
  css += `  --pg-theme-name: "${key}";\n\n`;
  css += `${rampBlock("primary", primary)}\n\n`;
  css += `${rampBlock("accent", accent)}\n\n`;
  css += `${rampBlock("neutral", neutral)}\n`;
  css += `}\n\n`;
}

css += `}\n`; // close @layer pugna.tokens

const outFile = resolve(ROOT, "src/styles/tokens/_ramps.generated.scss");
const writeAttempts = writeWithRetry(outFile, css);

/* ------------------------------------------------------------------ *
 * Verification report
 * ------------------------------------------------------------------ */

const pad = (s, n) => String(s).padEnd(n);

console.log("\nSemantic contracts — the pairings the stylesheet actually ships\n");
console.log(pad("theme", 9) + pad("pairing", 38) + pad("ratio", 9) + pad("min", 6) + "");
console.log("-".repeat(65));
for (const c of contracts) {
  console.log(
    pad(c.theme, 9) + pad(c.label, 38) +
    pad(c.ratio.toFixed(2) + ":1", 9) + pad(c.min.toFixed(1), 6) +
    (c.pass ? "ok" : "FAIL")
  );
}

const decorative = report.filter((r) => !r.textSafe);
console.log(
  `\n${decorative.length} of ${report.length} hue steps sit in the crossover band ` +
  `(no AA foreground at any lightness) and are decorative-only: ` +
  [...new Set(decorative.map((d) => d.step))].sort((a, b) => a - b).join(", ")
);
const clipped = report.filter((r) => r.clipped).length;
console.log(`${clipped} steps were chroma-clipped to fit sRGB (expected at the dark end of bright hues).`);

// The pairing this whole file exists to prevent.
console.log("\nWhite text on a primary fill — the naive pairing, and what we ship instead:");
const whiteLum = hexLuminance("#ffffff");
for (const [key, theme] of Object.entries(THEMES)) {
  const ramp = buildRamp(theme.primary);
  console.log(
    `  ${pad(key, 9)} step 400 -> ${contrastFromLum(ramp.at(400).lum, whiteLum).toFixed(2)}:1 (fails AA)` +
      `   step 700 ${ramp.at(700).hex} -> ${contrastFromLum(ramp.at(700).lum, whiteLum).toFixed(2)}:1 (shipped)`
  );
}

console.log(
  `\nWrote ${outFile.replace(ROOT + "\\", "").replace(ROOT + "/", "")}` +
    (writeAttempts > 1 ? `  (write retried ${writeAttempts - 1}x)` : "")
);

if (problems.length) {
  console.error(`\n${problems.length} contract failure(s):`);
  for (const p of problems) console.error("  " + p);
  process.exitCode = 1;
} else {
  console.log(`All ${contracts.length} semantic contracts pass across ${Object.keys(THEMES).length} themes.\n`);
}
