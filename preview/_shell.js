import { autoInit } from "../dist/pugna.js";
import { nav, pages } from "./_nav.js";
import { version } from "./_version.js";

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
  expand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 9 5 5 5-5"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
};

/** Escapes text taken from the index before it goes back into markup. */
const escapeHtml = (value) =>
  value.replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
  );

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
      <a class="pg-app__brand" href="../index.html">Pugna UI</a>
      <button class="pg-btn pg-btn--icon pg-btn--sm pg-btn--ghost pg-btn--neutral"
              data-pg-sidebar-toggle aria-label="Toggle navigation">${ICON.menu}</button>
    </div>
    <div class="pg-app__sidebar-body">
      <nav class="pg-nav" aria-label="Documentation">${groups}</nav>
    </div>
    <div class="pg-app__sidebar-footer">
      <span class="docs-version" data-pg-rail-hide>v${version}</span>
    </div>`;
}

function renderHeader(container, title) {
  container.innerHTML = `
    <button class="pg-btn pg-btn--icon pg-btn--sm pg-btn--ghost pg-btn--neutral"
            data-pg-sidebar-toggle aria-label="Toggle navigation">${ICON.menu}</button>
    <h1 class="pg-app__title">${title}</h1>
    <div class="pg-app__header-actions">
      <button class="pg-btn pg-btn--sm pg-btn--outline pg-btn--neutral docs-search__open"
              data-docs-search-open>
        ${ICON.search}
        <span class="docs-search__open-label">Search</span>
        <kbd class="docs-kbd">/</kbd>
      </button>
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

/**
 * The language a sample is written in, read off the sample itself.
 *
 * Every snippet gets a label, which means labelling a hundred of them, which
 * means either an attribute on each — and the guard in
 * `tests/docs-snippets.test.ts` matches the wrapper's exact shape, so an
 * attribute there is a thing to keep in step — or a look at the text. The text
 * is unambiguous enough here: samples are markup, a rule set, a shell command,
 * or JavaScript, and the four do not resemble each other.
 *
 * `data-docs-lang` overrides it where the guess would be wrong.
 */
