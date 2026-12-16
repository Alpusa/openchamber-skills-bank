import test from "node:test";
import assert from "node:assert/strict";
import { discoverProjectSkills } from "../src/application/discovery-service.js";

function mockHost(entriesByDir, files) {
  return {
    async listDir(path) {
      if (!(path in entriesByDir)) {
        const err = new Error("not found");
        err.code = "NOT_FOUND";
        throw err;
      }
      return { entries: entriesByDir[path] };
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

test("discovers project skills, separates bank matches, and reports unreadable configured sources", async () => {
  const host = mockHost(
    {
      ".opencode/skills": [
        { name: "archify", kind: "directory" },
        { name: "local-helper", kind: "directory" },
        { name: "flat-skill.md", kind: "file" },
      ],
      ".claude/skills": [{ name: "legacy-review", kind: "directory" }],
      ".agents/skills": [],
      "extra-skills": [{ name: "extra", kind: "directory" }],
    },
    {
      ".opencode/skills/archify/SKILL.md": "---\nname: archify\ndescription: Diagramas del banco\n---\nBody\n",
      ".opencode/skills/local-helper/SKILL.md": "---\nname: local-helper\ndescription: Ayuda local\n---\nBody local\n",
      ".opencode/skills/flat-skill.md": "---\nname: flat-skill\ndescription: Skill plana\n---\nBody flat\n",
      ".claude/skills/legacy-review/SKILL.md": "---\nname: legacy-review\ndescription: Revisión legacy\n---\nBody legacy\n",
      "extra-skills/extra/SKILL.md": "---\nname: extra\ndescription: Extra configurada\n---\nBody extra\n",
    },
  );

  const result = await discoverProjectSkills(host, {
    config: { skills: ["~/Documents/opencode-skills/skills", "./extra-skills", "~/fuera/no-permitido/skills"] },
    bankPath: "~/Documents/opencode-skills",
    bankSkillIds: new Set(["archify", "movicom"]),
  });

  assert.deepEqual(result.external.map((s) => s.id), ["extra", "flat-skill", "legacy-review", "local-helper"]);
  assert.deepEqual(result.matched.map((s) => s.id), ["archify"]);
  assert.equal(result.matched[0].bankSkill, true);
  assert.equal(result.external.find((s) => s.id === "local-helper").source, ".opencode/skills");
  assert.equal(result.external.find((s) => s.id === "flat-skill").path, ".opencode/skills/flat-skill.md");
  assert.equal(result.external.find((s) => s.id === "extra").source, "./extra-skills");
  assert.equal(result.unreadable.length, 1);
});
