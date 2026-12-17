# Changelog

**English** · [Español](CHANGELOG.es.md)

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.6.1] - 2026-12-17

### Changed
- Documentation cleanup for the official public release: removed outdated "once public" wording, updated installation and release steps, added `npm run validate`, version/changelog bump steps and the optional OpenChamber directory listing request (`feedback@openchamber.dev`).
- Clarified in both READMEs that only bank skills and project-scoped external skills are managed; global skills outside the bank are not shown in **Project** and keep their own OpenCode rules.
- Updated publishing guides (EN/ES) to reflect that the repository is already public and use `v0.6.1` as the current release example.
- No runtime or API changes from `0.6.0`.

## [0.6.0] - 2026-12-16

### Added
- **Bilingual UI**: Spanish and English interface with an `Auto` / `Español` / `English` selector in the top bar; preference stored per user, static and dynamic translations, plural rules and locale-aware date/number formatting.
- **Bilingual repository**: English and Spanish READMEs, changelogs, architecture, bank format, brand, publishing guide and ADRs.
- **Publishing guide** with pre-release checks, manifest validation, GitHub release steps, install/permissions checklist and post-release smoke test.
- License review: MIT project license, install link in READMEs and `THIRD_PARTY_NOTICES.md` covering bundled `@openchamber/sdk`, `jsonc-parser` and `yaml`.
- CLI `--lang es|en` option for `scripts/backfill-usage.mjs` help and output.
- Top bar polish: consistent control height and style, SVG icons for help/path/reload, language selector with globe and chevron, loading spinner and improved disabled primary button contrast.
- HTTP service integration tests (auth, path validation, inspect/import, finalize move, rollback), JSONC parsing tests, corrupt catalog test, rename failure test, wildcard rule tests and i18n parity/plural tests (29 tests total).

### Changed
- Safer skill replacement: copy is verified in staging before touching the current skill; the previous version is moved into `.backups` and restored if the final rename fails.
- A corrupt `catalog.json` is no longer overwritten: import fails, the bank copy is rolled back and the original catalog is preserved.
- Import dialog blocks Cancel, inputs, Review and `Escape` close while an inspection or import is running.
- Local service hardening: `bankPath` must match allowed roots and exist; project directories must be absolute and exist; destination always resolves to `<bank>/skills/<id>`; `/finalize-skill-move` requires matching ID and SHA-256 copy/source checksums; `/rollback-skill-import` only restores backups inside `.backups`; `/backfill` only accepts the default database/output paths.
- Local service parses `.opencode/opencode.json(c)` with real `jsonc-parser` (comments, trailing commas and quoted values included) and is bundled into `service/bundle.mjs`.
- Wildcard rules (`allow`/`deny` with `*`) are reflected in the initial active state of known skills.
- "Deactivate unused" now covers every active skill without usage (including managed external skills) and its confirmation matches that scope.
- CI validates both committed bundles (`panel/main.js` and `service/bundle.mjs`).

## [0.5.0] - 2026-12-16

- Original **Layers / Stack** logo (`icon.svg`) and panel SVG brand mark; brand and trademark note in `docs/*/brand.md`.
- Atomic import: copy and catalog are confirmed before deleting the source; rollback with backup if `catalog.json` fails; source removal verified by checksum.
- Local service also scans local paths declared in the `skills` array of `.opencode/opencode.json(c)`.
- Relative path validation when no project is open; usage refresh paused while the import dialog is open.
- Usage retention/ranges: 180 and 365 day ranges available in the UI for imported history.
- `engines.openchamber` updated to `>=2.10.0`; catalog stores `licenseFiles`; collapsible project summary with stable copy.

## [0.4.0] - 2026-12-16

- **Save to bank / Import from path**: copy or move external skills into the personal bank.
- Local service endpoints `/inspect-skill` and `/import-skill` with ID/frontmatter validation, SHA-256 verification, license detection, binary/resource copy and `move` blocked for junctions/symlinks.
- ID conflicts: confirmation + automatic backup in `.backups/<id>-<timestamp>/`.
- Provenance and license recorded in `catalog.json` (`origin: imported`, `importedFrom`, `importedAt`, `importMode`, `checksum`).
- Complete bank format documentation in `docs/*/bank-format.md`, including legal/license backup notes.
- Import tests (copy, move, conflict, replacement with backup, invalid ID, flat skill and catalog).

## [0.3.0] - 2026-12-16

- Clean layered architecture: `domain/`, `application/`, `infrastructure/`, `ui/` and `main.js` as composition root.
- Compact and expanded UI with Skills / Packages / Project / Usage tabs, detail switch and improved accessibility/focus.
- Native per-ID `allow`/`deny` permission rules with migration from `deny *`.
- Detects existing project skills (including legacy junctions/symlinks via the local service) and syncs their default active state.
- Local usage analytics: ranking, estimated tokens, heatmap, trend, day/hour filters, actionable charts, report copy and automatic refresh.
- OpenCode plugin to record automatic loads (`execute.before` on `skill`) with `callId` deduplication.
- Integrated history backfill in the extension (`service/main.js`) and alternative CLI (`npm run backfill`).
- Confirmations with impact/cost, Undo toasts, package states and visual/UX polish.

## [0.2.0] - 2026-12-16

- B+ 3-column redesign, KPIs, filters, search and `SKILL.md` preview.
- Separation of the extension repository from the private skills bank.

## [0.1.0] - 2026-12-16

- Initial release of the lightweight extension over OpenCode V2 (`skills` + per-project permissions) with compact panel and full page.
