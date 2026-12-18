# Skills Bank Format

**English** · [Español](../es/bank-format.md)

The extension expects a local bank with the structure below. The `skills/` directory must exist (it may start empty); `packages.json` and `catalog.json` are optional. The bank is the source of truth; the extension does not keep its own copies of skills (except the replacement backup described below).

```text
my-bank/
├─ skills/
│  └─ <id>/
│     ├─ SKILL.md              # required: frontmatter + instructions
│     ├─ LICENSE / LICENSE.txt # recommended if present in the source
│     ├─ NOTICE                # optional: third-party notices
│     ├─ references/           # optional: supporting docs
│     ├─ scripts/              # optional: executable scripts
│     └─ assets/               # optional: templates, images, fonts
├─ packages.json               # optional: skill packages by project type
├─ catalog.json                # optional but recommended: metadata and provenance
└─ .backups/                   # created by the extension; never loaded as a skill
```

## `skills/<id>/SKILL.md`

- `<id>` must match `^[a-z0-9]+(-[a-z0-9]+)*$` (lowercase letters, digits and hyphens; 1–64 characters recommended).
- YAML frontmatter between `---`:
  - `name`: display name (recommended to match `<id>`).
  - `description`: required for the model to discover the skill; maximum recommended length 1024 characters.
  - `license`: optional; if present it is preserved and recorded in the catalog.
- Any file referenced inside the skill is resolved relative to the folder containing `SKILL.md`.
- Imports copy the full folder: do not assume only `SKILL.md` exists.

## `catalog.json`

Metadata map keyed by skill ID:

```json
{
  "skills": {
    "my-skill": {
      "category": "design",
      "origin": "public",
      "license": "MIT",
      "credits": {
        "source": "owner/repo",
        "note": "MIT (LICENSE included)"
      },
      "tip": "When to enable it"
    }
  }
}
```

Fields used by the extension:

| Field | Purpose |
|---|---|
| `category` | Filter/grouping; defaults to `otros` when missing. |
| `origin` | Origin: `own`, `public`, `anthropic`, `unverified`, `imported`, etc. |
| `license` | Detected license or `unverified`. |
| `credits.source` / `credits.note` | Attribution and provenance notes. |
| `tip` | Hint shown in the skill detail pane. |

Fields added by **Import to bank** (without removing existing fields):

| Field | Meaning |
|---|---|
| `origin` | Set to `imported` for imported skills. |
| `license` | Frontmatter `license`, `ver archivo de licencia incluido (…)`, or `unverified`. |
| `credits.source` | Original path the skill was copied/moved from. |
| `credits.note` | Date, mode (`copiada`/`movida`), detected license and a note to verify terms before redistribution. |
| `importedFrom` | Original path of the skill. |
| `importedAt` | ISO import timestamp. |
| `importMode` | `copy` or `move`. |
| `checksum` | SHA-256 of the copied file tree (integrity). |
| `licenseFiles` | License/notice files detected at the skill root (for example `LICENSE`, `NOTICE`). |

The extension updates `catalog.json` while preserving other IDs, keys and existing custom fields in the imported skill entry (including custom `credits` fields); only the fields listed above are updated. If the file exists but is not valid JSONC (or its `skills` field is not an object), the import is aborted, the bank copy is rolled back and the catalog is never overwritten.

## `packages.json`

```json
{
  "packages": {
    "flutter-base": {
      "description": "Base for Flutter projects",
      "skills": ["flutter-architecture-standard", "code-review-and-quality"]
    }
  }
}
```

Packages group skills to toggle several at once; unknown IDs are ignored.

## Bank paths

The extension manifest allows reading the bank from:

- `~/Documents/opencode-skills`
- `~/opencode-skills`

The selected path is stored in extension storage per user. The usage store is independent: `~/.opencode-skills-bank/usage/`.

## Importing external skills into the bank

From **Project** you can import a discovered skill outside the bank or any explicit path (folder or `SKILL.md`/flat `.md`):

1. **Review**: shows target ID, source, destination, file count, size, detected license and license files.
2. **Copy only** (default): copies the full tree and verifies its SHA-256; the source stays untouched.
3. **Move and remove**: copies, verifies integrity, updates `catalog.json` and only then removes the source after confirming its checksum is unchanged. If catalog registration fails, the bank copy is rolled back (restoring the backup if there was one) and the source is not deleted. Move is rejected if the source is a link/junction or its real path cannot be verified.
4. If the ID already exists in the bank: confirmation is requested and the previous version is moved to `.backups/<id>-<timestamp>/` before replacement.
5. The import is recorded in `catalog.json`; `.backups/` lives outside `skills/` and is never advertised to OpenCode.

### Legal backup and licenses

- The full copy includes `LICENSE`, `LICENSE.txt`, `NOTICE` and third-party notices when present in the source folder.
- The extension never invents licenses: without frontmatter `license` or a license file, the catalog entry is `unverified`.
- A copy in the bank is a **personal/local backup**; it does not grant redistribution rights. Keep the bank private unless you have verified every skill's license.
- Before replacing an existing skill, the backup is kept in `.backups/`; review or delete it manually when no longer needed.
- Recommendation: keep the bank in a private Git repository and commit before importing/replacing to get extra history.
- **Move and remove** deletes the source after verifying the copy and cannot be undone from the panel. Explicit confirmation is requested showing source and destination.
