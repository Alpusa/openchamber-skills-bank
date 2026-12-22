import test from "node:test";
import assert from "node:assert/strict";
import { normalizePackageRecords, planApplyPackage, planRemovePackage } from "../src/domain/packages.js";

const bankIds = ["alpha", "beta", "gamma", "delta"];

test("removing an add-mode package deactivates only newly linked skills and preserves baseline", () => {
  const first = planApplyPackage({
    appliedPackages: {},
    name: "pkg-one",
    mode: "add",
    ids: ["beta", "gamma"],
    bankIds,
    activeIds: new Set(["alpha", "external-managed"]),
    now: "2026-12-22T10:00:00.000Z",
  });
  assert.deepEqual([...first.nextActive].sort(), ["alpha", "beta", "external-managed", "gamma"]);
  assert.deepEqual(first.nextApplied["pkg-one"].beforeActive, ["alpha"]);

  const removed = planRemovePackage({
    name: "pkg-one",
    appliedPackages: first.nextApplied,
    activeIds: first.nextActive,
    bankIds,
  });
  assert.deepEqual([...removed.nextActive].sort(), ["alpha", "external-managed"]);
  assert.deepEqual(removed.deactivated.sort(), ["beta", "gamma"]);
  assert.deepEqual(removed.preserved, ["alpha"]);
  assert.deepEqual(removed.nextApplied, {});
});

test("removing a replace-mode package restores pre-existing skills and keeps manual/extras", () => {
  const applied = planApplyPackage({
    appliedPackages: {},
    name: "pkg-replace",
    mode: "replace",
    ids: ["beta"],
    bankIds,
    activeIds: new Set(["alpha", "external-managed"]),
    now: "2026-12-22T10:00:00.000Z",
  });
  assert.deepEqual([...applied.nextActive].sort(), ["beta", "external-managed"]);
  assert.deepEqual(applied.nextApplied["pkg-replace"].beforeActive, ["alpha"]);

  // El usuario activa manualmente otra skill después de aplicar el paquete.
  const activeLater = new Set([...applied.nextActive, "delta"]);
  const removed = planRemovePackage({
    name: "pkg-replace",
    appliedPackages: applied.nextApplied,
    activeIds: activeLater,
    bankIds,
  });
  assert.deepEqual([...removed.nextActive].sort(), ["alpha", "delta", "external-managed"]);
  assert.deepEqual(removed.deactivated, ["beta"]);
  assert.deepEqual(removed.restored, ["alpha"]);
  assert.deepEqual(removed.preserved, ["alpha"]);
});

test("overlapping applied packages keep skills still linked to another package", () => {
  const first = planApplyPackage({
    appliedPackages: {},
    name: "pkg-a",
    mode: "add",
    ids: ["beta", "gamma"],
    bankIds,
    activeIds: new Set(["alpha"]),
  });
  const second = planApplyPackage({
    appliedPackages: first.nextApplied,
    name: "pkg-b",
    mode: "add",
    ids: ["gamma", "delta"],
    bankIds,
    activeIds: first.nextActive,
  });
  const removed = planRemovePackage({
    name: "pkg-a",
    appliedPackages: second.nextApplied,
    activeIds: second.nextActive,
    bankIds,
  });
  assert.deepEqual([...removed.nextActive].sort(), ["alpha", "delta", "gamma"]);
  assert.deepEqual(removed.deactivated, ["beta"]);
  assert.deepEqual(removed.preserved, ["alpha"]);
  assert.ok(removed.nextApplied["pkg-b"]);
  assert.equal(removed.nextApplied["pkg-a"], undefined);
});

test("normalizePackageRecords drops malformed records and deduplicates ids", () => {
  const normalized = normalizePackageRecords({
    good: { mode: "replace", ids: ["alpha", "alpha", 3], beforeActive: ["beta"], appliedAt: 123 },
    bad: { ids: [] },
    alsoBad: null,
  });
  assert.deepEqual(normalized, {
    good: { mode: "replace", ids: ["alpha"], beforeActive: ["beta"], appliedAt: "" },
  });
  assert.deepEqual(normalizePackageRecords(null), {});
});
