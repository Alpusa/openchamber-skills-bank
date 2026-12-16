# Skills Bank Brand

**English** · [Español](../es/brand.md)

## Concept

**Layers / Stack**: three staggered rounded bars forming an “S” that read as skill layers; a mint-green dot represents the active state.

- **Icon source of truth:** [`icon.svg`](../../icon.svg) (repository root; used by the OpenChamber manifest). It is a **transparent glyph with no background or gradients** so it stays legible when OpenChamber paints it as a rail/card icon or as a monochrome mask (`currentColor`) at 16–24 px.
- **In the panel:** the inline SVG in [`panel/index.html`](../../panel/index.html) may show the version with a gradient tile and white bars as the header mark (no external fonts or images); the manifest glyph uses the same three-bar + dot geometry without a background to keep the mark clear in small thumbnails.
- **Authorship:** original geometric design created for this project on `2026-12-16`.
- **Asset license:** distributed with the repository under the project's MIT license.

## Palette

| Use | Color |
|---|---|
| Panel brand background (gradient) | `#3155F5` → `#6D5DFB` |
| Panel brand bars | `#FFFFFF` (100%, 88%, 74% opacity) |
| `icon.svg` glyph bars (no background) | `#4F6DFF`, `#6C7CFF`, `#8B7CFF` |
| Status dot | `#34D399` |

## Usage

- Extension icon in **Settings → Extensions** and in the rail (20–64 px).
- Header mark for the compact and expanded panel.
- Suggested wordmark: **Skills Bank** in the system/OpenChamber font next to the icon; it is not part of the icon SVG.
- Do not distort, rotate or recolor outside the palette; do not add text inside the icon for small sizes.

## Legal note

- The design is original and does not incorporate third-party icons, fonts, images or OpenChamber/OpenCode logos.
- **This is not a trademark search or legal advice.** Before commercial use or claiming exclusivity, perform a similarity search and a formal trademark search in the target market (for example SIC in Colombia, USPTO, EUIPO or WIPO).
- The name “Skills Bank” is descriptive/generic; if you intend to register it as a trademark, consult an intellectual property professional.
- Until that validation is complete, do not make exclusivity or trademark registration claims.