function languageOf(source) {
  const code = source.trim();
  if (code.startsWith("<") || code.startsWith("<!--")) return "HTML";
  if (/^(npm|pnpm|yarn|bun|npx|node|git|curl)\b/m.test(code)) return "Shell";

  /**
   * CSS is recognised by its declarations, not by a rule block.
   *
   * Several samples here are a handful of bare declarations with no selector
   * around them — the point being made is which token to reach for, and a
   * wrapper would be noise. Looking for `{` called those JavaScript.
   *
   * The JS check is what keeps `import "pugna-ui/tokens.css";` and an options
   * object out: an object literal's `key: value` looks exactly like a
   * declaration, so the language is decided by what surrounds it.
   */
  const declares =
    /^\s*--[\w-]+\s*:/m.test(code) ||
    /^\s*[a-z-]+:\s[^;{]*;\s*$/m.test(code) ||
    // A whole rule on one line — `.thing { border-radius: …; }` — which the
    // token pages use to line several of them up for comparison.
    /\{[^{}]*[a-z-]+\s*:[^{}]*;[^{}]*\}/.test(code);
  const scripts = /\b(import|export|const|let|function|addEventListener)\b|=>/.test(code);
  if (declares && !scripts) return "CSS";

  return "JavaScript";
}

/**
 * Upgrades every authored code sample into the shipped code block.
 *
 * The pages author the minimum — `<div class="docs-code"><code>…</code></div>`
 * — and the component's anatomy is built here rather than typed into a hundred
 * snippets. Two things that would otherwise go wrong:
 *
 * The sample's own source is what `tests/docs-snippets.test.ts` reads, and it
 * matches that exact shape to check the markup inside is escaped. Building the
 * anatomy at runtime keeps the authored source the thing the guard can see; an
 * attribute added to the wrapper would slip a snippet out of the check without
 * failing anything.
 *
 * The listing scrolls sideways, so it needs to be reachable from the keyboard.
 * A scroll container that only a mouse can reach is a genuine barrier, not a
 * nicety, and nothing else on the page gives access to what has scrolled out.
 */
function enhanceCode() {
  for (const block of document.querySelectorAll(".docs-code")) {
    if (block.querySelector(".pg-code__pre")) continue;

    const code = block.querySelector("code");
    if (!code) continue;

    block.classList.add("pg-code");

    const pre = document.createElement("pre");
    pre.className = "pg-code__pre";
    pre.tabIndex = 0;
    code.replaceWith(pre);
    pre.appendChild(code);

    const header = document.createElement("div");
    header.className = "pg-code__header";

    const label = document.createElement("span");
    label.className = "pg-code__label";
    label.textContent = block.dataset.docsLang ?? languageOf(code.textContent ?? "");
    header.appendChild(label);

    const actions = document.createElement("div");
    actions.className = "pg-code__actions";
    header.appendChild(actions);
    block.prepend(header);

    /**
     * A long sample is capped and opens on request.
     *
     * Measured after the block is in its final shape, and only acted on when
     * the listing is genuinely taller than the cap — a toggle on a six-line
     * snippet is furniture that does nothing.
     */
    const CAP = 24 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (pre.scrollHeight > CAP) {
      block.classList.add("pg-code--scroll");

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className =
        "pg-btn pg-btn--icon pg-btn--sm pg-btn--ghost pg-btn--neutral docs-code__expand";
      toggle.innerHTML = ICON.expand;
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Expand code");

      toggle.addEventListener("click", () => {
        const expanded = block.classList.toggle("pg-code--scroll");
        toggle.setAttribute("aria-expanded", String(!expanded));
        toggle.setAttribute("aria-label", expanded ? "Expand code" : "Collapse code");
      });

      actions.appendChild(toggle);
    }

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

    actions.appendChild(button);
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

/**
 * Highlights the section currently being read.
 *
 * The sidebar links to anchors within a page, but only the page itself carried
 * a state — so on a long page every sub-item looked equally inactive. This
 * marks the one in view with `aria-current="location"`, which is the value ARIA
 * defines for "a position within a set", as distinct from the `page` already
 * used for the document itself.
 */
function wireScrollSpy() {
  const here = currentFile();
  const links = new Map();

  for (const link of document.querySelectorAll(".pg-nav__item[href]")) {
    const [file, hash] = link.getAttribute("href").split("#");
    if (file !== here || !hash) continue;
    const section = document.getElementById(hash);
    if (section) links.set(section, link);
  }
  if (links.size === 0) return;

  const sections = [...links.entries()].map(([section, link]) => ({ section, link }));

  let active = null;
  const setActive = (link) => {
    if (link === active) return;
    active?.removeAttribute("aria-current");
    link?.setAttribute("aria-current", "location");
    active = link ?? null;
  };

  /**
   * The last section whose heading has passed under the header is the one being
   * read. Several sections are on screen at once, so "topmost that has crossed
   * the line" is the rule, not "first visible".
   */
  const update = () => {
    // Just below the sticky header, so a heading counts as current the moment
    // it settles beneath it.
    const line = 96;
    let current = null;
    for (const entry of sections) {
      if (entry.section.getBoundingClientRect().top <= line) current = entry;
    }
    setActive(current?.link ?? null);
  };

  /**
   * A plain scroll listener, measured synchronously.
   *
   * IntersectionObserver is the tool this normally calls for, and a
   * requestAnimationFrame throttle is the usual way to tame a scroll handler.
   * Both are driven by the rendering lifecycle, which is suspended whenever the
   * document is hidden — so neither runs, and neither can be exercised, outside
   * a visibly composited page. Reading a handful of rects directly is a few
   * microseconds, always correct, and can actually be proven to work.
   */
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update, { passive: true });
  update();
}

/**
 * Search over the build-time index.
 *
 * Built on Pugna's own dialog, so the palette gets focus containment, Escape,
 * and focus restore from the same component the docs describe.
 */
async function wireSearch() {
  const dialog = document.getElementById("docs-search");
  const input = document.getElementById("docs-search-input");
  const results = document.getElementById("docs-search-results");
  const openers = document.querySelectorAll("[data-docs-search-open]");
  if (!dialog || !input || !results) return;

  let index = [];
  try {
    const response = await fetch("_search-index.json");
    index = await response.json();
  } catch {
    // Search is an enhancement; the docs remain fully navigable without it.
    for (const opener of openers) opener.hidden = true;
    return;
  }

  const RANK = { page: 0, section: 1, heading: 2 };

  function search(query) {
    const needle = query.trim().toLowerCase();
    if (!needle) return index.filter((entry) => entry.kind === "page");

    return index
      .map((entry) => {
        const title = entry.title.toLowerCase();
        // A prefix match is what someone typing a component name wants first.
        const score = title.startsWith(needle)
          ? 0
          : title.includes(needle)
            ? 1
            : entry.context?.toLowerCase().includes(needle)
              ? 3
              : -1;
        return score < 0 ? null : { entry, score: score + RANK[entry.kind] * 0.1 };
      })
      .filter(Boolean)
      .sort((a, b) => a.score - b.score)
      .slice(0, 12)
      .map((hit) => hit.entry);
  }

  function render(query) {
    const hits = search(query);

    if (hits.length === 0) {
      results.innerHTML = `<p class="docs-search__empty">No matches for “${escapeHtml(query)}”.</p>`;
      return;
    }

    results.innerHTML = hits
      .map(
        (hit, i) => `<a class="docs-search__hit" href="${hit.href}" role="option"
             id="docs-hit-${i}" aria-selected="${i === 0}" tabindex="-1">
          <span class="docs-search__title">${escapeHtml(hit.title)}</span>
          ${hit.context ? `<span class="docs-search__context">${escapeHtml(hit.context)}</span>` : ""}
        </a>`
      )
      .join("");

    input.setAttribute("aria-activedescendant", "docs-hit-0");
  }

  const hits = () => [...results.querySelectorAll(".docs-search__hit")];

  function move(step) {
    const all = hits();
    if (all.length === 0) return;
    const current = all.findIndex((hit) => hit.getAttribute("aria-selected") === "true");
    const next = (current + step + all.length) % all.length;
    all[current]?.setAttribute("aria-selected", "false");
    all[next].setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", all[next].id);
    all[next].scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("input", () => render(input.value));

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const selected = hits().find((hit) => hit.getAttribute("aria-selected") === "true");
      if (selected) location.href = selected.getAttribute("href");
    }
  });

  const open = () => {
    render("");
    input.value = "";
    dialog.showModal();
    input.focus();
  };

  for (const opener of openers) opener.addEventListener("click", open);

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      dialog.open ? dialog.close() : open();
    }
    // A bare "/" is the other convention people reach for, but not while they
    // are typing into something.
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.matches("input, textarea, select") || target.isContentEditable);
    if (event.key === "/" && !typing && !dialog.open) {
      event.preventDefault();
      open();
    }
  });
}

