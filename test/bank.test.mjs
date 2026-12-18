import test from "node:test";
import assert from "node:assert/strict";
import { loadBank } from "../src/application/bank-service.js";
import { splitFrontmatter, tokens } from "../src/domain/skills.js";

function mockHost(files) {
  const dirs = new Map();
  for (const path of Object.keys(files)) {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      const parent = parts.slice(0, i).join("/");
      const name = parts[i];
      if (!dirs.has(parent)) dirs.set(parent, new Set());
      dirs.get(parent).add(name);
    }
  }
  return {
    async listDir(path) {
      const entries = [...(dirs.get(path) || [])].sort();
      return {
        entries: entries.map((name) => ({
          name,
          kind: files[`${path}/${name}`] !== undefined ? "file" : "directory",
        })),
      };
    },
    async readFile(path) {
      if (!(path in files)) {
        const err = new Error("not found");
        err.code = "NOT_FOUND";
        throw err;
      }
      return { content: files[path] };
    },
  };
}

test("splitFrontmatter parses quoted and yaml descriptions", () => {
  const raw = `---\nname: demo\ndescription: >-\n  Linea uno\n  linea dos\nlicense: MIT\n---\n# Demo\nBody\n`;
  const { fm, body } = splitFrontmatter(raw);
  assert.equal(fm.name, "demo");
  assert.equal(fm.description, "Linea uno linea dos");
  assert.equal(fm.license, "MIT");
  assert.match(body, /# Demo/);
  assert.equal(tokens("abcd"), 1);
});

test("loadBank returns an empty bank when the skills folder does not exist yet", async () => {
  const host = {
    async listDir() {
      const err = new Error("not found");
      err.code = "NOT_FOUND";
      throw err;
    },
    async readFile() {
      const err = new Error("not found");
      err.code = "NOT_FOUND";
      throw err;
    },
  };
  const bank = await loadBank(host, "~/Documents/opencode-skills");
  assert.deepEqual(bank.skills, []);
  assert.deepEqual(bank.packages, {});
  assert.equal(bank.missingSkillsDir, true);
});

test("loadBank joins catalog metadata and packages", async () => {
  const root = "~/Documents/opencode-skills";
  const host = mockHost({
    [`${root}/skills/alpha/SKILL.md`]: "---\nname: Alpha\ndescription: Primera skill\n---\nBody alpha\n",
    [`${root}/skills/beta/SKILL.md`]: "---\nname: beta\ndescription: Segunda skill\n---\nBody beta\n",
    [`${root}/catalog.json`]: JSON.stringify({
      skills: { alpha: { category: "design", license: "MIT", origin: "public", tip: "Usar alpha" } },
    }),
    [`${root}/packages.json`]: JSON.stringify({
      packages: { demo: { description: "Demo pkg", skills: ["alpha", "missing"] } },
    }),
  });
  const bank = await loadBank(host, root);
  assert.equal(bank.skills.length, 2);
  const alpha = bank.skills.find((s) => s.id === "alpha");
  assert.equal(alpha.category, "design");
  assert.equal(alpha.license, "MIT");
  assert.equal(alpha.origin, "public");
  assert.equal(alpha.tip, "Usar alpha");
  assert.ok(alpha.descriptionTokens > 0);
  assert.ok(alpha.bodyTokens > 0);
  assert.equal(bank.skills.find((s) => s.id === "beta").category, "otros");
  assert.deepEqual(bank.packages.demo.skills, ["alpha", "missing"]);
});
