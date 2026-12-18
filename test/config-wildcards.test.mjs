import test from "node:test";
import assert from "node:assert/strict";
import { skillEffect } from "../src/domain/config.js";

test("skillEffect evaluates canonical skill.use policies and legacy formats in order", () => {
  const canonical = {
    policies: [
      { action: "skill.use", resource: "*", effect: "deny" },
      { action: "skill.use", resource: "archify", effect: "allow" },
    ],
  };
  assert.equal(skillEffect(canonical, "archify"), "allow");
  assert.equal(skillEffect(canonical, "movicom"), "deny");

  const experimental = {
    experimental: {
      policies: [
        { action: "skill.use", resource: "archify", effect: "allow" },
        { action: "skill.use", resource: "movicom", effect: "deny" },
      ],
    },
  };
  assert.equal(skillEffect(experimental, "archify"), "allow");
  assert.equal(skillEffect(experimental, "movicom"), "deny");
  assert.equal(skillEffect(experimental, "local-gamma"), null);
  assert.equal(skillEffect({}, "anything"), null);

  const legacy = {
    permissions: [
      { action: "skill", resource: "*", effect: "deny" },
      { action: "skill", resource: "archify", effect: "allow" },
    ],
  };
  assert.equal(skillEffect(legacy, "archify"), "allow");
  assert.equal(skillEffect(legacy, "movicom"), "deny");

  const glob = {
    policies: [
      { action: "skill.use", resource: "*", effect: "deny" },
      { action: "skill.use", resource: "flutter-*", effect: "allow" },
      { action: "skill.use", resource: "flutter-code-?uditor", effect: "deny" },
    ],
  };
  assert.equal(skillEffect(glob, "flutter-code-auditor"), "deny");
  assert.equal(skillEffect(glob, "flutter-layout"), "allow");
  assert.equal(skillEffect(glob, "archify"), "deny");
});
