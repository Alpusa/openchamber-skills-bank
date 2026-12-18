# ADR-001: Lightweight OpenChamber extension for the personal skills bank

- **Date:** 2026-12-16
- **Status:** Accepted
- **Context:** `opencode-skills` (personal bank + `skillctl` + `skill-server` + materialization via copies/junctions)

**English** · [Español](../../es/decisions/ADR-001-extension-openchamber-banco-skills.md)

## Context

The previous bank kept curated skills, project-type packages, a license/credits catalog and token estimates. However, its custom runtime (`scripts/skill-server.mjs`, `web/index.html`, `skill-server.ts` plugin, materialization via copies + parent junction and OpenCode cache cleanup) duplicated features that OpenCode V2 and OpenChamber already provide natively:

- OpenCode V2 discovers skills in `.opencode/skills`, `~/.config/opencode/skills`, `.claude/skills`, `.agents/skills` and in the configuration `skills` array (including HTTP catalogs).
- OpenCode V2 reloads configuration/skills live without restarting.
- OpenCode V2 filters skills with `skill` permissions (`allow`/`ask`/`deny`) per project/agent.
- OpenChamber manages skills in Settings → Skills, offers a `$` picker in chat and a Skills Catalog from Git repositories.

The user's goal is a personal per-user bank with per-project activation/deactivation to save tokens, where active skills can load automatically and inactive skills cost zero tokens and are only loaded on demand.

## Decision

Adopt a **lightweight architecture**: an OpenChamber extension as the UI and native configuration generator, without its own HTTP server for skills, token, port, materialized copies or junctions.

1. **Single user-configurable bank.** The bank path is stored in extension `host.storage` (default `~/Documents/opencode-skills`). The bank remains the source of truth (`skills/`, `packages.json`, `catalog.json`).
2. **Native per-project configuration.** The extension writes OpenCode V2 configuration in the current project:
   - `skills: ["<bankPath>/skills"]`
   - `policies`: explicit `{ "action": "skill.use", "resource": "<id>", "effect": "allow" | "deny" }` entries per managed skill ID (OpenCode `>=2.2.3`). The extension migrates legacy `permissions` / `experimental.policies` skill rules on save.
   Unrelated file keys are preserved and only managed `skill.use` policies and the bank entry in `skills` are touched.
3. **Active vs. inactive.**
   - Active: OpenCode advertises them to the model (only `name + description` per session) and the model can load them automatically.
   - Inactive: `deny` hides them from the model and consumes zero session tokens.
4. **On-demand invocation.** Since OpenCode V2 has no `deny` that still allows explicit project loading, the extension provides an **Invoke** action that reads the bank `SKILL.md` and places its instructions in the chat composer via `host.compose(...)`. The user decides whether to send.
5. **Bank maintenance by CLI.** Bank validation, token estimation and upstream updates remain repository scripts; the extension does not run arbitrary processes or Git.

## Spike results (2026-12-16)

Validated in a temporary project with OpenCode `v2.4.6` and a test bank with two skills (`alpha`, `beta`):

- With `skills: ["<bank>/skills"]` and `deny *` + `allow alpha`, the model only received `alpha`; `beta` stayed hidden.
- Explicit `@beta` was rejected ("no skill named beta available"), confirming `deny` also blocks explicit invocation.
- After editing configuration to allow `beta`, a new run showed `alpha` and `beta` without restarting (live reload).
- Active skill `alpha` loaded automatically when requested and returned its body token (`ALPHA_BODY_LOADED`).
- Latest available `@openchamber/sdk`: `2.10.2`.

## Consequences

### Positive
- Removes the autostart HTTP server, duplicated dashboard, materialized copies and junctions.
- No duplicated files per project: the bank is the single source.
- The extension can be published so each user configures their own bank and per-project activations.
- Token savings are verifiable: inactive skills do not appear in the list advertised to the model.

### Limitations and trade-offs
- Extension `filesystem` patterns are static in the manifest; supported banks are `~/Documents/opencode-skills/**` and `~/opencode-skills/**`. Other paths require manifest changes or a local service extension.
- The extension needs `files`, `filesystem` and (for discovery/usage/import features) local service/plugin permissions.
- Invoke only places text in the composer; it does not auto-send, avoiding accidental cost.
- Editing `.opencode/opencode.json(c)` must be idempotent and preserve unrelated keys/comments.

## Migration plan

1. Install the extension from Settings → Extensions in OpenChamber and approve permissions.
2. Test in a temporary project: configure bank, enable/disable skills, verify skill list and tokens.
3. Migrate a small real project and compare skill list/usage.
4. Retire the legacy `scripts/skill-server.mjs`, `web/index.html`, `~/.config/opencode/plugins/skill-server.ts`, materialization/junctions and obsolete `/skill-*` commands when no longer needed; reduce `skillctl` to bank maintenance.

## Implementation status (v0.7.0)

The extension lives in its own repository (`openchamber-skills-bank`), separate from the private skills bank (`opencode-skills`).

- `package.json` with OpenChamber manifest (`skills-bank`, panel + page, `files` capability, bank filesystem patterns, bundled local service and OpenCode plugin).
- Layered code under `src/` (`domain`, `application`, `infrastructure`, `ui`, composition root `main.js`), bundled `panel/main.js`, bundled `service/bundle.mjs` and `plugin/index.js`.
- Bilingual UI (Spanish/English), compact and expanded layouts, project discovery with consent, import copy/move with SHA-256 verification and backups, usage analytics/backfill, tests (34/34) and bilingual documentation.
- Validated against OpenChamber `2.10.2` / OpenCode `2.6.4`; published from the Git repository without a build step. Policies use canonical `skill.use` entries so OpenCode and OpenChamber apply and display the active state correctly.
