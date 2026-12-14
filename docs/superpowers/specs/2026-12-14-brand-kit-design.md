# Seismo brand kit: design

Date: 2026-12-14. Status: waiting for founder approval.

## Intent

Seismo has no visual identity: the only styling is the capture lab page. The scan and history screens (T7) are due 14 to 20 December, and they, the Home Screen icon and the neurologist's export all need one agreed look. The founder asked for a brand kit "similar to" another kit the founder had (Novadrop, used only as a reference for the structure): logos, palette and the rest, as ready-to-use files plus a brandbook.

## Decided by the founder

- A kit in the Novadrop structure: logo, symbol, app icon, colours, UI elements, brandbook.
- **Direction B, "Echo"**, chosen on 2026-12-14 from three drawn options.

Everything below that is not in this list is the builder's call and can be changed.

## Approaches considered

| | Idea | Trade-off |
|---|---|---|
| A · Trace | Ink on paper, red seismograph line; the M is an oscillation | Best in print; red reads as alarm; light first, so camera screens need the reverse |
| **B · Echo (chosen)** | A fingertip with fainter echoes either side; the I carries the echoes; night canvas, one mint colour | Native to dark camera screens and closest to the Novadrop structure; print needs a light version; the symbol is literal |
| C · Peak | Lens ring holding a spectrum peak; indigo and amber | Clean, but a ring with a dot is a common shape and least tied to the name |

## The brand

**Idea.** Seismo shows a small movement plainly. The symbol is one fingertip with two fainter outlines on each side, like a long exposure. Nothing in the identity suggests diagnosis, alarm or a game.

**Wordmark.** SEISMO in custom-drawn, rounded, single-weight capitals (artwork, not a typeface; cap height H, stroke about 0.19 H). The I is mint and carries two echo strokes per side that get thinner, shorter and fainter. The I is the only coloured element.

**Symbol.** The fingertip arch (open at the bottom) with two echo arcs per side. Below 32 px the outer echoes are dropped; at 16 px only the arch and one echo per side remain. Flat mint is the default; no gradient version (unlike Novadrop, Seismo stays flat and quiet).

**Colour.**

| Name | Hex | Use |
|---|---|---|
| Night | #0A0F12 | primary canvas |
| Surface | #10181C | cards |
| Line | #1D282D | separators, borders |
| Signal mint | #49E2B4 | the brand colour, primary action, right-hand series |
| Ice | #9CCBFF | left-hand series, secondary accent |
| White | #FFFFFF | text on dark |
| Mute | #8A979C | secondary text |
| Amber | #F2B84B | flagged: gaps, low frame rate, invalid step |
| Coral | #FF7A6B | errors in the app itself (camera refused, save failed) |
| Mist | #F2F6F5 | light canvas for print and the PDF |
| Deep mint | #0C8F6C | mint on light surfaces |
| Deep ice | #2C6FB7 | left-hand series on light surfaces |

Rules: right hand is always mint and left hand always ice, in every chart, in both themes. No colour ever means "good" or "bad" about a measurement; amber means "this recording has a problem", never "this tremor is worse". Final hex values may shift slightly so every text pair passes WCAG AA; the brandbook prints the measured ratios.

**Type.** Inter for everything, JetBrains Mono for numbers, units and labels. Both are open source (SIL OFL), include ă â î ș ț, and ship inside the kit so the app serves them from its own origin (no CDN, per CLAUDE.md).

**Voice.** Plain, short, measured. Says what was measured and what the patient should do next; never interprets. Examples in Romanian and English, plus a short list of words to avoid (diagnosis terms, "normal/abnormal", "score", praise for a "good" result).

**Tagline (proposal).** "Tremor, measured." / "Tremor, măsurat." Used under the logo in the lockup files only.

## What gets delivered

`brand/Seismo_Brand_Kit_v1.0/`, with file names following the Novadrop pattern (`seismo-logo_white-mint_2048px.png`):

1. `01_Logo`: SVG and PNG (512 to 4096 px) in white-mint, night-mint, white, night; on-background versions; tagline lockups in RO and EN.
2. `02_Symbol`: SVG and PNG in mint, white, night, deep mint; on-background versions; the small-size simplified cuts.
3. `03_App_Icon`: masters (night, mint, flat light); `web/` set for the PWA: favicon.svg, favicon.ico, 16/32/48, icon-192, icon-512, maskable 192/512, apple-touch-icon, and a manifest snippet. No native iOS or Android folders: Seismo is a PWA only.
4. `04_Colors`: palette sheet, one swatch per colour, `tokens.css` and `tokens.json`.
5. `05_UI_Elements`: buttons, status badges (recording, valid, flagged, saved), about 18 line icons in the wordmark's style (scan, history, right hand, left hand, camera, timer, export, backup, settings, language, info, check, flag, close, arrow, plus the four poses), and a chart style sample (trace and spectrum, both hands) in dark and light.
6. `06_Brandbook_Pages` and `Seismo_Brandbook.pdf`: about 12 A4-landscape pages: idea, wordmark, clear space and minimum size, colour versions, symbol, app icon, palette, contrast, type, icons, UI and charts, voice.
7. `07_Fonts`: the Inter and JetBrains Mono files with their licences.

Everything is generated by a script in `brand/build/` from one set of shapes and tokens, so a later change to a colour or a letter regenerates the whole kit.

## Goals, non-goals, anti-goals

- Goals: T7 can be styled from `tokens.css`, the web icon set and the fonts without further design questions; the brandbook is enough for someone else to use the logo correctly.
- Non-goals: wiring anything into `app/` (T7 does that); the 3D ghost hand (separate backlog item); a marketing site; the PDF report layout itself.
- Anti-goals: looking like a medical device or a diagnosis; alarm colours attached to measurements; anything playful or game-like; gradients, glows and decoration beyond the echo motif.

## Constraints

- No third-party scripts, fonts or CDNs at runtime; fonts are files in the kit.
- No personal or health data in the kit: sample numbers are invented and labelled as samples.
- The repo is public; the kit is fine to publish. Nothing is committed or pushed until the founder asks.

## Left to the builder

Exact letter shapes and spacing after optical tuning, the rasteriser, the page layouts of the brandbook, the icon drawings, and small hex adjustments for contrast.
