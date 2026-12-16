import test from "node:test";
import assert from "node:assert/strict";
import { skillEffect } from "../src/domain/config.js";

test("skillEffect evaluates ordered wildcard and per-ID rules", () => {
  const legacy = {
    permissions: [
      { action: "skill", resource: "*", effect: "deny" },
      { action: "skill", resource: "archify", effect: "allow" },
    ],
  };
  assert.equal(skillEffect(legacy, "archify"), "allow");
  assert.equal(skillEffect(legacy, "movicom"), "deny");

  const native = {
    permissions: [
      { action: "skill", resource: "archify", effect: "allow" },
      { action: "skill", resource: "movicom", effect: "deny" },
    ],
  };
  assert.equal(skillEffect(native, "archify"), "allow");
  assert.equal(skillEffect(native, "movicom"), "deny");
  assert.equal(skillEffect(native, "local-gamma"), null);
  assert.equal(skillEffect({}, "anything"), null);

  const glob = {
    permissions: [
      { action: "skill", resource: "*", effect: "deny" },
      { action: "skill", resource: "flutter-*", effect: "allow" },
    ],
  };
  assert.equal(skillEffect(glob, "flutter-code-auditor"), "allow");
  assert.equal(skillEffect(glob, "archify"), "deny");
});
