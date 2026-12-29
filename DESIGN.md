# Design Direction: Monev Maganghub Tracker

## Design Read
Personal compliance tracking utility for Maganghub interns, in a crisp warm-paper utilitarian style, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Dials
- **ENERGY 2 (Balanced):** Clear, grounded presence so today's logbook status and the next Monev countdown read in under one second without visual shouting.
- **RHYTHM 2 (Consistent with intentional breaks):** Dominant full-width status card at the top, followed by an asymmetric two-column split (wider countdown panel paired with compact reminder/mode panel), a full-width compliance calendar grid, and a compact notification log list.
- **MOTION 1 (Hover and state feedback only):** Subtle color/border transitions on hover, focus, and state toggles; no looping pulses, floating elements, or scroll choreography.

## Verified WCAG AA Palette (Light & Dark)
Every pairing below was verified via `contrast-check.py` (normal text >= 4.5:1, interactive borders >= 3:1).

### Light Mode (Warm Paper)
- Page background: `#F8F7F4`
- Primary card surface: `#FFFFFF`
- Inset surface: `#F1EFEA`
- Structural border: `#DDD8CE`
- Interactive control border: `#78736A` (4.71:1 on `#FFFFFF`)
- Primary text: `#171614` (16.88:1 on `#F8F7F4`)
- Secondary / muted text: `#57534E` (7.12:1 on `#F8F7F4`, 6.64:1 on `#F1EFEA`)
- Primary accent (action CTA & focus): `#1D4ED8` with `#FFFFFF` text (6.70:1)

Semantic status tokens:
- **Sudah Diisi (Green):** surface `#ECFDF3`, border `#15803D`, text `#14532D` (8.64:1), solid `#15803D` with `#FFFFFF` (5.02:1)
- **Mendekati Tenggat / Belum Diisi (Amber):** surface `#FFFBEB`, border `#B45309`, text `#78350F` (8.75:1), solid `#B45309` with `#FFFFFF` (5.02:1)
- **Terlewat / Hari-H (Red):** surface `#FEF2F2`, border `#B91C1C`, text `#7F1D1D` (9.16:1), solid `#B91C1C` with `#FFFFFF` (6.47:1)

### Dark Mode (Warm Charcoal)
- Page background: `#121110`
- Primary card surface: `#1C1B19`
- Inset surface: `#262421`
- Structural border: `#33302B`
- Interactive control border: `#8C877E` (4.82:1 on `#1C1B19`)
- Primary text: `#F5F4F0` (17.14:1 on `#121110`)
- Secondary / muted text: `#B5B0A6` (7.97:1 on `#1C1B19`, 7.17:1 on `#262421`)
- Primary accent button: `#1D4ED8` with `#FFFFFF` text (6.70:1)
- Primary accent link / focus ring: `#60A5FA` (6.77:1 on `#1C1B19`)

Semantic status tokens:
- **Sudah Diisi (Green):** surface `#0E2A1B`, border `#22C55E`, text `#86EFAC` (10.95:1)
- **Mendekati Tenggat / Belum Diisi (Amber):** surface `#2E2009`, border `#F59E0B`, text `#FDE68A` (12.71:1)
- **Terlewat / Hari-H (Red):** surface `#321214`, border `#F87171`, text `#FECACA` (11.78:1)

## Typography
- **UI & Headings:** `Plus Jakarta Sans` chosen for clear Indonesian readability and compact geometric forms suited to a daily compliance utility.
- **Numerals & Dates:** `IBM Plex Mono` applied strictly to countdown numbers, calendar day numbers, and WITA timestamps so digits align cleanly with `tabular-nums`.

## Decision Rationale (R-31)
- **Warm off-white & charcoal palette:** Reduces glare for daily afternoon check-ins while keeping green, amber, and red compliance blocks instantly distinguishable.
- **One cobalt accent (`#1D4ED8`):** Reserved for the primary external action ("Isi di Portal Monev"), active nav/focus cues, and save actions so compliance colors retain strict status meaning.
- **Zero logbook forms:** App stays strictly read-only for tracking and reminders; users write logbooks only in the official portal.
- **Radius hierarchy:** `rounded-lg` (8px) on cards, `rounded-md` (6px) on buttons/inputs, `rounded` (4px) on compact status badges so controls read distinctly from containers.
- **Single elevation shadow:** Applied only to the top Today Status card to mark it as the primary focal point; supporting cards stay flat with crisp borders.
- **Custom 2px geometric SVG icons:** Minimal stroke-aligned icons matching the utility character without generic sparkle/AI glyphs.
- **External link arrow on "Isi di Portal Monev" only:** Signals the button leaves the tracker and opens the official Monev portal in a new tab.
- **Identity motif:** Square two-color monogram mark (grid check symbol) paired with tabular WITA clock metadata (`Asia/Makassar`).
- **Accessible status encoding:** Every color status (filled, pending, missed) pairs color with an icon and explicit text/aria-label.
- **Mobile-first reflow:** Single stacked column on narrow phones with a fixed bottom navigation bar (`safe-area-inset-bottom`), asymmetric two-column split on tablet/desktop with a compact top header.
