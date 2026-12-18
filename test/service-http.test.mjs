import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServiceServer } from "../service/main.js";

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf8");
}

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skills-bank-http-"));
  const bank = path.join(root, "bank");
  const otherBank = path.join(root, "other-bank");
  const project = path.join(root, "project");
  const source = path.join(project, ".opencode", "skills", "local-helper");
  fs.mkdirSync(path.join(bank, "skills"), { recursive: true });
  fs.mkdirSync(path.join(otherBank, "skills"), { recursive: true });
  write(path.join(bank, "catalog.json"), '{\n  "skills": {}\n}\n');
  write(
    path.join(source, "SKILL.md"),
    "---\nname: local-helper\ndescription: Ayuda local para el proyecto\nlicense: MIT\n---\n# Local Helper\nHaz algo útil.\n",
  );
  return { root, bank, otherBank, project, source };
}

async function startServer(allowedBankRoots) {
  const token = "test-token";
  const server = createServiceServer({ token, allowedBankRoots });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  async function post(route, body, options = {}) {
    const headers = { "content-type": "application/json" };
    if (options.auth !== false) headers.authorization = `Bearer ${options.token || token}`;
    const response = await fetch(`${baseUrl}${route}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  }
  return { server, baseUrl, token, post };
}

test("local service without a configured token rejects every request", async () => {
  const server = createServiceServer({ token: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const withoutAuth = await fetch(`${baseUrl}/health`);
    assert.equal(withoutAuth.status, 401);
    const withAnyToken = await fetch(`${baseUrl}/health`, { headers: { authorization: "Bearer anything" } });
    assert.equal(withAnyToken.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("local service requires auth and validates directories, bank paths and backfill outputs", async () => {
  const f = fixture();
  const { server, baseUrl, token, post } = await startServer([f.bank]);
  try {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 401);
    const okHealth = await fetch(`${baseUrl}/health`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(okHealth.status, 200);

    const relative = await post("/project-skills", { directory: "relative/project" });
    assert.equal(relative.status, 400);
    assert.match(relative.data.error, /ruta absoluta/);

    const projectSkills = await post("/project-skills", { directory: f.project });
    assert.equal(projectSkills.status, 200);
    assert.ok(projectSkills.data.skills.some((skill) => skill.id === "local-helper"));

    const badBank = await post("/inspect-skill", {
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.otherBank,
      id: null,
    });
    assert.equal(badBank.status, 400);
    assert.match(badBank.data.error, /no permitida/);

    const badBackfillBank = await post("/backfill", { bankPath: f.otherBank });
    assert.equal(badBackfillBank.status, 400);
    assert.match(badBackfillBank.data.error, /no permitida/);

    const badOut = path.join(f.root, "outside.jsonl");
    const badBackfillOut = await post("/backfill", { bankPath: f.bank, outPath: badOut });
    assert.equal(badBackfillOut.status, 400);
    assert.match(badBackfillOut.data.error, /outPath no permitido/);
    assert.equal(fs.existsSync(badOut), false);

    const badDb = await post("/backfill", { bankPath: f.bank, dbPath: path.join(f.root, "other.db") });
    assert.equal(badDb.status, 400);
    assert.match(badDb.data.error, /dbPath no permitido/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("finalize move requires matching ID and checksums, and rollback rejects external backups", async () => {
  const f = fixture();
  const { server, post } = await startServer([f.bank]);
  try {
    const inspected = await post("/inspect-skill", {
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      id: null,
    });
    assert.equal(inspected.status, 200);
    assert.equal(inspected.data.id, "local-helper");

    const imported = await post("/import-skill", {
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      id: "local-helper",
      mode: "move",
      overwrite: false,
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.data.ok, true);
    assert.equal(fs.existsSync(f.source), true);

    const missingId = await post("/finalize-skill-move", {
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      expectedChecksum: imported.data.checksum,
    });
    assert.equal(missingId.status, 400);
    assert.match(missingId.data.error, /ID de skill inválido/);

    const wrongChecksum = await post("/finalize-skill-move", {
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      id: "local-helper",
      expectedChecksum: "a".repeat(64),
    });
    assert.equal(wrongChecksum.status, 400);
    assert.match(wrongChecksum.data.error, /checksum esperado/);
    assert.equal(fs.existsSync(f.source), true);

    const wrongId = await post("/finalize-skill-move", {
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      id: "otra-skill",
      expectedChecksum: imported.data.checksum,
    });
    assert.equal(wrongId.status, 400);
    assert.match(wrongId.data.error, /No existe la skill/);
    assert.equal(fs.existsSync(f.source), true);

    const finalized = await post("/finalize-skill-move", {
      directory: f.project,
      sourcePath: ".opencode/skills/local-helper",
      bankPath: f.bank,
      id: "local-helper",
      expectedChecksum: imported.data.checksum,
    });
    assert.equal(finalized.status, 200);
    assert.equal(finalized.data.removedSource, true);
    assert.equal(fs.existsSync(f.source), false);

    const externalBackup = path.join(f.root, "external-backup");
    fs.mkdirSync(externalBackup, { recursive: true });
    const badRollback = await post("/rollback-skill-import", {
      bankPath: f.bank,
      id: "local-helper",
      backupPath: externalBackup,
    });
    assert.equal(badRollback.status, 400);
    assert.match(badRollback.data.error, /backup inválida/);
    assert.equal(fs.existsSync(path.join(f.bank, "skills", "local-helper", "SKILL.md")), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});
