import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeBankPath,
  parseConfigText,
  activeFromConfig,
  buildNextConfig,
  applyConfigEdits,
} from "../src/config.js";

test("normalizeBankPath accepts supported bank roots and trims slashes", () => {
  assert.equal(normalizeBankPath("~/Documents/opencode-skills/"), "~/Documents/opencode-skills");
  assert.equal(normalizeBankPath("~/opencode-skills/"), "~/opencode-skills");
  assert.throws(() => normalizeBankPath("~/otra-carpeta"), /Ruta no permitida/);
  assert.throws(() => normalizeBankPath("~/Documents/opencode-skills/../secret"), /Ruta no permitida/);
});

test("buildNextConfig replaces managed source and skill rules while preserving unrelated settings", () => {
  const config = {
    $schema: "https://opencode.ai/config.json",
    model: "deepseek/deepseek-flash",
    skills: ["./team-skills", "~/old/opencode-skills/skills"],
    permissions: [
      { action: "external_directory", resource: "~/bank/*", effect: "allow" },
      { action: "skill", resource: "old-skill", effect: "allow" },
    ],
  };
  const next = buildNextConfig(config, "~/Documents/opencode-skills", ["archify", "movicom"]);
  assert.deepEqual(next.skills, ["./team-skills", "~/Documents/opencode-skills/skills"]);
  assert.deepEqual(next.permissions, [
    { action: "external_directory", resource: "~/bank/*", effect: "allow" },
    { action: "skill", resource: "*", effect: "deny" },
    { action: "skill", resource: "archify", effect: "allow" },
    { action: "skill", resource: "movicom", effect: "allow" },
  ]);
  assert.equal(next.model, "deepseek/deepseek-flash");
  assert.deepEqual([...activeFromConfig(next)], ["archify", "movicom"]);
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
  const nextConfig = buildNextConfig(parsed, "~/Documents/opencode-skills", ["archify"]);
  const updated = applyConfigEdits(original, nextConfig);
  assert.match(updated, /comentario importante/);
  assert.match(updated, /"model": "deepseek\/deepseek-flash"/);
  const reparsed = parseConfigText(updated);
  assert.deepEqual(reparsed.skills, ["~/Documents/opencode-skills/skills"]);
  assert.deepEqual(reparsed.permissions, [
    { action: "external_directory", resource: "~/foo/*", effect: "allow" },
    { action: "skill", resource: "*", effect: "deny" },
    { action: "skill", resource: "archify", effect: "allow" },
  ]);
  const second = applyConfigEdits(updated, buildNextConfig(reparsed, "~/Documents/opencode-skills", ["archify"]));
  assert.deepEqual(parseConfigText(second), reparsed);
});

test("invalid JSONC is rejected instead of overwritten", () => {
  assert.throws(() => parseConfigText("{ esto no es jsonc"), /JSONC válido/);
});
