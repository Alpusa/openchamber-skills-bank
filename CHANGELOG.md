# Changelog

**English** · [Español](CHANGELOG.es.md)

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.9.1] - 2026-12-23

### Fixed
- Confirmation dialogs no longer rely on `<form method="dialog">` submission, which is blocked inside OpenChamber's `sandbox="allow-scripts"` extension frame (without `allow-forms`). Cancel/Confirm buttons now use click handlers and `dialog.close()`, and Escape cancels through the `cancel` event, fixing the frozen confirmation when removing packages and all other confirmations.

## [0.9.0] - 2026-12-22

### Changed
- Redesigned package cards for better readability and interaction: applied/complete packages are listed first, cards show package description, active/total count, colored progress bar and applied state.
- Added expandable **View skills (N)** list per package with active/inactive indicator dots and full skill IDs.
- Reorganized package actions into a two-column grid: **Replace** and **Add** for available packages, and a full-width **Remove package** button only when the package is applied or complete.
- Unavailable actions are hidden instead of rendered disabled: applied/complete packages show only **Remove package**, pending packages show **Replace/Add**, and cards without an open project or valid skills show no action buttons.
- Slightly wider packages sidebar in expanded layout and responsive button wrapping.

## [0.8.1] - 2026-12-22

### Fixed
- Packages that were already fully active before applied-package tracking existed now also show **Remove package**. Without a stored baseline, removal deactivates only the package skills and preserves skills that are currently active outside that package.

## [0.8.0] - 2026-12-22

### Added
- Per-project applied package tracking: applying a package records the linked skills and the bank skills that were active before applying it.
- **Remove package** action on each applied package card: unlinks only the skills added by that package, preserves skills that were already active before applying it, keeps skills still linked to another applied package, and supports Undo.
- Domain helpers `src/domain/packages.js` with package apply/remove planning and persisted package state in extension storage (EN/ES UI strings and confirmation summary included).
- Package removal tests (baseline preservation, replace restore, overlapping packages, malformed storage records); suite now 38 tests.

## [0.7.1] - 2026-12-18

### Changed
- Aligned the OpenChamber manifest with the extension authoring skill: `engines.openchamber` is now `>=2.10.2` and `@openchamber/sdk` is pinned to `2.10.2` (`package.json` and `package-lock.json`).
- Updated EN/ES docs and publishing guide for the pinned SDK/engine requirements.
- No runtime behavior changes from `0.7.0`.

## [0.7.0] - 2026-12-18

### Fixed
- Native OpenCode policy format: the extension now writes canonical `policies` entries with `action: "skill.use"` (OpenCode `>=2.2.3`) instead of legacy `permissions` with `action: "skill"`, so OpenCode and OpenChamber apply the allow/deny rules and the active skill count reflects the real state. Legacy `permissions` and `experimental.policies` skill rules are migrated on save, preserving unmanaged rules and comments.
- Importing a skill from an explicit `<skill>/SKILL.md` path now treats it as the full skill folder (copying/removing `references`, `LICENSE`, etc.) instead of a flat skill that only copied `SKILL.md`.
- The local service is fail-closed: it rejects every request when `OPENCHAMBER_SERVICE_TOKEN` is empty.
- Plugin usage log now enforces the documented 90-day retention in addition to the size/line limits.
- Reimporting a skill preserves existing custom fields and `credits` entries in `catalog.json`.
- A missing bank `skills/` folder now shows the empty state instead of a load error, with clearer onboarding guidance.
- Spanish documentation uses Spanish UI labels (`Configuración → Extensiones → Añadir`).

### Added
- CI runs the official `bunx openchamber-guest-check .` in addition to local validation.
- Tests expanded to 34: policy migration/canonical format, folder `SKILL.md` copy/move, fail-closed service, missing bank folder and catalog field preservation.
- Docs updated for OpenCode `>=2.2.3` / tested `2.6.4`, canonical `skill.use` policies, required `skills/` folder and exact directory listing email fields.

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
