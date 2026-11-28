# UI system (Linear style)

Calm, linear, information-dense. 1 px borders, 6–8 px radii, compact paddings, subtle hover washes (`--hover`, `--surface-2`), no gradients, no heavy shadows, no big decorative images. Light and dark only.

## Files

| File | Purpose |
|---|---|
| `tokens.css` | CSS custom properties: `:root` (light) and `[data-theme='dark']`. Colour values mirror `lib/tokens.ts`. |
| `base.scss` | Reset, body, headings, links, focus ring, code, and all utility/component classes below. |
| `categories.scss` | Category palette (`[data-cat-color]`), `.cat-badge`, `.cat-icon`. |
| `toast.scss` | react-toastify restyle (token based, follows the theme through CSS). |
| `header.module.scss`, `footer.module.scss`, `chrome.module.scss` | Shell only (header, nav, reader menu, footer, back-to-top, progress line, 404, empty state). Page agents should not import them. |

Imported once, in this order, by `app/(frontend)/layout.tsx`: `tokens.css`, `base.scss`, `categories.scss`, react-toastify CSS, `toast.scss`. Page code only adds its own CSS modules and uses the tokens and classes here.

Fonts (set on `<html>` by `next/font`): `--font-sans` Geist, `--font-mono` Geist Mono, `--font-body` Inter (article body, 16 px / 17 px from 768). Never redefine those three. Use the stacks `--font-ui`, `--font-code`, `--font-reading` (article body only: `font-family: var(--font-reading)`).

## Theme

`public/theme-init.js` sets `<html data-theme="light|dark">` from `localStorage['hsb-theme']` (falls back to the OS preference). `ThemeToggle` flips it. Write theme rules as `[data-theme='dark'] .x { … }` or, better, use tokens and write none.

## Tokens

Colour (light / dark):

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #FFFFFF | #0B0C0E | page |
| `--surface` | #F8F9FA | #111214 | cards, inputs, code |
| `--surface-2` | #F1F2F4 | #17181B | hover, active nav, badges |
| `--border` | #E6E7EA | #23252A | hairlines (decorative) |
| `--border-strong` | #D7D9DE | #2E3035 | card hover, popovers, buttons |
| `--control-border` | #80858E | #6B7078 | form control outline (3:1) |
| `--text` | #111214 | #EDEEF0 | body text |
| `--text-muted` | #5C6068 | #8A8F98 | secondary text (AA) |
| `--text-subtle` | #8A8F98 | #62666D | **decorative only** (large 404 code, separators). Never for readable text |
| `--accent` | #4F5BD5 | #7C86FF | links, focus ring, active state |
| `--accent-strong` | #4F5BD5 | #5E6AD2 | primary button bg (white text) |
| `--accent-hover` | #4450C0 | #5560C7 | primary button hover |
| `--on-accent` | #FFFFFF | #FFFFFF | text on `--accent-strong` |
| `--focus` | #4F5BD5 | #7C86FF | focus ring |
| `--success` | #167A45 | #3FB97C | text/icons |
| `--warning` | #9A5B00 | #E5A23B | text/icons |
| `--danger` | #C4343A | #F0716F | text/icons, errors |
| `--danger-strong` | #C4343A | #C4343A | danger button bg (white text) |

Also: `--bg-glass`, `--overlay`, `--hover` (transparent hover wash), `--selection`, `--shadow-sm`, `--shadow-popover`, code tokens `--code-bg/--code-fg/--code-border/--code-num`.

Type scale (size / line height): `--text-xs` 12/16, `--text-sm` 13/20, `--text-base` 14/22, `--text-md` 15/1.6 (body), `--text-lg` 16/26, `--text-xl` 18/28, `--text-2xl` 20/28, `--text-3xl` 24/32, `--text-4xl` 30/36, `--text-5xl` 36/40, `--text-6xl` 44/48. Line heights are `--leading-<name>`. Tracking: `--tracking-tight` (headings), `--tracking-snug`, `--tracking-caps`.

