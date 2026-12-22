# Publishing Skills Bank as an OpenChamber Extension

**English** · [Español](../es/publishing.md)

This checklist describes how to validate, tag and publish the extension from its Git repository and how to install it in OpenChamber.

## Distribution model

OpenChamber installs the extension from a Git repository or a local folder. It copies the package and runs it **without a build step**, so the built artifacts must be committed:

- `panel/index.html` + `panel/main.js` (IIFE bundle of the panel UI).
- `service/bundle.mjs` (local service + `jsonc-parser`, bundled with esbuild).
- `plugin/index.js` (OpenCode plugin used for automatic usage tracking).
- `icon.svg` (transparent manifest glyph).

Requirements in `package.json`: manifest `id: skills-bank`, `apiVersion: 1`, `engines.openchamber: >=2.10.2`, `@openchamber/sdk` pinned to `2.10.2`, capabilities `files`, filesystem patterns for the allowed bank paths and usage store, local service entry and OpenCode plugin entry. OpenCode `>=2.2.3` is required for `skill.use` policies (tested on `2.6.4`).

## 1. Pre-release validation

```bash
npm ci
npm test
npm run build
npm run validate
git diff --exit-code -- panel/main.js service/bundle.mjs
# Official OpenChamber check (run in CI with Bun):
bunx openchamber-guest-check .
```

- `npm test`: 38 tests covering domain rules, package apply/remove, canonical/migrated policies, JSONC, discovery, usage aggregation, import/move/rollback, HTTP service security and i18n parity.
- `npm run build`: regenerates both committed bundles; CI fails if they differ after build.
- `npm run validate`: parses `package.json` with `@openchamber/sdk/schemas` (`parseManifestJson`) and runs local packaging checks equivalent to `openchamber-guest-check` (declared icon, panel, service and plugin entries exist, panel loads a built `.js`, service bundle does not import `@openchamber/sdk` and reads `OPENCHAMBER_SERVICE_PORT`). CI also runs the official `bunx openchamber-guest-check .`.
- License: project is MIT (`LICENSE`); bundled third-party components are listed in `THIRD_PARTY_NOTICES.md`.
- Confirm `git status` is clean except intended release changes.

## 2. Version and changelog

1. Bump `version` in `package.json` and `package-lock.json` (both root occurrences).
2. Update `CHANGELOG.md` and `CHANGELOG.es.md` under the same version heading.
3. Review user-facing docs in both languages: `README.md`, `README.es.md`, `docs/en/**`, `docs/es/**`.

Current release: `0.9.0`.

## 3. Commit and tag

The commands below use the current release `v0.9.0` as an example; replace `v0.9.0` with the new version.

```bash
git add -A
git commit -m "release: v0.9.0"
git tag -a v0.9.0 -m "Skills Bank v0.9.0"
git push origin main
git push origin v0.9.0
```

Do not tag or push until all checks above pass and the diff has been reviewed.

## 4. GitHub release

1. The repository is public. Public visibility is required for directory listing and anonymous URL installs; private repositories can still be installed over SSH or with the user's Git account.
2. Create a GitHub Release for the tag (current release: `v0.9.0`).
3. Summarize highlights (bilingual if possible) and link `README.md` / `README.es.md` and `CHANGELOG.md` / `CHANGELOG.es.md`.
4. Attach no required build artifacts: OpenChamber reads the repository directly.
5. Optional directory listing: email `feedback@openchamber.dev` with subject `OpenChamber extension for the directory` and the fields `Extension name`, `Repository URL`, `Category` (for this extension: `Agent setup`) and `What it does`.

## 5. Installation in OpenChamber

1. Open **Settings → Extensions → Add**.
2. Enter `https://github.com/Alpusa/openchamber-skills-bank` or the local absolute path.
3. Approve permissions:
   - `files`: read/write project files (`.opencode/opencode.json(c)`, where `skill.use` policies are written).
   - `filesystem`: `~/Documents/opencode-skills/**`, `~/opencode-skills/**`, `~/.opencode-skills-bank/**`.
   - `opencodePlugin`: add the OpenCode plugin for automatic usage events.
   - local service: for **Import history** and junction/symlink project discovery.
4. Open **Skills Bank** from the rail or full page.
5. Reload the extension after updating source files unless OpenChamber auto-reloads.

## 6. Post-release smoke test

- Panel opens in compact and expanded layouts; language selector switches `Español` / `English` and persists.
- Bank path can be set to an existing bank with `skills/`, `packages.json` and `catalog.json`.
- Toggling a skill updates `.opencode/opencode.json(c)` with per-ID `allow`/`deny` rules and preserves unrelated keys/comments.
- Project tab lists external/matched skills and consent actions work.
- Import preview works; copy import leaves source intact; move import removes source only after catalog registration; backup appears in `.backups` on replacement.
- Usage tab loads local events, **Import history** works with service permission, and manual **Invoke** adds an event.
- Run `npm run backfill -- --dry-run` (Node >=22.5) as CLI sanity check.

## 7. Privacy and security checklist

- No prompts, conversation content or credentials are written to `~/.opencode-skills-bank/usage`.
- Local service listens only on `127.0.0.1` and requires the OpenChamber service token.
- Service validates allowed bank roots, absolute project directories, target IDs and SHA-256 checksums before deleting a source.
- `catalog.json` is never overwritten when corrupt.
- Documents in this repository contain no private keys, tokens or personal bank data.

## 8. Rollback

- Install a previous tag/commit from **Settings → Extensions** if a regression is found.
- User banks and `.opencode/opencode.json(c)` are not deleted by uninstalling; `.backups/` keeps replaced skill versions.
- To clear local usage data, use **Clear history** in the Usage tab.

## Known limitations at release

- Inactive skills cannot be invoked natively with `$`/`@skill-id`; use **Invoke**.
- Token counts are estimates.
- UI, CLI and docs are bilingual; local service error messages and `catalog.json` legal notes remain in Spanish.
- Manifest filesystem patterns are static; alternative bank locations require manifest changes or a local service extension.
