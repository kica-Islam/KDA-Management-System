# DESIGN.md — KDA Management System

Design system for the Darul-Arqam Islamic School & Culture Center admin app. Read this before creating or changing any UI. Use only the tokens below; do not invent new colors, sizes or shadows.

## 1. Visual theme

- **Calm, trustworthy, school-like.** A deep steel-blue navy primary, matching the parent association's site (kicaislam.org), with gold used sparingly.
- **Data-dense admin app.** Many tables, forms and numbers. Clarity over decoration: high density, low motion, generous alignment, quiet borders.
- **Light theme only** in version 1.
- No gradients on text, no glassmorphism, no emoji icons, no stock illustrations, no decorative animations.

## 2. Colors

All text/background pairs below meet WCAG AA (4.5:1 or better); focus rings meet 3:1. See §11 for the measured ratios.

### Brand

| Token | Hex | Use |
|---|---|---|
| `primary-900` | `#0F2536` | Sidebar background, footer and photo overlays on public pages |
| `primary-700` | `#173A53` | Primary button hover, active sidebar item text on light |
| `primary-600` | `#1E4664` | **Primary** (kicaislam.org's main color) — buttons, links, active tab underline, focus ring |
| `primary-100` | `#E5EDF3` | Selected row, active sidebar item on light surfaces, subtle highlights |
| `primary-50` | `#F5F8FB` | Hover background for rows and menu items |
| `accent-700` | `#7A5A00` | Text on accent background |
| `accent-500` | `#B8860B` | Gold accent — birthday chip, scholarship badge, small highlights only |
| `accent-100` | `#FBF1D9` | Accent background |
| `gold-400` | `#FFB606` | kicaislam.org gold. **Only** as a decorative line (active sidebar bar, line under the `/enroll` hero, rule on the login photo) or as text on navy. **Never text on white** (1.9:1) |

### Neutrals

| Token | Hex | Use |
|---|---|---|
| `gray-900` | `#111827` | Main text, headings |
| `gray-700` | `#374151` | Table text, labels |
| `gray-600` | `#4B5563` | Secondary text |
| `gray-500` | `#6B7280` | Muted text, placeholders, helper text (minimum for any text) |
| `gray-400` | `#9CA3AF` | Disabled icons only — never text |
| `gray-300` | `#D1D5DB` | Input borders |
| `gray-200` | `#E5E7EB` | Card and table borders, dividers |
| `gray-100` | `#F3F4F6` | Table header background, neutral badges |
| `gray-50` | `#F7F8FA` | App background (behind cards); token `app-bg` |
| `white` | `#FFFFFF` | Cards, inputs, dialogs |

Sidebar text: `#FFFFFF` (active) and `#C6D6E3` (inactive, token `sidebar-text`) on `primary-900`. The active item has a 3 px `gold-400` bar. Focus rings on every dark surface (`data-surface="dark"`: sidebar, drawer, `/enroll` hero and footer, login photo) are white: a `primary-600` ring on `primary-900` would be only 1.6:1.

### Semantic (status)

| Role | Text | Background | Use |
|---|---|---|---|
| Success | `#166534` | `#DCFCE7` | Paid, Enrolled, Present, saved |
| Warning | `#92400E` | `#FEF3C7` | Partly paid, Pending review, Late |
| Danger | `#991B1B` | `#FEE2E2` | Unpaid, Cancelled, Absent, errors |
| Info | `#075985` | `#E0F2FE` | Pending, Excused, information notes (sky, so it is not mistaken for the navy brand) |
| Violet | `#5B21B6` | `#EDE9FE` | Contacted |
| Neutral | `#374151` | `#F3F4F6` | Left, Stopped, Waived, Archived |
| Accent | `#7A5A00` | `#FBF1D9` | Scholarship (₩0), Free transport |

Solid danger button: white text on `#B91C1C`.

**Status colors never carry meaning alone.** Every status badge has a label, and attendance/billing badges also have an icon.

### Status mapping

| Area | Status → role |
|---|---|
| Student | Pending → Info · Pending review → Warning · Contacted → Violet · Enrolled → Success · Left → Neutral · Cancelled → Danger · Archived → Neutral (outlined) |
| Billing month | Paid → Success · Partly paid → Warning · Unpaid → Danger · Waived → Neutral · Scholarship → Accent · Stopped → Neutral |
| Attendance | Present → Success · Absent → Danger · Late → Warning · Excused → Info |
| Payment method | Cash / Bank deposit / Bank transfer → Neutral badge with its own icon (no color coding) |

### Chart colors

Validated with the dataviz palette validator (CVD-safe in this order). **Use in this exact order; never reorder or add hues.** More than 8 series → group into "Other".

| Slot | Hex |
|---|---|
| 1 | `#257DE0` |
| 2 | `#F47230` |
| 3 | `#00B894` |
| 4 | `#F2A600` |
| 5 | `#EE7FAC` |
| 6 | `#008A17` |
| 7 | `#6A4CE2` |
| 8 | `#EC4647` |

- Single-series charts (e.g. collected per month) use `primary-600` (`#1E4664`).
- Slots 2, 3, 4 and 5 are below 3:1 on white: always show direct labels or the "View as table" option.
- Text in charts uses gray tokens, never the series color.
- Recessive grid: `gray-200`, 1px. Axis labels `gray-500`, 12px.

## 3. Typography

| Role | Font |
|---|---|
| UI (Latin) | **Inter** (`next/font/google`) |
| Korean text (addresses, names) | **Noto Sans KR** as fallback |
| Arabic text (school name) | **Noto Naskh Arabic** as fallback |
| Numbers in tables and KPIs | Inter with `font-variant-numeric: tabular-nums` |
| Big headings on `/login` and `/enroll` only | **Cormorant Garamond** 600/700 (`font-display`), as on kicaislam.org |
| Buttons on `/login` and `/enroll` only | **Be Vietnam Pro** 500/600 (`font-ui`), as on kicaislam.org |

Font stack: `Inter, "Noto Sans KR", "Noto Naskh Arabic", system-ui, sans-serif`

The two public-page fonts load only on those pages: put `publicFonts` (`components/brand/public-fonts.ts`) on the page root. It defines the font variables and switches every `<button>` inside to `font-ui`. Both stacks fall back to Noto Sans KR for Korean and Noto Naskh Arabic for Arabic. Never use them on admin screens: tables and forms stay on Inter.

### Type scale

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `hero` | 40 / 46 | 700 | Public pages only, with `font-display`: `/enroll` title, school name on the login photo |
| `display` | 30 / 36 | 600 | KPI numbers; "Darul-Arqam" above the login form (`font-display`) |
| `h1` | 24 / 32 | 600 | Page title |
| `h2` | 20 / 28 | 600 | Section / card group title |
| `h3` | 16 / 24 | 600 | Card title, dialog title |
| `body` | 14 / 20 | 400 | Default text, tables |
| `body-strong` | 14 / 20 | 500 | Table emphasis, labels |
| `small` | 13 / 18 | 400 | Helper text, meta |
| `caption` | 12 / 16 | 500 | Badges, axis labels, table headers (uppercase off) |

- Form inputs use **16px** on mobile (prevents iOS zoom), 14px from `md` up.
- Money: `₩100,000` — won sign, thousands separator, no decimals. Right-aligned in tables.
- Dates: `4 Dec 2026` in tables, `2026-12` for bill months.

## 4. Spacing

4px base. Tokens: `1`=4 · `2`=8 · `3`=12 · `4`=16 · `5`=20 · `6`=24 · `8`=32 · `10`=40 · `12`=48.

- Page padding: 24 desktop, 16 mobile.
- Card padding: 20 desktop, 16 mobile.
- Gap between cards: 16.
- Table cell padding: 10 vertical × 12 horizontal (dense).
- Form field gap: 16 vertical; label to input 6.

## 5. Radius

| Token | Value | Use |
|---|---|---|
| `radius-sm` | 6px | Buttons, inputs, selects, badges (rectangular) |
| `radius-md` | 10px | Cards, tables, dropdown menus |
| `radius-lg` | 14px | Dialogs, drawers |
| `radius-full` | 9999px | Pills, avatars, status dots |

## 6. Elevation

| Token | Value | Use |
|---|---|---|
| `shadow-sm` | `0 1px 2px rgba(17,24,39,0.06)` | Cards (with `gray-200` border) |
| `shadow-md` | `0 4px 12px rgba(17,24,39,0.08)` | Dropdowns, popovers, sticky headers |
| `shadow-lg` | `0 12px 32px rgba(17,24,39,0.16)` | Dialogs, mobile drawer |

Cards are mostly flat: border first, shadow only `shadow-sm`.

## 7. Layout

| Item | Value |
|---|---|
| Sidebar | 248px wide; collapsible to 72px (icons only) on desktop; slide-out drawer below 1024px |
| Top bar | 60px high, white, bottom border `gray-200` |
| Content | max width 1440px, centered |
| Breakpoints | `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280 |

- Page header: title (`h1`) + subtitle (`small`, `gray-500`) on the left; page actions on the right. Sub-tabs directly under the header.
- KPI cards: 4 per row on `xl`, 2 on `md`, 1 on mobile.
- Tables below `md`: horizontal scroll with the first column (name) sticky, or a card list when the table has more than 6 columns.
- Student profile: header card (name, ID, status, age, birthday chip, actions) above the profile tabs.

## 8. Components

**Buttons** — height 36 (40 on mobile), padding 0 14, `radius-sm`, 14/500.
- Primary: `primary-600` bg, white text; hover `primary-700`.
- Secondary: white bg, `gray-300` border, `gray-700` text; hover `gray-50`.
- Ghost: no border, `gray-700` text; hover `gray-100`.
- Danger: `#B91C1C` bg, white text. Used only inside confirmation dialogs.
- Every async button shows a spinner and is disabled while pending.

**Inputs** — height 36 (40 on mobile), `gray-300` border, `radius-sm`, white bg. Focus: 2px `primary-600` ring with 2px offset. Error: `#991B1B` border + error text below, `small`. Labels above inputs, `body-strong`; required fields marked with `*`.

**Sidebar** — `primary-900` bg. Items 40px high, 20px Lucide icon + label. Active: `primary-600` 3px left bar, white text, `rgba(255,255,255,0.08)` bg. Section badges (e.g. new applications count) use accent colors.

**Sub-tabs** — text tabs under the page header; active = `primary-600` text + 2px underline; inactive `gray-600`.

**Cards** — white, `gray-200` border, `radius-md`, `shadow-sm`. Header row: `h3` title left, actions or badge right.

**KPI card** — icon on a 36px `primary-100` square (`radius-sm`), number in `display`, label `small gray-600`, optional trend line in `small`.

**Tables** — header `gray-100` bg, `caption` text `gray-600`; rows 44px, `gray-200` dividers; hover `primary-50`; numeric columns right-aligned with tabular numbers. Pager under the table: "Showing 1–10 of 40" + 10/20/30 selector + page numbers.

**Badges** — `caption`, 22px high, padding 0 8, `radius-full`, colors from the semantic table, with a 12px icon for billing and attendance.

**Dialogs** — max width 480 (forms 640), `radius-lg`, `shadow-lg`, overlay `rgba(17,24,39,0.45)`. Destructive dialogs: title states the action, body states the consequence, danger button on the right, typed confirmation for delete.

**Toasts** — bottom-right (bottom-center on mobile), auto-hide after 4s, success/error colors from the semantic table.

**Empty states** — one Lucide icon (40px, `gray-400`), one line of `gray-600` text, one primary action.

**Attendance marking** — one row per student with four segmented buttons (Present / Absent / Late / Excused), each at least 44×44px on mobile.

## 9. Icons

Lucide outline icons only, 2px stroke. Sizes: 16 (in text and badges), 20 (sidebar, buttons), 24 (empty states 40). Decorative icons have `aria-hidden="true"`.

## 10. Motion

Minimal. 150ms ease-out for hover and focus; 200ms for dialogs and drawers. No page-load animations. Respect `prefers-reduced-motion`.

## 11. Accessibility

- Text contrast at least 4.5:1 (all tokens above comply); UI borders at least 3:1 where they are the only boundary of a control.
- Measured (WCAG 2.1). Text: white on `primary-600` 9.9:1 · white on `primary-700` 11.9:1 · white on `primary-900` 15.7:1 · `primary-600` on white 9.9:1, on `app-bg` 9.3:1, on `primary-50` 9.3:1 · `primary-700` on white 11.9:1, on `primary-100` 10.0:1 · `primary-900` on `primary-100` 13.3:1 · `sidebar-text` on `primary-900` 10.6:1, on a hovered item 9.2:1 · white on the active item 12.5:1 · `gold-400` on `primary-900` 8.9:1, on `primary-600` 5.7:1 (on white only 1.9:1: never) · `gray-500` on white 4.83:1, on `app-bg` 4.55:1, on `primary-50` 4.54:1 · `gray-600` on `primary-50` 7.1:1 · `gray-700` on `primary-50` 9.7:1, on `primary-100` 8.7:1 · info `#075985` on `#E0F2FE` 6.6:1.
- Text on photos (login panel, `/enroll` hero): the photo is grayscale under a `primary-900` overlay of at least 75%, so even a pure-white pixel gives white text 6.9:1 and `sidebar-text` 4.66:1 (6.6:1 where the overlay is 85%).
- Focus rings and UI: `primary-600` ring on white 9.9:1, on `app-bg` 9.3:1, on `primary-50` 9.3:1 · white ring on dark surfaces 15.7:1 (6.9:1 on the photo hero) · `gold-400` active-item bar on `primary-900` 8.9:1.
- Hit targets at least 24×24px desktop, 44×44px touch.
- Never disable zoom.
- Visible focus ring on every interactive element.
- Every chart has a "View as table" option.
- Form errors are announced (`aria-live`) and linked to their field.

## 12. Tailwind tokens (v4 `@theme`)

```css
@theme {
  --color-primary-900: #0F2536;
  --color-primary-700: #173A53;
  --color-primary-600: #1E4664;
  --color-primary-100: #E5EDF3;
  --color-primary-50:  #F5F8FB;
  --color-accent-700:  #7A5A00;
  --color-accent-500:  #B8860B;
  --color-accent-100:  #FBF1D9;
  --color-app-bg:      #F7F8FA;
  --color-sidebar-text: #C6D6E3;
  --color-gold-400:    #FFB606;
  --color-info-text:   #075985;
  --color-info-bg:     #E0F2FE;

  --font-sans: "Inter", "Noto Sans KR", "Noto Naskh Arabic", system-ui, sans-serif;
  --font-display: "Cormorant Garamond", "Noto Sans KR", "Noto Naskh Arabic", Georgia, serif;  /* public pages */
  --font-ui: "Be Vietnam Pro", "Noto Sans KR", "Inter", system-ui, sans-serif;               /* public pages */
  --text-hero: 2.5rem;  /* 40/46, 700, public pages */

  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;

  --shadow-sm: 0 1px 2px rgba(17,24,39,0.06);
  --shadow-md: 0 4px 12px rgba(17,24,39,0.08);
  --shadow-lg: 0 12px 32px rgba(17,24,39,0.16);
}
```

The live tokens are in `app/globals.css`; components use token classes (`bg-primary-600`, `text-info-text`), never raw hex. The only hex values outside the theme are in emails (inline styles), the Open Graph images and the web manifest, and they use the same values.

## 13. Do / Don't

| Do | Don't |
|---|---|
| Use `primary-600` for the one main action per screen | Put two primary buttons side by side |
| Show money as `₩100,000`, right-aligned | Show decimals or mix currency formats |
| Pair every status color with a label (and icon for billing/attendance) | Use color alone to show a status |
| Keep cards flat with a border | Stack heavy shadows |
| Use the chart palette in its fixed order | Generate new chart colors or use rainbow scales |
| Keep the gold accent rare; `gold-400` only as a thin line or as text on navy | Use gold for buttons or large areas, or `gold-400` text on white |

## 14. Logo usage

The master file is `public/logo.jpeg` (1254 px, circular badge on navy). Every other logo file is made from it; the `Logo` component (`components/brand/logo.tsx`) picks the right one.

| Version | File | Use |
|---|---|---|
| Full badge, round, transparent corners | `public/brand/logo-512.png` | 40 px and larger: login (88), 404 and error pages (88), receipts (64), /enroll header (48), report print header (48), routine print header |
| Emblem only (dome, arch and book on a navy disc, no lettering) | `public/brand/emblem-128.png` | Below 40 px, where the badge's text cannot be read: sidebar (36, also collapsed and in the mobile drawer) |
| Favicon | `app/favicon.ico` (16, 32, 48) and `app/icon.png` (32) | Browser tab: emblem |
| Home-screen icons | `app/apple-icon.png` (180), `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Full badge on its navy square; the maskable one keeps the badge inside the 80% safe zone |
| Email | `public/brand/logo-email.png` (192, shown at 72) | Top of every email, loaded from `https://kda.kicaislam.org` |
| Open Graph | `app/enroll/opengraph-image.png`, `app/login/opengraph-image.png` (1200×630) | Link previews on WhatsApp and Facebook |
| KICA logo, white | `public/kica/kica-logo-white.webp` + `.png` fallback (from kicaislam.org) | "A project of" mark, on navy only: login photo panel (150 px wide), `/enroll` hero (140 px). Alt "Korea Islamic Culture Association (KICA)" |
| Mosque photo | `public/kica/mosque-interior.webp` + `.jpg` fallback (from kicaislam.org; no people) | Login photo panel and `/enroll` hero only. Always grayscale under a `primary-900` overlay of at least 75%; decorative (empty alt). Never use photos in which children can be identified |

- **Shape:** always round. Never show the square JPEG with its navy corners.
- **Clear space:** at least 25% of the logo's size on every side (8 px around the 36 px emblem, 12 px around the 48 px badge). No text or icons inside that space.
- **Minimum size:** 16 px for the emblem, 40 px for the full badge.
- **Backgrounds:** white, `app-bg` or `primary-900`. On `primary-900` add a 1 px `white/20` ring so the navy disc keeps an edge. On a photo only under the navy overlay described above (the `/enroll` hero). Never on the gold accent.
- **Images from kicaislam.org** render through `BrandPicture` (`components/brand/picture.tsx`): next/image with the WebP source and the PNG/JPG fallback.
- **Alt text:** "Darul-Arqam Islamic School & Culture Center logo". Use an empty alt only when the logo sits inside a link or heading that already names the school (sidebar).
- **Never** stretch, recolor, rotate, add shadows or outline the lettering.
- To change the logo: replace `public/logo.jpeg` (or add a transparent PNG/SVG) and make the files again at the same sizes.
