# OpenChamber Skills Bank Architecture

**English** · [Español](../es/architecture.md)

## Overview

The extension uses a **clean layered architecture** with dependencies pointing inward. The vanilla DOM UI, application services and OpenChamber infrastructure depend on the domain; the domain knows nothing about OpenChamber, the DOM or the filesystem.

```text
main.js  (composition root + controllers)
  ├─ infrastructure/openchamber-host.js
  ├─ application/*
  └─ ui/* ──────────────┐
        │               │
        ▼               ▼
     domain/*  ◄─────────┘
```

## Layers and dependency rules

### 1. Domain (`src/domain/`)
Pure, deterministic logic with no I/O or host APIs:

- `config.js`: bank path normalization, logical JSONC parsing, native OpenCode `policies` (`action: "skill.use"`, per-ID `allow`/`deny`), migration of legacy `permissions`/`experimental.policies` skill rules, wildcard matching (`*`/`?`) and configuration object building/editing.
- `skills.js`: tokens, YAML frontmatter, skill model creation and derived selectors (filters, categories, package coverage, active entries, budget, usage per skill).
- `packages.js`: applied package records and pure apply/remove plans (preserves pre-existing skills and shared links between applied packages).
- `usage.js`: event parsing/deduplication/retention and temporal aggregation (ranking, heatmap, trend, filters by project, day and hour).

Rule: no file in `domain/` imports `application/`, `ui/`, `infrastructure/` or `@openchamber/sdk`.

### 2. Application (`src/application/`)
Use cases that orchestrate the domain and host ports:

- `bank-service.js`: load the bank (`skills/`, `catalog.json`, `packages.json`) and read a skill's content.
- `discovery-service.js`: scan project skill sources and classify them into bank matches, external skills and unreadable sources.
- `project-service.js`: read/write the project's native configuration, persist per-ID `skill.use` policies and store per-project consent.
- `usage-service.js`: read/write/clear local events and request backfill from the extension service.
- `import-service.js`: inspect/import external skills into the bank through the local service and record provenance/license in `catalog.json`. Bank schema is documented in [`bank-format.md`](./bank-format.md).

Services receive the `host` object as a port (dependency injection); they never create the OpenChamber client.

### 3. Infrastructure (`src/infrastructure/`)
- `openchamber-host.js`: the only panel module that imports `@openchamber/sdk` and `@openchamber/sdk/ui` (`connectHost`, `applyHostReady`, host errors).

### 4. Presentation (`src/ui/`)
Rendering and feedback decoupled from actions:

- `elements.js`: single map of DOM nodes.
- `format.js`: token, usage-date, byte and error formatting (locale follows the active UI language).
- `i18n.js`: `es`/`en` dictionaries with key parity, plural rules, interpolation, `auto`/`es`/`en` resolution and static attribute translation (`data-i18n*`).
- `feedback.js`: toasts, confirmations (`<dialog>`), error banner, help/bank path panels and static focus keys.
- `shell.js`: compact/expanded layout visibility, tabs and detail dialog mode.
- `render-overview.js`: KPIs, token budget summary, state filters and controls.
- `render-packages.js`: package cards and states.
- `render-skills.js`: semantic skill list and detail pane with `SKILL.md` preview.
- `render-project.js`: project skill discovery, consent and import entrypoint.
- `render-usage.js`: analytics, actionable charts and time filters.
- `import-dialog.js`: import form, preview and busy-state control synchronization.
- `render-all.js`: render coordination, focus/scroll capture and restoration.

UI modules never import `main.js`; they receive `app` (`host`, `state`, `els`, `actions`) and call use cases through `app.actions`.

### 5. Composition root (`src/main.js`)
- Creates `host`, `els` and the single state store.
- Registers actions (`app.actions`) combining application services, domain and rendering.
- Subscribes to DOM events and `host.onReady`.
- Detects the current project, manages layout, language and initial loading.

## Main flows

### Enable/disable skills
`ui` → `app.actions.toggleSkill` → `persistActive` → `application/project-service.persistProjectConfig` → `domain/config.buildNextConfig` (writes canonical `policies` with `action: "skill.use"`, migrating legacy rules) → `host.writeFile`.

### Project skill discovery
`loadAll` → `application/discovery-service.discoverProjectSkills` → `domain/skills` (frontmatter/tokens) → state `discovered` → `ui/render-project`.

