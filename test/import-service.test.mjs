import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  inspectSkillImport,
  importSkillToBank,
  removeSkillSource,
  rollbackImportedSkill,
  scanProjectSkills,
} from "../service/skill-io.mjs";
import { registerImportedSkill } from "../src/application/import-service.js";

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf8");
}

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skills-bank-import-"));
  const bank = path.join(root, "bank");
  const project = path.join(root, "project");
  const source = path.join(project, ".opencode", "skills", "local-helper");
  fs.mkdirSync(path.join(bank, "skills"), { recursive: true });
  write(path.join(bank, "catalog.json"), '{\n  "skills": {\n    "alpha": { "category": "design", "origin": "public", "license": "MIT" }\n  }\n}\n');
  write(
    path.join(source, "SKILL.md"),
    "---\nname: local-helper\ndescription: Ayuda local para el proyecto\n---\n# Local Helper\nHaz algo útil.\n",
  );
  write(path.join(source, "references", "guide.md"), "Guía de uso\n");
  write(path.join(source, "LICENSE"), "MIT License\n");
  return { root, bank, project, source };
}

test("inspect detects files, license and move availability for a project skill", () => {
  const f = fixture();
  try {
    const preview = inspectSkillImport({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.id, "local-helper");
    assert.equal(preview.name, "local-helper");
    assert.match(preview.description, /Ayuda local/);
    assert.equal(preview.license, "ver archivo de licencia incluido (LICENSE)");
    assert.deepEqual(preview.licenseFiles, ["LICENSE"]);
    assert.equal(preview.filesCount, 3);
    assert.equal(preview.canMove, true);
    assert.equal(preview.targetExists, false);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("copy keeps source, registers copied resources, and detects conflicts", () => {
  const f = fixture();
  try {
    const copy = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "copy",
    });
    assert.equal(copy.ok, true);
    assert.equal(copy.removedSource, false);
    assert.ok(fs.existsSync(f.source));
    assert.equal(fs.readFileSync(path.join(f.bank, "skills", "local-helper", "references", "guide.md"), "utf8"), "Guía de uso\n");
    assert.equal(fs.readFileSync(path.join(f.bank, "skills", "local-helper", "LICENSE"), "utf8"), "MIT License\n");

    const conflict = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "copy",
      overwrite: false,
    });
    assert.equal(conflict.ok, false);
    assert.equal(conflict.code, "conflict");

    // Cambia el origen y reemplaza con backup
    write(path.join(f.source, "SKILL.md"), "---\nname: local-helper\ndescription: Versión nueva\nlicense: MIT\n---\nNueva\n");
    const replaced = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "copy",
      overwrite: true,
    });
    assert.equal(replaced.ok, true);
    assert.ok(replaced.backupPath);
    assert.ok(fs.existsSync(replaced.backupPath));
    assert.match(fs.readFileSync(path.join(f.bank, "skills", "local-helper", "SKILL.md"), "utf8"), /Versión nueva/);
    assert.match(fs.readFileSync(path.join(replaced.backupPath, "SKILL.md"), "utf8"), /Ayuda local/);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("move is two-phase: import copies only, finalize removes source after checksum verification", () => {
  const f = fixture();
  try {
    const result = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "move",
    });
    assert.equal(result.ok, true);
    assert.equal(result.pendingMove, true);
    assert.equal(result.removedSource, false);
    assert.equal(result.mode, "move");
    // La copia todavía no borra el origen (la extensión actualiza catálogo antes de finalizar)
    assert.equal(fs.existsSync(f.source), true);
    assert.equal(fs.existsSync(path.join(f.bank, "skills", "local-helper", "SKILL.md")), true);

    assert.throws(
      () =>
        removeSkillSource({
          directory: f.project,
          sourcePath: ".opencode/skills/local-helper",
          bankPath: f.bank,
          id: "local-helper",
          expectedChecksum: "checksum-distinto",
        }),
      /checksum esperado|cambies|64/i,
    );
    assert.equal(fs.existsSync(f.source), true);

    assert.throws(
      () =>
        removeSkillSource({
          directory: f.project,
          sourcePath: ".opencode/skills/local-helper",
          bankPath: f.bank,
          id: "local-helper",
          expectedChecksum: "a".repeat(64),
        }),
      /no coincide con el checksum esperado/,
    );
    assert.equal(fs.existsSync(f.source), true);

    const removed = removeSkillSource({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      id: "local-helper",
      expectedChecksum: result.checksum,
    });
    assert.equal(removed.removedSource, true);
    assert.equal(fs.existsSync(f.source), false);
    assert.equal(fs.existsSync(path.join(f.bank, "skills", "local-helper", "SKILL.md")), true);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("rollback restores the previous skill version after a failed catalog update", () => {
  const f = fixture();
  try {
    importSkillToBank({ directory: f.project, sourcePath: ".opencode/skills/local-helper", bankPath: f.bank, mode: "copy" });
    write(path.join(f.source, "SKILL.md"), "---\nname: local-helper\ndescription: Versión nueva\nlicense: MIT\n---\nNueva\n");
    const replaced = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "copy",
      overwrite: true,
    });
    assert.equal(replaced.ok, true);
    assert.ok(replaced.backupPath);
    const rollback = rollbackImportedSkill({ bankPath: f.bank, id: "local-helper", backupPath: replaced.backupPath });
    assert.equal(rollback.ok, true);
    assert.equal(rollback.restored, true);
    assert.match(fs.readFileSync(path.join(f.bank, "skills", "local-helper", "SKILL.md"), "utf8"), /Ayuda local/);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("scanProjectSkills also scans local paths declared in .opencode/opencode.json skills array", () => {
  const f = fixture();
  try {
    write(path.join(f.project, ".opencode", "opencode.json"), JSON.stringify({ skills: ["./team-skills", "https://example.com/catalog"] }));
    write(
      path.join(f.project, "team-skills", "team-one", "SKILL.md"),
      "---\nname: team-one\ndescription: Skill de equipo\n---\nBody\n",
    );
    const result = scanProjectSkills(f.project);
    const ids = result.skills.map((s) => s.id);
    assert.ok(ids.includes("local-helper"));
    assert.ok(ids.includes("team-one"));
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("rejects invalid ids and supports flat markdown skills", () => {
  const f = fixture();
  try {
    assert.throws(
      () =>
        inspectSkillImport({
          directory: f.project,
          sourcePath: ".opencode/skills/local-helper",
          bankPath: f.bank,
          id: "ID_Invalido",
        }),
      /ID inválido/,
    );
    write(path.join(f.project, ".opencode", "skills", "flat-skill.md"), "---\nname: flat-skill\ndescription: Plana\nlicense: MIT\n---\nContenido\n");
    const flat = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/flat-skill.md",
      bankPath: f.bank,
      mode: "copy",
    });
    assert.equal(flat.ok, true);
    assert.equal(flat.id, "flat-skill");
    assert.equal(fs.existsSync(path.join(f.bank, "skills", "flat-skill", "SKILL.md")), true);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("scanProjectSkills reads JSONC with comments and trailing commas via jsonc-parser", () => {
  const f = fixture();
  try {
    write(
      path.join(f.project, ".opencode", "opencode.jsonc"),
      `{
  // "skills": ["./fake-commented"]
  "skills": [
    "./team-skills", // comentario con "skills": [] y comillas
    "./other-skills",
  ],
}
`,
    );
    write(
      path.join(f.project, "team-skills", "team-one", "SKILL.md"),
      "---\nname: team-one\ndescription: Skill de equipo\n---\nBody\n",
    );
    write(
      path.join(f.project, "other-skills", "other-one", "SKILL.md"),
      "---\nname: other-one\ndescription: Otra skill\n---\nBody\n",
    );
    const result = scanProjectSkills(f.project);
    const ids = result.skills.map((s) => s.id);
    assert.ok(ids.includes("local-helper"));
    assert.ok(ids.includes("team-one"));
    assert.ok(ids.includes("other-one"));
    assert.ok(!ids.includes("fake-commented"));
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("an explicit SKILL.md path imports the full skill folder, not a flat skill", () => {
  const f = fixture();
  try {
    const sourcePath = ".opencode/skills/local-helper/SKILL.md";
    const preview = inspectSkillImport({
      directory: f.project,
      sourcePath,
      bankPath: f.bank,
    });
    assert.equal(preview.flatFile, false);
    assert.equal(preview.filesCount, 3);
    assert.equal(preview.id, "local-helper");
    assert.deepEqual(preview.licenseFiles, ["LICENSE"]);

    const copy = importSkillToBank({
      directory: f.project,
      sourcePath,
      bankPath: f.bank,
      mode: "copy",
    });
    assert.equal(copy.ok, true);
    assert.equal(fs.readFileSync(path.join(f.bank, "skills", "local-helper", "references", "guide.md"), "utf8"), "Guía de uso\n");
    assert.equal(fs.readFileSync(path.join(f.bank, "skills", "local-helper", "LICENSE"), "utf8"), "MIT License\n");
    assert.ok(fs.existsSync(path.join(f.source, "references", "guide.md")));
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("move from an explicit SKILL.md path removes the whole source folder after checksum verification", () => {
  const f = fixture();
  try {
    const sourcePath = ".opencode/skills/local-helper/SKILL.md";
    const result = importSkillToBank({
      directory: f.project,
      sourcePath,
      bankPath: f.bank,
      mode: "move",
    });
    assert.equal(result.ok, true);
    assert.equal(result.pendingMove, true);
    assert.equal(fs.existsSync(f.source), true);
    const removed = removeSkillSource({
      directory: f.project,
      sourcePath,
      bankPath: f.bank,
      id: "local-helper",
      expectedChecksum: result.checksum,
    });
    assert.equal(removed.removedSource, true);
    assert.equal(fs.existsSync(f.source), false);
    assert.equal(fs.existsSync(path.join(f.bank, "skills", "local-helper", "references", "guide.md")), true);
    assert.equal(fs.existsSync(path.join(f.bank, "skills", "local-helper", "LICENSE")), true);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("replacing a skill restores the previous version if the final rename fails", () => {
  const f = fixture();
  try {
    importSkillToBank({ directory: f.project, sourcePath: ".opencode/skills/local-helper", bankPath: f.bank, mode: "copy" });
    write(path.join(f.source, "SKILL.md"), "---\nname: local-helper\ndescription: Versión nueva\nlicense: MIT\n---\nNueva\n");
    const originalRename = fs.renameSync;
    let failedOnce = false;
    fs.renameSync = (from, to) => {
      if (!failedOnce && String(from).includes(".import-") && String(to).endsWith(path.join("skills", "local-helper"))) {
        failedOnce = true;
        throw new Error("rename simulado");
      }
      return originalRename(from, to);
    };
    try {
      assert.throws(
        () =>
          importSkillToBank({
            directory: f.project,
            sourcePath: ".opencode/skills/local-helper",
            bankPath: f.bank,
            mode: "copy",
            overwrite: true,
          }),
        /rename simulado/,
      );
    } finally {
      fs.renameSync = originalRename;
    }
    assert.match(fs.readFileSync(path.join(f.bank, "skills", "local-helper", "SKILL.md"), "utf8"), /Ayuda local/);
    const leftovers = fs.readdirSync(path.join(f.bank, "skills")).filter((name) => name.startsWith(".import-"));
    assert.deepEqual(leftovers, []);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("registerImportedSkill rejects a corrupt existing catalog without overwriting it", async () => {
  const f = fixture();
  try {
    const result = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "copy",
    });
    const corrupt = '{ "skills": { "alpha": ';
    const store = { content: corrupt, writes: 0 };
    const host = {
      async readFile() {
        return { content: store.content };
      },
      async writeFile(_path, content) {
        store.writes += 1;
        store.content = content;
      },
    };
    await assert.rejects(() => registerImportedSkill(host, f.bank, result), /catalog\.json/);
    assert.equal(store.writes, 0);
    assert.equal(store.content, corrupt);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("registerImportedSkill preserves existing custom fields and credits when reimporting", async () => {
  const f = fixture();
  try {
    const result = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "copy",
    });
    const originalCatalog = {
      skills: {
        "local-helper": {
          category: "custom-category",
          origin: "public",
          license: "MIT",
          customField: "keep-me",
          credits: { repo: "owner/repo", author: "Someone", source: "old", note: "old note" },
          tip: "custom tip",
        },
        alpha: { category: "design" },
      },
    };
    const store = { content: JSON.stringify(originalCatalog, null, 2) };
    const host = {
      async readFile() {
        return { content: store.content };
      },
      async writeFile(_path, content) {
        store.content = content;
      },
    };
    await registerImportedSkill(host, f.bank, result);
    const entry = JSON.parse(store.content).skills["local-helper"];
    assert.equal(entry.customField, "keep-me");
    assert.equal(entry.category, "custom-category");
    assert.equal(entry.tip, "custom tip");
    assert.equal(entry.credits.repo, "owner/repo");
    assert.equal(entry.credits.author, "Someone");
    assert.match(entry.credits.note, /Verificar términos/);
    assert.equal(entry.origin, "imported");
    assert.ok(JSON.parse(store.content).skills.alpha);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("registerImportedSkill updates catalog.json preserving other skills", async () => {
  const f = fixture();
  try {
    const result = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "copy",
    });
    const store = { content: fs.readFileSync(path.join(f.bank, "catalog.json"), "utf8") };
    const host = {
      async readFile() {
        return { content: store.content };
      },
      async writeFile(_path, content) {
        store.content = content;
      },
    };
    await registerImportedSkill(host, f.bank, result);
    const catalog = JSON.parse(store.content);
    assert.ok(catalog.skills.alpha);
    assert.equal(catalog.skills["local-helper"].origin, "imported");
    assert.match(catalog.skills["local-helper"].license, /licencia incluido/);
    assert.equal(catalog.skills["local-helper"].importMode, "copy");
    assert.match(catalog.skills["local-helper"].credits.note, /Verificar términos/);
    assert.equal(catalog.skills["local-helper"].checksum, result.checksum);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});
