/**
 * The documentation's information architecture — one source of truth.
 *
 * Both the sidebar and the previous/next footer links are generated from this,
 * so a page can never exist without a way to reach it. The shape is
 * deliberately plain data: when the docs move to a static site generator, this
 * file moves across unchanged.
 *
 * Components are grouped by WHAT THEY ARE FOR, not by how they render. Menu,
 * Tooltip, Modal and Drawer all use the top layer, but a reader looking for a
 * dropdown is thinking "I need an action", not "I need something in the top
 * layer". The one exception is Overlays, which earns its place because Modal
 * and Drawer genuinely are the same thing at different geometry.
 */

export const nav = [
  {
    label: "Foundations",
    items: [
      { label: "Overview", href: "index.html" },
      { label: "Frameworks", href: "frameworks.html" },
      { label: "AI agents", href: "ai.html" },
      { label: "Colour & themes", href: "colour.html" },
      { label: "Tokens", href: "tokens.html" },
    ],
  },
  {
    label: "Layout",
    items: [
      { label: "App shell", href: "layout.html" },
      { label: "Card", href: "layout.html#card" },
      { label: "Breadcrumb", href: "layout.html#breadcrumb" },
      { label: "Divider", href: "layout.html#divider" },
      { label: "Keyboard key", href: "layout.html#kbd" },
    ],
  },
  {
    label: "Actions",
    items: [
      { label: "Button", href: "actions.html" },
      { label: "Menu", href: "actions.html#menu" },
      { label: "Floating action button", href: "actions.html#fab" },
    ],
  },
  {
    label: "Forms",
    items: [
      { label: "Field", href: "forms.html" },
      { label: "Text inputs", href: "forms.html#inputs" },
      { label: "Range", href: "forms.html#range" },
      { label: "File input", href: "forms.html#file" },
      { label: "Choice controls", href: "forms.html#choice" },
    ],
  },
  {
    label: "Data display",
    items: [
      { label: "Table", href: "data.html" },
      { label: "Badge", href: "data.html#badge" },
      { label: "Tabs", href: "data.html#tabs" },
      { label: "Accordion", href: "data.html#accordion" },
      { label: "Pagination", href: "data.html#pagination" },
      { label: "Avatar", href: "data.html#avatar" },
      { label: "Code block", href: "data.html#code" },
    ],
  },
  {
    label: "Feedback",
    items: [
      { label: "Alert", href: "feedback.html" },
      { label: "Toast", href: "feedback.html#toast" },
      { label: "Tooltip", href: "feedback.html#tooltip" },
      { label: "Progress", href: "feedback.html#progress" },
      { label: "Spinner", href: "feedback.html#spinner" },
      { label: "Skeleton", href: "feedback.html#skeleton" },
      { label: "Empty state", href: "feedback.html#empty" },
    ],
  },
  {
    label: "Overlays",
    items: [
      { label: "Modal", href: "overlays.html" },
      { label: "Drawer", href: "overlays.html#drawer" },
    ],
  },
  {
    label: "Patterns",
    items: [
      { label: "Admin dashboard", href: "app.html" },
      { label: "Content list", href: "content-list.html" },
      { label: "Record detail", href: "record-detail.html" },
      { label: "Sign in", href: "sign-in.html" },
      { label: "Shop homepage", href: "shop.html" },
      { label: "Property landing", href: "property-landing.html" },
    ],
  },
];

/** Every page, flattened and de-duplicated, in reading order. */
export const pages = nav.flatMap((group) =>
  group.items
    .filter((item) => !item.href.includes("#"))
    .map((item) => ({ ...item, group: group.label }))
);
