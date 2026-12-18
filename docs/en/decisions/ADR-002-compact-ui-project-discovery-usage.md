# ADR-002: Compact UI, automatic project context, external skills and usage analytics

- **Date:** 2026-12-16
- **Status:** Accepted
- **Related:** ADR-001 (lightweight extension over native OpenCode V2 configuration)

**English** · [Español](../../es/decisions/ADR-002-compact-ui-project-discovery-usage.md)

## Context

The first extension UI hid packages and filters in the compact panel, did not distinguish pre-existing project skills, and `deny *` configuration could hide skills outside the bank. We also wanted to measure per-skill usage over time (which skills are used most and when) without relying on conversation content.

## Decisions

### 1. Automatic project detection
- The extension derives the project from `ctx.surface` and `ctx.directory` (`host.onReady`/`onDirectory`).
- Project changes reload configuration, discovered skills and consent.
- With no project open, a clear empty state is shown and project controls are disabled.

### 2. Two layouts adapted to context
- `ctx.surface === "panel"` or narrow width → **compact**: one-line summary, `Skills / Packages / Project / Usage` tabs, visible controls and full-screen details.
- Wide page → **expanded B+**: 3 columns (packages, list, detail) + `Project` and `Usage` views.

### 3. Explicit per-ID policies
- Instead of `deny *` + allows, explicit `policies` entries with `action: "skill.use"` are written per managed skill (bank + authorized external skills): `allow` active, `deny` inactive.
- The previous extension wildcard rule is removed; unrelated policies/permissions and unmanaged skill rules are preserved; legacy `permissions` / `experimental.policies` skill rules are migrated automatically on save.

### 4. Cross-checking existing skills with consent
- `src/application/discovery-service.js` scans `.claude/skills`, `.agents/skills`, `.opencode/skills` and local paths in the `skills` array (with local service support for junctions/symlinks).
- Classifies into: bank + project, project-only (external), and unreadable sources.
- External skills are untouched until the user clicks **Allow management**; consent is stored per project in `host.storage`.
- Managing only adds/removes permission rules; external files are never copied or modified.

### 5. Local usage analytics
- **Without plugin**: the extension records manual invocations (Invoke button) and activation changes.
- **With optional OpenCode plugin** (`plugin/index.js`, manifest `opencodePlugin`): `ctx.tool.hook("execute.before")` detects `tool === "skill"` and input `{ id }`, and appends a JSONL line to `~/.opencode-skills-bank/usage/events-plugin.jsonl`.
- The extension reads extension, plugin and backfill JSONL files, deduplicates by `callId`, aggregates by project/skill/day/hour and applies 90-day retention to new events.
- Only metadata is recorded (timestamp, project, session, skill ID, trigger); never prompts or content. History can be cleared.
- Metrics: ranking, estimated tokens (`bodyTokens × invocations`), 7×24 heatmap, trend, active unused skills and inactive skills with manual use.
- **Integrated history import**: `service/main.js` exposes `POST /backfill` and reads the local OpenCode database (`opencode.db`, V1 and V2 sessions) with `node:sqlite` to generate `events-backfill.jsonl`; the Usage button invokes it via `host.serviceRequest` without an external CLI.

## Validation results (OpenCode 2.4.6)

- Per-ID permissions: with `allow alpha`, `deny beta` and a local skill `local-gamma`, the model saw `alpha` and `local-gamma`, not `beta`; `--standalone` confirmed unrelated skills are not hidden.
- Plugin: `execute.before` receives `tool: "skill"`, `input: { id }`, `sessionID`, `id` (callId), and `ctx.location.project.canonical`; the JSONL event was written correctly.
- Initial validation: 12/12 tests passing; esbuild build OK; manifest/patterns validated with `@openchamber/sdk`. Current v0.7.0 state: 34/34 tests, canonical `skill.use` policies, bundled local service and bilingual UI/docs.

## Consequences

- The extension requires additional permissions when updating: `~/.opencode-skills-bank/**` pattern and **Add a plugin to OpenCode**.
- The plugin runs inside OpenCode and only writes the usage file; failures never break OpenCode.
- Per-skill tokens are estimates (body × invocations), not exact provider attribution.
- Local service security/compatibility note: the service is loopback-only, fail-closed with the host token, and validates allowed bank roots/paths (v0.7.0).
- Future improvement: real-time capture while the panel is closed or cross-machine sync if needed.
