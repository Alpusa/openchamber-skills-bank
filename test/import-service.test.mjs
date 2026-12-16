import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inspectSkillImport, importSkillToBank } from "../service/skill-io.mjs";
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

test("move copies then removes the project source after verification", () => {
  const f = fixture();
  try {
    const result = importSkillToBank({
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      mode: "move",
    });
    assert.equal(result.ok, true);
    assert.equal(result.removedSource, true);
    assert.equal(result.mode, "move");
    assert.equal(fs.existsSync(f.source), false);
    assert.equal(fs.existsSync(path.join(f.bank, "skills", "local-helper", "SKILL.md")), true);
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