Spacing (4 px grid): `--space-1` 4, `2` 8, `3` 12, `4` 16, `5` 20, `6` 24, `7` 28, `8` 32, `9` 36, `10` 40, `12` 48, `14` 56, `16` 64 px.
Radii: `--radius-xs` 4, `--radius-sm` 6, `--radius-md` 8, `--radius-lg` 12, `--radius-pill`.
Layout: `--page-max` 1200px, `--content-max` 720px, `--measure` 68ch, `--gutter` 16px (24px from 768px), `--header-height` 56px, `--tap` 44px.
Motion: `--dur-fast` 100ms, `--dur` 160ms, `--dur-slow` 240ms, `--ease`. Layers: `--z-header` 50, `--z-popover` 60, `--z-toast`, `--z-skip`.


## Classes

Layout
- `.page`: centred column, max 1200 px content, gutters 24/16 px. `.page--narrow`: 720 px (`--content-max`), for articles, forms, auth.
- `.section` (padding-block 32/48), `.section--tight` (24/32): vertical rhythm for a page body, e.g. `<div className="page section">`.
- `.stack-1|2|3|4|6|8|12`: vertical gap between direct children (margin based, safe with images).
- `.row`: flex, wrap, centred, gap `var(--gap, 8px)`. Modifiers `.row--between`, `.row--end`, `.row--start`, `.row--nowrap`. Gap helpers `.gap-1|2|3|4|6`.
- `.grid-cards`: `repeat(auto-fill, minmax(240px, 1fr))`, gaps 32/24.
- `.divider`: 1 px rule (also bare `<hr>`).

Text
- `.muted`, `.text-xs|sm|base|lg`, `.eyebrow` (12 px uppercase muted label), `.truncate`, `.clamp-2`, `.clamp-3`, `.link` (accent link; bare `<a>` without a class is also accent).
- `.page-title` (the one `<h1>`: 30 px, 36 px from 768), `.page-lede` (muted intro, max 68ch), `.section-header` (title left, action right, bottom hairline; put an `<h2>` inside).
- `.visually-hidden`, `.skip-link` (already in the layout).

Controls
- `.btn` with `.btn--primary`, `.btn--secondary`, `.btn--ghost`, `.btn--danger`; size `.btn--sm`; `.btn--block`. 36 px (28 px small) with an invisible hit area that reaches 44 px; real 44 px on touch (`pointer: coarse`). Works on `<button>` and `<a>`.
- `.icon-btn`: 36 px square ghost icon button (18 px svg). Always add a `.visually-hidden` label or `aria-label`.
- Forms: `.field` (label + control + messages, flex column), `.label`, `.input` (also used for `<select>`), `.textarea`, `.hint`, `.error`, `.checkbox` (`<label className="checkbox"><input type="checkbox" /> Text</label>`). Set `aria-invalid="true"` on the control for the error border and wire `.error` with `aria-describedby`. Inputs are 16 px on mobile (no iOS zoom), 15 px from 768.
- `.alert` with `.alert--error`, `.alert--success`, `.alert--info` (neutral surface, coloured left bar; use `role="alert"` for errors).

Surfaces and small parts
- `.card`: bordered surface, 8 px radius, 16 px padding, hover `--border-strong`. `.card--flush` (no padding, clips an image), `.card--static` (no hover).
- `.kbd`, `.pill` (neutral rounded tag, `<span>` or `<a>`), `.badge` (+ `--accent|success|warning|danger`), `.skeleton` (pulse), `.empty` (dashed empty-state box; `components/EmptyState.tsx` wraps it).

## Image rules (owner decision: images were too big, content lacked space)

- Post card in a grid: small 16:9 thumbnail, **max 240 px wide** (`.thumb`, already `max-width: 240px`). Put the text beside or below it, not over it.
- List row: **112 × 63** thumbnail on the left or right (`.thumb.thumb--list`).
- Home featured story: **one** larger 16:9 image, **max 560 px wide** (`.thumb.thumb--feature`).
- Article cover: inside the 720 px column, `max-height: 400px; object-fit: cover`, 8 px radius (`.cover`).
- No full-bleed hero images anywhere. No decorative background images.
- Avatars 20–32 px: `.avatar` (24), `.avatar--sm` (20), `.avatar--lg` (32).
- Always give `<img>`/`next/image` explicit `width` and `height` (or `fill` in a sized, aspect-ratio box) to avoid layout shift. `img` is `display:block; max-width:100%; height:auto` globally.

## Category colours

