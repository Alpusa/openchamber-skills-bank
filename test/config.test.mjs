import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeBankPath,
  parseConfigText,
  activeFromConfig,
  buildNextConfig,
  applyConfigEdits,
} from "../src/domain/config.js";

test("normalizeBankPath accepts supported bank roots and trims slashes", () => {
  assert.equal(normalizeBankPath("~/Documents/opencode-skills/"), "~/Documents/opencode-skills");
  assert.equal(normalizeBankPath("~/opencode-skills/"), "~/opencode-skills");
  assert.throws(() => normalizeBankPath("~/otra-carpeta"), /Ruta no permitida/);
  assert.throws(() => normalizeBankPath("~/Documents/opencode-skills/../secret"), /Ruta no permitida/);
});

test("buildNextConfig writes per-ID skill.use policies and preserves unrelated rules", () => {
  const config = {
    $schema: "https://opencode.ai/config.json",
    model: "deepseek/deepseek-flash",
    skills: ["./team-skills", "~/old/opencode-skills/skills"],
    permissions: [
      { action: "external_directory", resource: "~/bank/*", effect: "allow" },
      { action: "skill", resource: "*", effect: "deny" },
      { action: "skill", resource: "user-owned-skill", effect: "allow" },
      { action: "skill", resource: "old-managed", effect: "allow" },
    ],
  };
  const next = buildNextConfig(
    config,
    "~/Documents/opencode-skills",
    ["archify", "external-one"],
    ["archify", "movicom", "external-one", "old-managed"],
  );
  assert.deepEqual(next.skills, ["./team-skills", "~/Documents/opencode-skills/skills"]);
  assert.deepEqual(next.permissions, [{ action: "external_directory", resource: "~/bank/*", effect: "allow" }]);
  assert.deepEqual(next.policies, [
    { action: "skill.use", resource: "user-owned-skill", effect: "allow" },
    { action: "skill.use", resource: "archify", effect: "allow" },
    { action: "skill.use", resource: "external-one", effect: "allow" },
    { action: "skill.use", resource: "movicom", effect: "deny" },
    { action: "skill.use", resource: "old-managed", effect: "deny" },
  ]);
  assert.equal(next.model, "deepseek/deepseek-flash");
  const activeIds = activeFromConfig(next);
  assert.equal(activeIds.has("archify"), true);
  assert.equal(activeIds.has("external-one"), true);
  assert.equal(activeIds.has("movicom"), false);
  assert.equal(activeIds.has("user-owned-skill"), true);
});

test("buildNextConfig migrates legacy permissions and experimental.policies to canonical skill.use policies", () => {
  const legacy = {
    skills: ["~/Documents/opencode-skills/skills"],
    permissions: [
      { action: "skill", resource: "*", effect: "deny" },
      { action: "skill", resource: "archify", effect: "allow" },
    ],
    experimental: {
      policies: [
        { action: "provider.use", resource: "openai", effect: "deny" },
        { action: "skill.use", resource: "*", effect: "deny" },
        { action: "skill.use", resource: "legacy-extra", effect: "allow" },
      ],
    },
    policies: [
      { action: "mcp.use", resource: "github", effect: "deny" },
      { action: "skill.use", resource: "old-allowed", effect: "allow" },
    ],
  };
  const migrated = buildNextConfig(legacy, "~/Documents/opencode-skills", ["archify"], ["archify", "beta"]);
  assert.deepEqual(migrated.permissions, []);
  assert.deepEqual(migrated.experimental.policies, [{ action: "provider.use", resource: "openai", effect: "deny" }]);
  assert.deepEqual(migrated.policies, [
    { action: "skill.use", resource: "legacy-extra", effect: "allow" },
    { action: "mcp.use", resource: "github", effect: "deny" },
    { action: "skill.use", resource: "old-allowed", effect: "allow" },
    { action: "skill.use", resource: "archify", effect: "allow" },
    { action: "skill.use", resource: "beta", effect: "deny" },
  ]);
  assert.ok(!migrated.policies.some((rule) => rule.resource === "*"));
});

test("applyConfigEdits keeps comments and unrelated keys, and is idempotent", () => {
  const original = `{
  // comentario importante
  "$schema": "https://opencode.ai/config.json",
  "model": "deepseek/deepseek-flash",
  "permissions": [
    { "action": "external_directory", "resource": "~/foo/*", "effect": "allow" }
  ]
}\n`;
  const parsed = parseConfigText(original);
  const nextConfig = buildNextConfig(parsed, "~/Documents/opencode-skills", ["archify"], ["archify"]);
  const updated = applyConfigEdits(original, nextConfig);
  assert.match(updated, /comentario importante/);
  assert.match(updated, /"model": "deepseek\/deepseek-flash"/);
  const reparsed = parseConfigText(updated);
  assert.deepEqual(reparsed.skills, ["~/Documents/opencode-skills/skills"]);
  assert.deepEqual(reparsed.permissions, [
    { action: "external_directory", resource: "~/foo/*", effect: "allow" },
  ]);
  assert.deepEqual(reparsed.policies, [{ action: "skill.use", resource: "archify", effect: "allow" }]);
  const second = applyConfigEdits(updated, buildNextConfig(reparsed, "~/Documents/opencode-skills", ["archify"], ["archify"]));
  assert.deepEqual(parseConfigText(second), reparsed);
});

test("invalid JSONC is rejected instead of overwritten", () => {
  assert.throws(() => parseConfigText("{ esto no es jsonc"), /JSONC válido/);
});

test("activeFromConfig evaluates wildcard rules for known skill IDs", () => {
  const config = {
    policies: [
      { action: "skill.use", resource: "*", effect: "deny" },
      { action: "skill.use", resource: "flutter-*", effect: "allow" },
      { action: "skill.use", resource: "archify", effect: "allow" },
    ],
  };
  assert.deepEqual([...activeFromConfig(config, ["flutter-code-auditor", "archify"])].sort(), [
    "archify",
    "flutter-code-auditor",
  ]);
  assert.equal(activeFromConfig(config, ["movicom"]).has("movicom"), false);

  const allowAll = {
    policies: [
      { action: "skill.use", resource: "*", effect: "allow" },
      { action: "skill.use", resource: "danger-*", effect: "deny" },
    ],
  };
  const active = activeFromConfig(allowAll, ["alpha", "danger-zone", "danger-x"]);
  assert.equal(active.has("alpha"), true);
  assert.equal(active.has("danger-zone"), false);
  assert.equal(active.has("danger-x"), false);
  assert.equal(activeFromConfig(allowAll).size, 0);
});