/** The search palette, appended once per page. */
function renderSearchDialog() {
  if (document.getElementById("docs-search")) return;

  const dialog = document.createElement("dialog");
  dialog.className = "pg-modal docs-search";
  dialog.id = "docs-search";
  dialog.setAttribute("aria-label", "Search documentation");
  dialog.innerHTML = `
    <div class="docs-search__field">
      ${ICON.search}
      <input class="docs-search__input" id="docs-search-input" type="search"
             placeholder="Search components and tokens…" autocomplete="off"
             role="combobox" aria-expanded="true" aria-controls="docs-search-results"
             aria-label="Search documentation">
      <kbd class="docs-kbd">Esc</kbd>
    </div>
    <div class="docs-search__results" id="docs-search-results" role="listbox"
         aria-label="Search results"></div>`;

  document.body.appendChild(dialog);
}

export function mountShell() {
  const sidebar = document.querySelector("[data-docs-sidebar]");
  const header = document.querySelector("[data-docs-header]");
  const pager = document.querySelector("[data-docs-pager]");
  const title = document.title.replace(/\s*—.*$/, "");

  if (sidebar) renderSidebar(sidebar);
  if (header) renderHeader(header, title);
  if (pager) renderPager(pager);
  renderSearchDialog();

  enhanceCode();
  wireAppearance();
  wireScrollSpy();
  wireSearch();

  // Wires the sidebar, menus, tooltips, modals and tabs on the page.
  autoInit();
}

mountShell();
