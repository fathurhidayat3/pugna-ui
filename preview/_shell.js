import { autoInit } from "../dist/pugna.js";
import { nav, pages } from "./_nav.js";

/**
 * Renders the documentation chrome into every page.
 *
 * Each page ships the app-shell skeleton with two empty containers; this fills
 * them. That ordering matters — the page's own content is in the markup and
 * paints immediately, and only the navigation arrives a tick later. Injecting
 * the whole shell from script would blank the page until the module loaded.
 *
 * The shell is Pugna's own layout and nav components rather than bespoke
 * documentation CSS, so browsing the docs exercises the same code the docs
 * describe.
 */

const ICON = {
  chevron: `<svg class="pg-nav__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>`,
};

/** The file name of the current page, defaulting to the directory index. */
function currentFile() {
  const last = location.pathname.split("/").pop();
  return last && last.length > 0 ? last : "index.html";
}

function renderSidebar(container) {
  const here = currentFile();

  const groups = nav
    .map((group) => {
      const items = group.items
        .map((item) => {
          const [file, hash] = item.href.split("#");
          const isPage = file === here;
          // Only a link with no fragment represents "this page"; an anchor
          // within it is a position, not a destination.
          const current = isPage && !hash ? ' aria-current="page"' : "";
          return `<li><a class="pg-nav__item" href="${item.href}"${current}>
            <span class="pg-nav__label">${item.label}</span>
          </a></li>`;
        })
        .join("");

      const id = `nav-${group.label.toLowerCase().replace(/\s+/g, "-")}`;
      return `<p class="pg-nav__section-label" id="${id}">${group.label}</p>
        <ul class="pg-nav__list" aria-labelledby="${id}">${items}</ul>`;
    })
    .join("");

  container.innerHTML = `
    <div class="pg-app__sidebar-header">
      <a class="pg-app__brand" href="index.html">Pugna</a>
      <button class="pg-btn pg-btn--icon pg-btn--sm pg-btn--ghost pg-btn--neutral"
              data-pg-sidebar-toggle aria-label="Toggle navigation">${ICON.menu}</button>
    </div>
    <div class="pg-app__sidebar-body">
      <nav class="pg-nav" aria-label="Documentation">${groups}</nav>
    </div>
    <div class="pg-app__sidebar-footer">
      <span class="docs-version">v2.0.0-alpha</span>
    </div>`;
}

function renderHeader(container, title) {
  container.innerHTML = `
    <button class="pg-btn pg-btn--icon pg-btn--sm pg-btn--ghost pg-btn--neutral"
            data-pg-sidebar-toggle aria-label="Toggle navigation">${ICON.menu}</button>
    <h1 class="pg-app__title">${title}</h1>
    <div class="pg-app__header-actions">
      <label class="docs-visually-hidden" for="docs-theme">Theme</label>
      <select class="pg-select pg-select--sm" id="docs-theme" style="inline-size:auto">
        <option value="default">Default</option>
        <option value="comfort">Comfort</option>
        <option value="candy">Candy</option>
        <option value="sport">Sport</option>
        <option value="mint">Mint</option>
      </select>
      <div class="pg-choice">
        <input class="pg-switch" type="checkbox" id="docs-scheme">
        <label for="docs-scheme">Dark</label>
      </div>
    </div>`;
}

/** Previous/next links, so a reader can move through the docs in order. */
function renderPager(container) {
  const here = currentFile();
  const index = pages.findIndex((page) => page.href === here);
  if (index === -1) return;

  const previous = pages[index - 1];
  const next = pages[index + 1];

  container.innerHTML = `
    ${previous
      ? `<a class="docs-pager__link" href="${previous.href}">
           <span class="docs-pager__dir">Previous</span>
           <span class="docs-pager__label">${previous.label}</span>
         </a>`
      : `<span></span>`}
    ${next
      ? `<a class="docs-pager__link docs-pager__link--next" href="${next.href}">
           <span class="docs-pager__dir">Next</span>
           <span class="docs-pager__label">${next.label}</span>
         </a>`
      : `<span></span>`}`;
}

/** A copy button on every code sample. */
function enhanceCode() {
  for (const block of document.querySelectorAll(".docs-code")) {
    if (block.querySelector(".docs-code__copy")) continue;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "pg-btn pg-btn--icon pg-btn--sm pg-btn--ghost pg-btn--neutral docs-code__copy";
    button.innerHTML = ICON.copy;
    button.setAttribute("aria-label", "Copy code");

    button.addEventListener("click", async () => {
      const code = block.querySelector("code")?.textContent ?? "";
      try {
        await navigator.clipboard.writeText(code);
        button.dataset.docsCopied = "";
        // The confirmation is announced as well as shown; a purely visual tick
        // tells a screen-reader user nothing.
        button.setAttribute("aria-label", "Copied");
        setTimeout(() => {
          delete button.dataset.docsCopied;
          button.setAttribute("aria-label", "Copy code");
        }, 1500);
      } catch {
        button.setAttribute("aria-label", "Copy failed");
      }
    });

    block.appendChild(button);
  }
}

/** Theme and colour-scheme controls, persisted so they survive navigation. */
function wireAppearance() {
  const root = document.documentElement;
  const theme = document.getElementById("docs-theme");
  const scheme = document.getElementById("docs-scheme");

  const savedTheme = localStorage.getItem("pugna-docs-theme") ?? "default";
  root.setAttribute("data-pg-theme", savedTheme);
  if (theme) theme.value = savedTheme;

  const savedScheme = localStorage.getItem("pugna-docs-scheme");
  if (savedScheme) root.setAttribute("data-pg-scheme", savedScheme);
  if (scheme) {
    scheme.checked =
      savedScheme === "dark" ||
      (!savedScheme && matchMedia("(prefers-color-scheme: dark)").matches);
  }

  theme?.addEventListener("change", (event) => {
    const value = event.target.value;
    root.setAttribute("data-pg-theme", value);
    localStorage.setItem("pugna-docs-theme", value);
  });

  scheme?.addEventListener("change", (event) => {
    const value = event.target.checked ? "dark" : "light";
    root.setAttribute("data-pg-scheme", value);
    localStorage.setItem("pugna-docs-scheme", value);
  });
}

export function mountShell() {
  const sidebar = document.querySelector("[data-docs-sidebar]");
  const header = document.querySelector("[data-docs-header]");
  const pager = document.querySelector("[data-docs-pager]");
  const title = document.title.replace(/\s*—.*$/, "");

  if (sidebar) renderSidebar(sidebar);
  if (header) renderHeader(header, title);
  if (pager) renderPager(pager);

  enhanceCode();
  wireAppearance();

  // Wires the sidebar, menus, tooltips, modals and tabs on the page.
  autoInit();
}

mountShell();
