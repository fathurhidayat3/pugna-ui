/**
 * The preview harness — theme, colour scheme and navigation for a Pattern,
 * kept outside the pattern itself.
 *
 * Loaded by every Pattern page. It injects one floating bar at the end of the
 * document and touches nothing else, so the markup a reader copies out of a
 * pattern is the application's markup and only that.
 *
 * See `_preview.css` for why this is not part of the pattern's own chrome.
 */

import { nav } from "./_nav.js";

const THEMES = [
  ["default", "Default"],
  ["comfort", "Comfort"],
  ["candy", "Candy"],
  ["sport", "Sport"],
  ["mint", "Mint"],
];

/**
 * Shared with the documentation shell on purpose. A reader who picks `candy`
 * in the docs and opens a pattern is asking to see that pattern in candy; two
 * separate keys would silently answer a different question.
 */
const THEME_KEY = "pugna-docs-theme";
const SCHEME_KEY = "pugna-docs-scheme";
const COLLAPSED_KEY = "pugna-preview-collapsed";

/**
 * Where this pattern's markup can be read in full.
 *
 * A Pattern is meant to be copied, and the harness deliberately keeps its
 * controls out of the page — which leaves a reader looking at a whole working
 * screen with no obvious way to get at it. `blob/HEAD` rather than a branch
 * name: GitHub resolves it to whatever the default branch is, so the link
 * survives the branch being renamed or merged away.
 */
const SOURCE = "https://github.com/fathurhidayat3/pugna-ui/blob/HEAD/preview/";

