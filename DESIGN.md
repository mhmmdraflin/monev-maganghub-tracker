# Design Direction: Monev Maganghub Tracker (Clean Liquid Glass)

## Design Read
Clean liquid-glass personal compliance and stipend tracker for Maganghub interns, serene mist porcelain (light) and smoked obsidian glass (dark), dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Recorded Antislop Overrides (R-37)
- **R-10 (Glassmorphism dose cap):** User explicitly requested full **liquid glass** across the floating navbar and surface cards while keeping verified WCAG AA text contrast. Status: owner-approved override.

## Dials
- **ENERGY 2 (Balanced):** Airy luminous surfaces with crisp ink hierarchy so today's logbook status, countdown, and salary projection read cleanly without clutter.
- **RHYTHM 2 (Consistent with intentional breaks):** Dominant full-width focal card at the top, asymmetric two-column splits for secondary metrics and calculators, full-width compliance calendar, and compact reference lists.
- **MOTION 1 (Hover and state feedback only):** Subtle specular border and surface transitions on hover, focus, and tab switches; no looping pulses or distracting floating animations.

## Verified WCAG AA Palette (Composited Glass Worst-Case)
Every pairing below was verified via `contrast-check.py` (normal text >= 4.5:1, interactive borders >= 3:1).

### Light Mode (Mist Porcelain Glass)
- Ambient canvas: `#F2F5F9` with subtle glacier-sky and pearl-mist radial washes
- Glass card surface: `rgba(255, 255, 255, 0.72)` with `backdrop-filter: blur(20px) saturate(160%)` and top specular highlight
- Primary ink: `#0F172A` (15.98:1 on composited glass `#EDF3FA`)
- Secondary / muted ink: `#475569` (6.78:1 on glass, 6.48:1 on inset)
- Primary accent button: `#1D4ED8` with `#FFFFFF` text (6.70:1)
- Accent link & focus ring: `#1D4ED8` (6.00:1 on glass)
- Semantic status tints:
  - Green (Sudah Diisi): `#14532D` on `#E6FAEE` (8.36:1)
  - Amber (Mendekati Tenggat / Belum Diisi): `#78350F` on `#FEF6DC` (8.39:1)
  - Red (Terlewat / Hari-H): `#7F1D1D` on `#FDEAEA` (8.65:1)
  - Holiday (Libur): `#334155` on `#E8EEF5` (8.87:1)
  - WFH (Jumat): `#1E3A8A` on `#E6F0FF` (9.01:1)

### Dark Mode (Smoked Obsidian Glass)
- Ambient canvas: `#0B0F17` with restrained deep-marine and slate-teal ambient washes
- Glass card surface: `rgba(22, 28, 40, 0.72)` with `backdrop-filter: blur(22px) saturate(150%)` and subtle white top specular rim
- Primary ink: `#F8FAFC` (15.43:1 on composited glass `#182131`)
- Secondary / muted ink: `#CBD5E1` (10.87:1 on glass, 9.69:1 on inset)
- Primary accent button: `#1D4ED8` with `#FFFFFF` text (6.70:1)
- Accent link & focus ring: `#60A5FA` (6.35:1 on glass)
- Semantic status tints:
  - Green: `#86EFAC` on `#0E2B20` (10.80:1)
  - Amber: `#FDE68A` on `#30230D` (12.29:1)
  - Red: `#FECACA` on `#35161B` (11.32:1)
  - Holiday: `#CBD5E1` on `#1F293B` (9.83:1)
  - WFH: `#BFDBFE` on `#162A52` (9.94:1)

## Typography
- **UI & Headings:** `Plus Jakarta Sans` for crisp Indonesian legibility and calm modern geometry.
- **Numerals, Dates & Rupiah:** `IBM Plex Mono` (`tabular-nums`) for countdowns, calendar dates, timestamps, and payroll numbers.

## Radius Hierarchy (R-11)
- Floating navbar & cards: `rounded-2xl` (16px)
- Buttons & inputs: `rounded-xl` (12px)
- Compact status badges: `rounded-md` (6px)
