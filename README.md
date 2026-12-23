# OpenChamber Skills Bank

**English** · [Español](README.es.md)

OpenChamber extension to manage a personal skills bank per project using native OpenCode V2 configuration: `skills` paths plus `policies` (`skill.use` allow/deny per skill ID), with no dedicated skills server or materialized copies/junctions. A loopback-only local service handles import, history backfill and junction discovery.

- Repository: <https://github.com/Alpusa/openchamber-skills-bank>
- Install in OpenChamber: [Install Skills Bank](openchamber://extensions/install?url=https%3A%2F%2Fgithub.com%2FAlpusa%2Fopenchamber-skills-bank) · or paste the repository URL in **Settings → Extensions → Add**
- Version: `0.9.1` · MIT License
- Tested with OpenChamber `2.10.2` and OpenCode `2.6.4` (requires OpenCode `>=2.2.3` for `skill.use` policies)

## Features

- Detects the **current project** from OpenChamber context and shows project-aware configuration.
- **Compact mode** (rail panel / mobile): token summary, tabs `Skills`, `Packages`, `Project` and `Usage`, and full-screen skill details.
- **Expanded mode** (full page): 3-column layout with packages, skill list and detail, plus `Project` and `Usage` views.
- Reads a local bank with `skills/*/SKILL.md`, `packages.json` and `catalog.json`.
- KPIs: active skills, estimated tokens per session, estimated savings versus the whole bank, and packages.
- Enables/disables skills and applies or adds packages by writing native per-ID policies in `.opencode/opencode.json(c)`:
  - adds the bank path to `skills`;
  - writes `{ "action": "skill.use", "resource": "<id>", "effect": "allow" | "deny" }` policies for each managed skill;
  - migrates legacy skill rules from `permissions` or `experimental.policies` and preserves unrelated keys, comments and non-skill policies.
- **Applied package tracking**: applying a package records the skills it links per project; **Remove package** unlinks only the skills added by that package, keeping skills that were already active before applying it (and skills still linked to another applied package). Package cards show an expandable skill list with active/inactive state, list applied packages first and hide actions that are not available.
- **Invoke on demand**: reads `SKILL.md` and puts its instructions into the chat composer without sending them.
- **Multilingual UI**: Spanish and English (`Auto` / `Español` / `English` selector in the top bar; `Auto` follows the browser language). The preference is stored per user.

### Active vs. inactive

| State | What OpenCode does | Cost |
|---|---|---|
| Active | Advertises the skill to the model; it can be loaded automatically | `name + description` per session |
| Inactive | `skill.use` policy with effect `deny` hides it from the model | 0 session tokens |
| Invoke | Manual load from the skill details | Only when used |

## Project skill discovery and bank import

The extension scans `.opencode/skills`, `.claude/skills`, `.agents/skills` and local paths configured in the `skills` array of `.opencode/opencode.json(c)`:

- The scan uses the **local service** to follow legacy junctions/symlinks (for example a `.opencode/skills` junction pointing to a previous materialized directory) that the host file API blocks.
- **Bank and project match**: marked as covered by the bank version and synchronized as active by default when OpenCode would expose them without an explicit rule.
- **Project-only (external) skills**: shown as `Not managed`. They are untouched until the user clicks **Allow management**; consent is stored per project.
- **Managed external skills**: included in token counts, can be enabled/disabled, and can be unmanaged with **Stop managing** (removes permission rules, never touches skill files).
- **Save to bank / Import from path**: copies or moves an external skill (folder or `SKILL.md`) into the personal bank, preserves resources and license files, records provenance in `catalog.json`, and creates a backup before replacing an existing skill. See [Bank format](docs/en/bank-format.md).

## Usage analytics (`Usage`)

- Tracks invocations per skill, ranking, estimated tokens (`body tokens × invocations`), daily trend, day/hour heatmap, active-but-unused skills and inactive skills with manual use.
- **Actionable charts**: click a ranking row to open skill details; click a heatmap cell to filter by day and hour; click a trend day to filter by date; **Copy report** copies a text summary; suggestions can activate/deactivate skills directly.
- **Manual invocations** (Invoke button) are always recorded.
- **Automatic model loads** are recorded by the bundled plugin (`plugin/index.js`, permission “Add a plugin to OpenCode”): it hooks the `skill` tool and appends to `~/.opencode-skills-bank/usage/events-plugin.jsonl`.
- Privacy: local metadata only (timestamp, project, session, skill ID, trigger). Never prompts or conversation content. New events are retained for 90 days; imported historical backfill is preserved and can be queried with ranges up to 365 days. **Clear history** removes local usage records.

### Importing previous history

In the **Usage** tab, **Import history** reads the local OpenCode database (V1 and V2 sessions) through the extension's bundled local service and creates events for skills in the current bank. It requires the **Run a local service** permission.

The same importer is available from the CLI:

```bash
npm run backfill                   # import only current bank skills
npm run backfill -- --dry-run      # show summary without writing
npm run backfill -- --all-skills   # include any historical skill
npm run backfill -- --lang en      # English CLI output/help
```

- Output: `~/.opencode-skills-bank/usage/events-backfill.jsonl` (read and cleared together with the rest of the usage history).
- Each historical call to the `skill` tool yields timestamp, project, session, `callId`, `skillId` and trigger `auto`; prompts and content are never copied.
- Deduplicated by `callId` against plugin events, so it can be run again without duplicating records.

## Installation

Requirements: OpenChamber `>=2.10.2` and OpenCode `>=2.2.3` (tested on `2.6.4`).

1. Have a local bank folder with a `skills/` directory (for example `~/Documents/opencode-skills/skills`). `packages.json` and `catalog.json` are optional and can be added later.
2. In OpenChamber open **Settings → Extensions → Add**.
3. Paste the repository URL or the absolute path of a local checkout:
   - `https://github.com/Alpusa/openchamber-skills-bank`
   - `C:\Users\<user>\Documents\openchamber-skills-bank`
4. Approve the requested permissions:
   - read/write files in the open project (`files`);
   - read the bank at `~/Documents/opencode-skills/**` or `~/opencode-skills/**` and the usage store at `~/.opencode-skills-bank/**`;
   - add the OpenCode plugin for automatic token usage tracking;
   - run a local service (for **Import history** and project discovery across junctions/symlinks).
5. Open the **Skills Bank** panel from the rail or the full page.

### Permissions and privacy

- Usage history is **local** under `~/.opencode-skills-bank/usage` (JSONL).
- The plugin and service only read/write metadata: skill ID, time, project, session and trigger. Never prompts or conversation content.
- The local service listens only on `127.0.0.1`, requires the OpenChamber service token and rejects every request if no token is configured; it never opens public ports.
- The service validates that `bankPath` is one of the allowed roots, targets stay under `<bank>/skills/<id>`, `/finalize-skill-move` requires the skill ID plus matching copy/source SHA-256 checksums, and `/rollback-skill-import` only restores backups inside `<bank>/.backups`. The integrated backfill only writes `~/.opencode-skills-bank/usage/events-backfill.jsonl`.
- The CLI backfill (`npm run backfill`) requires Node `>=22.5` because of `node:sqlite`; the extension uses the OpenChamber runtime.

## Bank format

```text
my-bank/
├─ skills/
│  └─ my-skill/
│     ├─ SKILL.md       # frontmatter with name + description
│     └─ ...resources
├─ packages.json        # { "packages": { "name": { "description", "skills": [] } } }
└─ catalog.json         # { "skills": { "my-skill": { "category", "license", "origin", "tip" } } }
```

Bank paths allowed by the manifest: `~/Documents/opencode-skills` and `~/opencode-skills`. The selected path is stored in extension storage per user. Full schema and legal backup notes: [Bank format](docs/en/bank-format.md).

## Development

```bash
npm install
npm test
npm run build
npm run validate
```

- Layered architecture (see [Architecture](docs/en/architecture.md)):
  - `src/domain/`: pure logic (`config.js`, `skills.js`, `usage.js`).
  - `src/application/`: use cases (`bank-service.js`, `discovery-service.js`, `project-service.js`, `usage-service.js`, `import-service.js`).
  - `src/infrastructure/`: OpenChamber adapter (`openchamber-host.js`).
  - `src/ui/`: feature renderers (`render-overview.js`, `render-packages.js`, `render-skills.js`, `render-project.js`, `render-usage.js`, `import-dialog.js`, `feedback.js`, `shell.js`, `elements.js`, `format.js`, `render-all.js`) and translations (`i18n.js`).
  - `src/main.js`: composition root, state, actions and events.
  - `plugin/index.js` (OpenCode hook) and `service/main.js` (local service source) as separate entrypoints.
- Installed artifacts: `panel/index.html`, `panel/main.js` (IIFE bundle) and `service/bundle.mjs` (local service + `jsonc-parser` bundled with esbuild; no `node_modules` required at runtime). Both bundles are committed.
- Decisions: [ADR-001](docs/en/decisions/ADR-001-extension-openchamber-bank.md), [ADR-002](docs/en/decisions/ADR-002-compact-ui-project-discovery-usage.md), [ADR-003](docs/en/decisions/ADR-003-clean-architecture-refactor.md).
- Visual identity and trademark note: [Brand](docs/en/brand.md). Release checklist: [Publishing](docs/en/publishing.md).

## Known limits

- Inactive skills cannot be loaded with native `$`/`@skill-id`; use the **Invoke** button.
- Token usage per skill is estimated; OpenCode does not expose exact per-skill token attribution.
- The extension replaces `skill.use` policies for the IDs it manages; unrelated policies are preserved and legacy `permissions`/`experimental.policies` skill rules are migrated.
- Skills that reference relative files need `external_directory` permission for the bank folder.
- Filesystem patterns are static in the manifest; other bank paths require editing the manifest or adding a local service.
- Only bank skills and project-scoped external skills are managed; global skills outside the bank are not listed in **Project** and keep their own OpenCode rules.
- UI, CLI and documentation are available in Spanish and English; local service error messages and legal notes written to `catalog.json` remain in Spanish.
- A corrupt `catalog.json` is never overwritten: import is aborted and the bank copy is rolled back.

## Publishing

The extension is distributed from this Git repository: OpenChamber copies the package and runs it without building, so `panel/main.js` and `service/bundle.mjs` must stay committed.

Current release: [`v0.9.1`](https://github.com/Alpusa/openchamber-skills-bank/releases/tag/v0.9.1). To publish a new release, follow the full [Publishing guide](docs/en/publishing.md):

1. `npm ci && npm test && npm run build && npm run validate`
2. Confirm `panel/main.js` and `service/bundle.mjs` are up to date and committed (`git diff --exit-code -- panel/main.js service/bundle.mjs`).
3. Update the version in `package.json`, `package-lock.json`, `CHANGELOG.md` and `CHANGELOG.es.md`.
4. Review `package.json` (version, `engines.openchamber`, permissions).
5. Commit, create tag `vX.Y.Z`, push `main` and the tag, and create the GitHub release. CI also runs the official `bunx openchamber-guest-check .`.
6. Verify installation from **Settings → Extensions → Add** using `https://github.com/Alpusa/openchamber-skills-bank`.
7. Optional: request a listing in the OpenChamber directory by emailing `feedback@openchamber.dev` with subject `OpenChamber extension for the directory` and the exact fields `Extension name`, `Repository URL`, `Category` (`Agent setup`) and `What it does`.

## License

MIT — see [LICENSE](LICENSE). Third-party components bundled with the extension are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The icon and brand assets are original; see the trademark note in [docs/en/brand.md](docs/en/brand.md).