Palette (10, very subtle tints): `blue, teal, amber, indigo, rose, plum, terracotta, green, sage, slate` (slate is the neutral default). Icons (`lib/categoryIcons.ts`): `chip, flask, sigma, planet, brain, lightbulb, columns, globe, sprout, book, hash` (default `hash`), rendered by `components/ui/CategoryIcon.tsx` in `--cat-icon`. Source of truth: `lib/categoryColors.ts` (`CATEGORY_COLORS`, `CategoryColor`, `resolveCategoryColor(color, slug)`).

- Payload: `Categories.color` select field (default `slate`, admin description "Badge colour on the site").
- CAL: `CategoryView.color: CategoryColor` is always set. When the stored value is missing, `lib/cal/dto.ts` picks a palette entry from a hash of the slug.
- CSS: put `data-cat-color="<name>"` on any element and read `--cat-icon` inside it (light and dark values in `categories.scss`). Only icons are coloured; badges and the category page header use neutral tokens.
- `components/ui/CategoryBadge.tsx`: `CategoryBadge({ category: { name, slug, color }, size?: 'sm' | 'md', asLink?: boolean })`. Pill with dot and name, links to `/category/<slug>`. Inside a card whose title link covers the whole card, wrap the badge in the card's `badgeSlot` (position relative, z-index 1) so it stays a separate, clickable link. Use `asLink={false}` only inside an element that is itself a link (no nested anchors).
- `components/ui/CategoryDot.tsx`: `CategoryDot({ color?, slug?, icon?, size? })`, kept for compatibility: renders `CategoryIcon` (14 px). Always next to the category name.
- Both are server-safe (no hooks) and can also be used in client components. Colour is never the only signal: the name is always present.

## Contrast (WCAG AA), computed with the WCAG relative-luminance formula

Verified by `CONTRAST_PAIRS` in `lib/tokens.ts` (text 4.5, controls and focus 3). Calculated ratios (light / dark):

| Pair | Light | Dark |
|---|---|---|
| `--text` on `--bg` | 18.7 | 16.8 |
| `--text` on `--surface-2` | 16.7 | 15.3 |
| `--text-muted` on `--bg` | 6.3 | 6.0 |
| `--text-muted` on `--surface` | 6.0 | 5.8 |
| `--text-muted` on `--surface-2` | 5.6 | 5.5 |
| `--accent` on `--bg` | 5.5 | 6.3 |
| `--accent` on `--surface-2` | 5.0 | 5.7 |
| `--on-accent` on `--accent-strong` | 5.5 | 4.7 |
| `--on-accent` on `--accent-hover` | 6.7 | 5.4 |
| `--on-accent` on `--danger-strong` | 5.4 | 5.4 |
| `--success` on `--bg` / `--surface-2` | 5.4 / 4.8 | 7.9 / 7.1 |
| `--warning` on `--bg` / `--surface-2` | 5.4 / 4.8 | 8.9 / 8.1 |
| `--danger` on `--bg` / `--surface-2` | 5.4 / 4.8 | 6.8 / 6.2 |
| `--control-border` on `--bg` / `--surface-2` (needs 3) | 3.7 / 3.3 | 3.9 / 3.6 |
| `--focus` on `--bg` / `--surface-2` (needs 3) | 5.5 / 5.0 | 6.3 / 5.7 |
| `--text-subtle` on `--bg` (decorative only) | 3.2 | 3.4 |

Values adjusted from the brief: light success `#167A45`, warning `#9A5B00`, danger `#C4343A` (brighter greens/ambers failed 4.5 on `--surface-2`); dark `--accent-hover` is darker than `--accent-strong` (a lighter hover would drop white text below 4.5); added `--control-border` because `--border`/`--border-strong` are decorative hairlines (about 1.3:1) and form fields need 3:1; added `--danger-strong` because white on the dark `--danger` fails.
Category icons: every `--cat-icon` tone is at least 3:1 on `--bg` and `--surface` in both themes (UI graphic minimum).

## Accessibility rules the system relies on

One `<h1>` per page. Visible focus ring everywhere (`:focus-visible`, 2 px `--focus`, offset 2 px). Tap targets 44 px (hit areas on compact controls, real size on touch). `prefers-reduced-motion` removes all animation and transitions. Skip link targets `#main`.
