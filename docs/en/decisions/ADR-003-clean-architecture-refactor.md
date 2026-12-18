# ADR-003: Refactor to a clean layered architecture

- **Date:** 2026-12-16
- **Status:** Accepted
- **Related:** ADR-001 (lightweight extension), ADR-002 (UI, project, usage)

**English** · [Español](../../es/decisions/ADR-003-clean-architecture-refactor.md)

## Context

After several functional iterations, `src/main.js` concentrated ~2,350 lines and ~60 functions mixing:

- business rules and selectors;
- file, storage and OpenChamber service access;
- UI state and DOM rendering;
- focus, toasts, dialogs and event management.

This made testing harder, increased regression risk and made visual/functional changes expensive.

## Decision

Apply a layered separation with dependencies pointing inward:

1. `src/domain/`: pure logic (JSONC configuration/per-ID rules, skill frontmatter/selectors, usage aggregation).
2. `src/application/`: use cases with an injected `host` port (bank, discovery, project configuration/consent, usage events, import).
3. `src/infrastructure/`: OpenChamber adapter (`connectHost`, `applyHostReady`).
4. `src/ui/`: rendering by functional domain (`render-overview`, `render-packages`, `render-skills`, `render-project`, `render-usage`, `import-dialog`, `shell`, `feedback`, `elements`, `format`, `i18n`, `render-all`).
5. `src/main.js`: composition root, state, actions (`app.actions`), event subscription and bootstrap.

UI modules receive an `app` object with `{ host, state, els, actions }` and never import `main.js`.

## Consequences

- `main.js` drops from ~96 KB to ~36 KB and remains an orchestrator.
- Skill selectors and usage aggregation are pure reusable, testable functions.
- OpenChamber access is isolated in infrastructure/application; the domain depends on neither SDK nor DOM.
- Existing tests were preserved (imports updated) and the esbuild IIFE bundle kept the same behavior.
- Plugin (`plugin/index.js`), service (`service/main.js`/`service/bundle.mjs`) and backfill CLI (`scripts/*`) keep independent contracts.
- Maintenance rule: new logic goes to domain; host operations to application; rendering to UI; `main.js` only connects.
- Current v0.7.0 state: 34 tests, bilingual UI/docs, canonical `skill.use` policies and bundled service.
