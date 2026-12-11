# Kindred Grove — design guide

This file explains how the visual system is used. It deliberately contains no colour, size or timing values; it points to the files that hold them. If this guide and a source file ever disagree, the source file is right and this guide is stale.

## Where the values live

| Layer | Owner | What it holds |
|---|---|---|
| Critical first-paint block | Inline `<style>` near the top of `layout/theme.liquid` | A small subset of colours, the two font families and the base font size, so the first paint is styled before the stylesheets arrive. This is the one deliberate duplicate of token values: when one of those tokens changes in `assets/theme.css` or `assets/grove.css`, change it here in the same commit |
| Base tokens | `:root` in `assets/theme.css` | Raw palettes, semantic colours, font stacks, type scale, line height, letter spacing, spacing, radius, shadow, layering, motion and breakpoints |
| Grove layer | `:root` in `assets/grove.css` | The editorial storefront's own palette, fonts, header heights, spacing and motion, and overrides of some semantic tokens (including the primary colour, background and both font families) |
| Merchant settings | Brand, typography and layout groups in `config/settings_schema.json`, written as inline custom properties by `layout/theme.liquid` | Merchant-chosen colours, base font size (`--fs-base`), page width and section spacing (each only when set). The font pickers load the chosen font files; they do not change the font-family tokens |
| Component styles | `assets/base.css`, `assets/utilities.css`, `assets/components.css`, `assets/grove-pages.css`, `assets/demo-safety.css` | Consume tokens; define component variants and states. `demo-safety.css` styles the inactive legacy restricted mode |

Actual load order in `layout/theme.liquid`: critical inline block → inline font-file block (it only declares the font files the pickers chose, no tokens) → `theme.css` → `base.css` → `utilities.css` → `components.css` → `grove.css` → `grove-pages.css` → `demo-safety.css`, then the merchant's inline settings. For the same token, the later definition wins, so Grove values override base values, and a merchant colour setting overrides both when it is set. Check the rendered value in the browser before assuming which layer wins.

## Colour

- **Semantic tokens first.** Components use `--color-primary`, `--color-primary-hover`, `--color-primary-active`, `--color-secondary`, `--color-accent`, `--color-background`, `--color-surface`, `--color-surface-muted`, `--color-text`, `--color-text-muted`, `--color-text-inverse`, `--color-text-on-primary`, `--color-border` and `--color-border-strong`. Status meaning uses `--color-success`, `--color-warning`, `--color-error` and `--color-info`.
- **Raw palettes are for defining semantics, not for components.** The olive, saffron, terracotta and stone ramps in `assets/theme.css` (for example `--color-olive-500`) feed the semantic tokens. Do not reference a ramp step directly in a new component.
- **Grove surfaces.** The editorial sections use `--grove-cream`, `--grove-paper` and `--grove-white` for backgrounds, `--grove-ink` and `--grove-muted` for text, `--grove-line` for rules, `--grove-olive`, `--grove-sage` and `--grove-gold` for accents, and `--grove-rust` with `--grove-rust-hover` for the main call to action.
- **Contrast.** Text and interactive colour pairs must meet WCAG 2.2 AA. Changing a colour token means re-running the accessibility checks in `tests/a11y/`, because a merchant setting can override a token.
- **No colour-only meaning.** Status and selection always carry text or an icon as well.

## Typography

- Components use `--font-heading` and `--font-body`. `assets/theme.css` points them at the `--font-serif` and `--font-sans` stacks, and `assets/grove.css` repoints them at `--grove-serif` and `--grove-sans`, which is what the storefront renders today. `--font-mono` is for code-like text. The merchant font pickers only load font files; to change the rendered family, change the token, not the picker alone.
- Sizes use the scale `--fs-xs` to `--fs-7xl`; body copy starts at `--fs-base`. Line height uses `--lh-tight`, `--lh-snug`, `--lh-normal`, `--lh-relaxed` and `--lh-loose`; letter spacing uses `--ls-tighter` to `--ls-widest`.
- Pick a step from the scale; do not write a one-off size. Headings keep a logical order for assistive technology regardless of visual size.
- Right-to-left: the `[dir="rtl"]` block in `assets/theme.css` is meant to swap `--font-heading` and `--font-body` to the Arabic families. **Known defect (2026-12-11):** that selector and the `:root` block in `assets/grove.css` have the same specificity and both apply to the `<html>` element, and `grove.css` loads later, so Arabic pages currently render the Grove fonts instead. It is logged in `DEFECT-LOG.md`; the fix belongs in the token layer (an RTL override placed after the Grove tokens) and needs a browser check of the Arabic locale. Use logical properties (inline/block start and end) so layouts mirror without a second stylesheet.