const ICON = {
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
  source: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 8-5 4 5 4M15 8l5 4-5 4"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8h10m4 0h2M4 16h4m4 0h8"/><circle cx="16" cy="8" r="2"/><circle cx="10" cy="16" r="2"/></svg>`,
};

const root = document.documentElement;
const patterns = nav.find((group) => group.label === "Patterns")?.items ?? [];
const here = location.pathname.split("/").pop() || "index.html";

/** The scheme the page is actually rendering in, asked rather than assumed. */
const pageScheme = () =>
  root.getAttribute("data-pg-scheme") ??
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

function build() {
  const container = document.createElement("div");
  container.className = "pv";

  const options = THEMES.map(
    ([value, label]) => `<option value="${value}">${label}</option>`
  ).join("");

  const jumps = patterns
    .map(
      (item) =>
        `<option value="${item.href}"${item.href === here ? " selected" : ""}>${item.label}</option>`
    )
    .join("");

  container.innerHTML = `
    <div class="pv__bar" role="region" aria-label="Preview controls" data-pg-theme="default">
      <a class="pg-btn pg-btn--sm pg-btn--ghost pg-btn--neutral" href="index.html">
        ${ICON.back}<span class="pv__label">Docs</span>
      </a>

      <label class="pg-visually-hidden" for="pv-pattern">Pattern</label>
      <select class="pg-select pg-select--sm pv__select" id="pv-pattern">${jumps}</select>

      <a class="pg-btn pg-btn--sm pg-btn--ghost pg-btn--neutral"
         href="${SOURCE}${here}" target="_blank" rel="noopener noreferrer">
        ${ICON.source}<span class="pv__label">Source</span>
        <span class="pg-visually-hidden">(opens on GitHub in a new tab)</span>
      </a>

      <span class="pv__sep" aria-hidden="true"></span>

      <label class="pg-visually-hidden" for="pv-theme">Theme</label>
      <select class="pg-select pg-select--sm pv__select" id="pv-theme">${options}</select>

      <div class="pg-choice pv__scheme">
        <input class="pg-switch" type="checkbox" id="pv-scheme">
        <label for="pv-scheme"><span class="pv__label">Dark</span></label>
      </div>

      <button class="pg-btn pg-btn--icon pg-btn--sm pg-btn--ghost pg-btn--neutral"
              type="button" data-pv-collapse aria-label="Hide preview controls">
        ${ICON.close}
      </button>
    </div>

    <button class="pg-btn pg-btn--icon pg-btn--neutral pv__handle"
            type="button" data-pv-expand aria-label="Show preview controls" hidden>
      ${ICON.sliders}
    </button>`;

  document.body.appendChild(container);
  return container;
}

const harness = build();
const bar = harness.querySelector(".pv__bar");
const handle = harness.querySelector("[data-pv-expand]");
const theme = harness.querySelector("#pv-theme");
const scheme = harness.querySelector("#pv-scheme");
const pattern = harness.querySelector("#pv-pattern");

/**
 * The bar runs the opposite scheme to the page.
 *
 * It is documentation sitting on top of a demonstration, and it has to stay
 * legible over both a light pattern and a dark one. Inverting is what makes
 * that true without a single hand-picked colour: the controls inside are
 * ordinary Pugna components reading ordinary semantic tokens, and a subtree
 * that pins `data-pg-scheme` re-declares that whole tier for them — which is
 * exactly why the tokens are declared per-selector rather than once at :root.
 */
function reflectScheme() {
  bar.setAttribute("data-pg-scheme", pageScheme() === "dark" ? "light" : "dark");
  handle.setAttribute("data-pg-scheme", pageScheme() === "dark" ? "light" : "dark");
  handle.setAttribute("data-pg-theme", "default");
}

/**
 * The bar gets out of the pattern's way rather than the pattern working around
 * the bar.
 *
 * A storefront's chat button sits in the same corner, and at 375px the two
 * overlap — the harness is on top, so the pattern's own control cannot be
 * reached at all. Lifting it from here keeps the pattern ignorant of the
 * documentation: `--pg-fab-inset` is the component's own knob, set on the
 * document so it reaches any FAB on the page without knowing one exists.
 */
function reserveSpace() {
  const strip = bar.hidden ? handle : bar;
  const height = Math.ceil(strip.getBoundingClientRect().height);
  root.style.setProperty(
    "--pg-fab-inset",
    `calc(${height}px + var(--pg-space-5) + var(--pg-space-4))`
  );
}

function setCollapsed(collapsed) {
  bar.hidden = collapsed;
  handle.hidden = !collapsed;
  reserveSpace();
  localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
  // Moving focus follows the reader to the control that replaced the one they
  // just used; leaving it on a hidden button strands the keyboard at the end of
  // the document.
  (collapsed ? handle : harness.querySelector("[data-pv-collapse]")).focus();
}

/**
 * A pattern authors its own theme — the storefront is `comfort` — and that is
 * the default rather than the rule. A stored choice is the reader saying what
 * they want to look at, so it wins.
 */
const savedTheme = localStorage.getItem(THEME_KEY);
if (savedTheme) root.setAttribute("data-pg-theme", savedTheme);
theme.value = root.getAttribute("data-pg-theme") ?? "default";

const savedScheme = localStorage.getItem(SCHEME_KEY);
if (savedScheme) root.setAttribute("data-pg-scheme", savedScheme);
scheme.checked = pageScheme() === "dark";

reflectScheme();

// Restored without moving focus: on load nothing has been interacted with yet.
if (localStorage.getItem(COLLAPSED_KEY) === "1") {
  bar.hidden = true;
  handle.hidden = false;
}

reserveSpace();
// The bar wraps to two rows on a narrow screen, so its height is a function of
// the viewport rather than a constant to measure once.
addEventListener("resize", reserveSpace);

theme.addEventListener("change", (event) => {
  root.setAttribute("data-pg-theme", event.target.value);
  localStorage.setItem(THEME_KEY, event.target.value);
});

scheme.addEventListener("change", (event) => {
  const value = event.target.checked ? "dark" : "light";
  root.setAttribute("data-pg-scheme", value);
  localStorage.setItem(SCHEME_KEY, value);
  reflectScheme();
});

// Only meaningful while the page has no pinned scheme, which is the state a
// reader who has never touched the switch is in.
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (root.hasAttribute("data-pg-scheme")) return;
  scheme.checked = pageScheme() === "dark";
  reflectScheme();
});

pattern.addEventListener("change", (event) => {
  location.href = event.target.value;
});

harness
  .querySelector("[data-pv-collapse]")
  .addEventListener("click", () => setCollapsed(true));
handle.addEventListener("click", () => setCollapsed(false));
