# Design

How EvoEat looks and moves. Tokens live in `src/theme/index.ts` (colors, spacing, type, motion) and `src/theme/motion.ts` (easing + reduced-motion). Components in `src/components/` are the only vocabulary screens should need.

## Register

Product. The tool disappears into the task. Familiar iOS patterns win over invention.

## Color

Strategy: **Restrained**. Warm-tinted neutrals, one accent (user-selectable, emerald by default), functional colors only where they carry meaning.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` | `#F8F7F2` | `#0F0F0D` | Screen background |
| `surface` | `#FFFFFF` | `#1C1C1A` | Cards, grouped lists, tab bar |
| `surfaceAlt` | `#F1F0EA` | `#252522` | Inputs, tracks, inactive segments |
| `border` | `#E6E5DD` | `#2E2E2B` | Hairlines only |
| `text` / `textMuted` / `textFaint` | three steps | three steps | Hierarchy by emphasis, not size |
| `accent` | user choice | same | Progress, active tab, primary button, selection |
| `onAccent` | `#FFFFFF` | same | Text on accent fills |
| `amber` | `#F59E0B` | same | Over goal, warnings |
| `red` / `redSoft` | | | Destructive actions, inline errors |
| `water` | `#0EA5E9` | same | Hydration only |
| `macroColors` | protein red, carbs amber, fat teal | | Macro bars, dots, rings |

Rules:
- Never `+ '22'` string alpha. Use `alpha(color, 0.12)`.
- Accent tints at 10–14% for selected backgrounds and icon discs.
- Over-goal is amber, never red. Red is reserved for destructive actions and errors.
- No gold, no gradients, no glow shadows.

## Typography

Two families, one job each:
- **Space Grotesk** for words: `ui`, `uiMedium`, `uiSemibold`, `uiBold`.
- **JetBrains Mono** for numbers that get compared: calories, grams, times, percentages. `mono`, `monoSemibold`, `monoBold`.

The hero calorie number on Today is the one exception: Space Grotesk Bold at 56, letter-spacing -2.4, because it is a headline, not a table cell.

Scale: 11 / 13 / 15 / 17 / 22 / 28 / 40. Tab-screen titles are 28 bold with -0.8 tracking. Stack headers use `uiSemibold` 17.

## Layout and surfaces

- Screen gutter is `spacing.lg` (16). Vertical rhythm comes from `SectionTitle` (top margin 16, bottom 8), not from uniform `gap`.
- Naked content on the background is the default. The Today hero and macro row have no card.
- `Card` is for a group of related rows (today's log, water, chart). `ListGroup` + `ListRow` for anything settings-shaped.
- Dividers inside groups are hairlines, inset to the text edge (`marginLeft` = leading width + gap).
- Grids of identical cards are not allowed. Features and achievements are divided lists.

## Components

| Component | Use |
| --- | --- |
| `Button` | Primary, secondary, ghost, danger. `size="sm"` for inline. Loading keeps width. |
| `Tap` | Every other tappable surface. Scale + dim on press, optional haptic. |
| `Switch` | Animated toggle. Selection haptic. |
| `Segmented` | Unit pickers, ranges. Sliding raised thumb. |
| `ListGroup` / `ListRow` | Settings-style rows: icon, title, subtitle, value, trailing, chevron, tone. |
| `EmptyState` | Every empty list. Icon disc, title, one-line hint, optional action. |
| `Ring` / `BigRing` | Progress. Second lap in amber when over. Center label or icon. |
| `MacroBars` | Three stacked macro bars. |
| `BarChart` | Daily totals with goal line. Bars grow in. |
| `Logo` | The mark, vector. Tile (icon look) or bare mark. |
| `ToastHost` + `showToast` | Confirmation after any write. Undo when the write is reversible. |

Every interactive component has pressed, disabled, and (where relevant) loading and selected states.

## Motion

Motion confirms. It never decorates.

| Token | ms | Used for |
| --- | --- | --- |
| `fast` | 140 | Press-in, chip selection |
| `base` | 220 | Switches, segment thumb, layout shifts |
| `slow` | 380 | Progress bars in onboarding |
| `reveal` | 760 | Rings and bars reaching a new value |

Springs: `press` (no overshoot), `snappy` (toggles, tab pill), `gentle` (toast entering).

Rules:
- Ease-out only (`ease.outStrong`, an expo curve). No bounce, no elastic.
- `useMotion()` everywhere. Durations collapse to 0 and entering/exiting animations are skipped when Reduce Motion is on.
- No orchestrated page-load sequences. The onboarding landing is the one place with a short stagger (three rows, 70 ms apart).
- Lists animate rows in only after first paint (`seeded` ref pattern in `HomeScreen`).
- Haptics: `selection` for toggles and pickers, `light` for commits, `success` for a logged entry, `medium` for the shutter.

## Copy

- Sentence case. No exclamation marks. No em dashes.
- Say what happens: "Logged", "Download and retry", "Continue without an account".
- Empty states teach the next step, they never just say "nothing here".
- Never market inside the product ("free, no premium tier" is gone).

## Icons

Phosphor (MIT), through `src/components/Icon.tsx` only. Names are semantic (`flame`, `trend-up`, `fork-knife`), never the vendor's, and each glyph is deep-imported so the bundle carries only what the app uses.

Three weights, used on purpose:

| Weight | Where |
| --- | --- |
| `regular` | List rows, inline affordances, inactive tabs. The default. |
| `fill` | The active tab, favorites, water, "done" marks, the brand chip. |
| `duotone` | Feature tiles, empty-state discs, coach tips, unlocked badges. Shape in `color`, fill at 20% of the same hue. |

`bold` only for tiny glyphs that need to stay legible (a 14px plus or check). Never `thin` or `light`. No emoji in UI.