## Spacing, shape, depth and layering

- Spacing uses the `--space-0` to `--space-40` scale; Grove sections use `--grove-space` for their rhythm and `--grove-wide` for the widest layout. Page width and section spacing are merchant settings exposed as `--page-width` and `--section-spacing`.
- Corners use `--radius-none`, `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`, `--radius-2xl`, `--radius-pill` and `--radius-circle`.
- Elevation uses `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--shadow-xl` and `--shadow-inner`.
- Stacking uses the named layers `--z-base`, `--z-dropdown`, `--z-sticky`, `--z-drawer`, `--z-modal`, `--z-toast` and `--z-tooltip`. Never write a raw stacking number.
- Breakpoints are named `--bp-sm`, `--bp-md`, `--bp-lg` and `--bp-xl`. Layouts are built mobile first and must reflow without horizontal scrolling at the narrow widths covered by the browser tests.
- The header reserves its space through `--grove-header-height` and `--grove-header-visible-height`; sticky and anchored content must use them instead of a fixed offset.

## Motion

- Durations use `--duration-fast`, `--duration-base`, `--duration-slow` and `--duration-slower`; easing uses `--ease-out`, `--ease-in-out` and `--ease-gentle`. Grove transitions use `--grove-fast`, `--grove-medium`, `--grove-reveal` and `--grove-ease`.
- Motion supports meaning (state change, reveal, direction); it is never required to read content.
- `prefers-reduced-motion` is honoured in both `assets/theme.css` and `assets/grove.css`: the scroll film falls back to a static poster and transitions are removed. Any new animation must have that fallback.

## Components and states

Reuse these before adding anything new. Their variants live in `assets/components.css`.

| Component | Variants | Required states |
|---|---|---|
| Button (`.button`) | `--primary`, `--secondary`, `--accent`, `--ghost`; sizes `--sm`, `--lg`; `--block` | Default, hover, active, focus-visible, disabled, loading (`--loading`) |
| Input (`.input`) | `--sm` | Default, focus-visible, disabled, error (`--error`) |
| Form field (`.form-field`) | Label, required label, help text, error text | Error text is linked to its control and announced; required is stated in text |
| Card (`.card`) | `--elevated`; image, body, title, meta, price parts | Default, hover, focus-visible on the link |
| Badge (`.badge`) | `--primary`, `--accent`, `--success`, `--warning` | Static; meaning also carried by its text |
| Grove header, journey film, product cards | Defined in `assets/grove.css` | Header hides on downward scroll and returns on upward scroll, focus or open menu; film has pause and poster fallback |
| Cart drawer, quick view, search, quiz | Web Components in `assets/` | Loading, empty, error and success states; focus is trapped while open and returned on close |

Every interactive element has a visible `:focus-visible` style (global rules in `assets/base.css`, `assets/theme.css` and `assets/grove.css`). Every data-driven view needs loading, empty and error states with localized text from `locales/`.

## Rules for new UI

1. Reuse an existing component and token. Add a token only when no existing one expresses the need, and add it to the token source, never inline.
2. Merchant-facing choices become theme, section or block settings; do not hard-code brand copy or colours in markup.
3. Do not introduce a new visual style, font or colour direction without a recorded decision and owner agreement.
4. Keep keyboard access, focus order, reduced motion, right-to-left layout and no-JavaScript fallbacks working, and prove it with the browser and accessibility tests.

## History

The first generated design system (April 2026) is kept in [docs/design-system/DESIGN-SYSTEM.md](docs/design-system/DESIGN-SYSTEM.md) as a historical record. It lists values and does not describe the Grove layer; use this guide and the token source for current work.