### Usage analytics
- Writes: extension (`usage-service.appendExtensionEvent`), plugin (`plugin/index.js` writes JSONL) and backfill (`service/main.js` → `scripts/backfill-core.mjs`).
- Reads: `usage-service.readUsageEvents` → `domain/usage.aggregateUsage` → `ui/render-usage`.

### Manual invocation
`ui/render-skills` → `app.actions.invokeSkill` → `bank-service.loadSkillContent` → `domain/skills.splitFrontmatter` → `host.compose` + manual event record.

### Import to bank
`ui/render-project` / `import-dialog` → `inspectSkillViaService` → `importSkillViaService` → `registerImportedSkill` (`catalog.json`) → optional `finalizeSkillMoveViaService` → rollback via `rollbackImportedSkillViaService` if catalog registration fails.

### Language change
`#langSelect` → `state.language` → `setLanguage` + `applyStaticTranslations` + `renderAll` (re-renders dynamic UI, import preview and project label).

## Bundled local service

`service/main.js` (source) is bundled with esbuild into `service/bundle.mjs` (`npm run build:service`), which is the manifest `entry`. The bundle includes `jsonc-parser` and local modules so the OpenChamber runtime does not need `node_modules`. The HTTP handler is exported as `createServiceServer({ token, allowedBankRoots })`; when run as entrypoint it listens on `127.0.0.1` with the environment token and is fail-closed (rejects all requests when no token is configured).

Service validations: `bankPath` must resolve to an allowed, existing bank root; project directories must be absolute and exist; `sourcePath` is validated while resolving the skill (`SKILL.md` resolves to its full skill folder, while other `.md` files are flat skills); destination always resolves to `<bank>/skills/<id>` (validated ID); `/finalize-skill-move` requires `id` and a 64-hex checksum matching both the bank copy and the source; `/rollback-skill-import` validates the backup inside `.backups` before modifying the bank; `/backfill` only accepts the default database/output paths. HTTP tests inject temporary allowed roots.

## Tests

- `test/config.test.mjs`: path normalization, canonical `skill.use` policies, legacy migration, JSONC preservation and wildcards.
- `test/config-wildcards.test.mjs`: `skillEffect` with canonical, experimental and legacy formats (`*` and `?` patterns).
- `test/packages.test.mjs`: package apply/remove plans, baseline restoration, shared links and malformed record normalization.
- `test/bank.test.mjs`: frontmatter, tokens, bank loading with a mock host and missing `skills/` graceful state.
- `test/discover.test.mjs`: external skill detection/classification and unreadable sources.
- `test/usage.test.mjs`: parsing/deduplication, aggregation, project/day/hour filters and event persistence.
- `test/import-service.test.mjs`: inspection, copy, two-phase move, folder `SKILL.md` paths, rollback, JSONC, catalog preservation/corruption and rename failure.
- `test/service-http.test.mjs`: auth, fail-closed token check, path validation, inspect/import, finalize and rollback over HTTP.
- `test/i18n.test.mjs`: es/en key parity, interpolation, plural rules and language resolution.

Suites use host port doubles or a temporary HTTP server; OpenChamber does not need to be running. Current suite: 38 tests.

## Before / after refactor

| Metric | Before | After |
|---|---|---|
| `src/main.js` | 96 KB / 2,354 lines mixing I/O, domain, state and 60+ render functions | ~36 KB composition root and controllers |
| Layers | Flat `src/*.js` mixing UI/host/logic | `domain/`, `application/`, `ui/`, `infrastructure/` |
| SDK dependency | `main.js`, `usage.js`, etc. | Only `infrastructure/openchamber-host.js` (panel) and plugin/service entrypoints |
| Selectors and rules | Inside `main.js` | Pure reusable, testable modules |

## Maintenance criteria

1. New business logic → `src/domain/` with unit tests.
2. New `host` operation → `src/application/` (no DOM).
3. New component/screen → `src/ui/render-*.js`; never import `main.js`.
4. `main.js` only orchestrates: state, actions, events and bootstrap.
5. Do not add runtime dependencies beyond the declared ones (`@openchamber/sdk`, `jsonc-parser`, `yaml`).
6. Keep IIFE bundling with `npm run build`; commit `panel/main.js` and `service/bundle.mjs`.
7. Every user-visible string must be added to both `es` and `en` dictionaries in `src/ui/i18n.js`; `test/i18n.test.mjs` enforces key parity.
