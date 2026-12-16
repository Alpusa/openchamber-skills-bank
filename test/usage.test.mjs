import test from "node:test";
import assert from "node:assert/strict";
import { parseEventLines, dedupeEvents, aggregateUsage, sameProject } from "../src/domain/usage.js";
import {
  EXT_EVENTS_PATH,
  PLUGIN_EVENTS_PATH,
  BACKFILL_EVENTS_PATH,
  appendExtensionEvent,
  readUsageEvents,
} from "../src/application/usage-service.js";

function mockHost(files = {}) {
  const store = { ...files };
  return {
    store,
    async readFile(path) {
      if (!(path in store)) {
        const err = new Error("not found");
        err.code = "NOT_FOUND";
        throw err;
      }
      return { content: store[path] };
    },
    async writeFile(path, content) {
      store[path] = content;
      return { written: true };
    },
  };
}

test("parseEventLines ignores corrupt lines and dedupeEvents removes duplicate skill tool calls", () => {
  const text = [
    JSON.stringify({ ts: "2026-12-16T10:00:00.000Z", event: "skill_loaded", callId: "c1", skillId: "alpha", project: "C:/p" }),
    JSON.stringify({ ts: "2026-12-16T10:00:01.000Z", event: "skill_loaded", callId: "c1", skillId: "alpha", project: "C:/p" }),
    "{bad json",
    JSON.stringify({ ts: "2026-12-16T11:00:00.000Z", event: "skill_loaded", skillId: "beta", project: "C:/p", trigger: "manual" }),
  ].join("\n");
  const parsed = parseEventLines(text);
  assert.equal(parsed.length, 3);
  const events = dedupeEvents(parsed);
  assert.equal(events.length, 2);
});

test("aggregateUsage filters by project, range and computes ranking, trend and heatmap", () => {
  const now = Date.parse("2026-12-16T15:00:00");
  const events = [
    { ts: "2026-12-16T10:00:00", event: "skill_loaded", skillId: "alpha", project: "C:/proj/a", trigger: "auto" },
    { ts: "2026-12-15T10:00:00", event: "skill_loaded", skillId: "alpha", project: "C:/proj/a", trigger: "manual" },
    { ts: "2026-12-14T10:00:00", event: "skill_loaded", skillId: "beta", project: "C:/proj/b", trigger: "auto" },
    { ts: "2026-10-01T10:00:00", event: "skill_loaded", skillId: "alpha", project: "C:/proj/a", trigger: "auto" },
  ];
  const skillsById = { alpha: { bodyTokens: 100 }, beta: { bodyTokens: 50 } };
  const result = aggregateUsage(events, { skillsById, project: "C:/proj/a", scope: "project", rangeDays: 7, now });
  assert.equal(result.totalLoads, 2);
  assert.equal(result.autoCount, 1);
  assert.equal(result.manualCount, 1);
  assert.equal(result.ranking[0].id, "alpha");
  assert.equal(result.ranking[0].estTokens, 200);
  assert.equal(result.trend.reduce((sum, day) => sum + day.count, 0), 2);
  assert.equal(result.heatmap.flat().reduce((sum, cell) => sum + cell, 0), 2);

  const all = aggregateUsage(events, { skillsById, project: "C:/proj/a", scope: "all", rangeDays: 30, now });
  assert.equal(all.totalLoads, 3);
  assert.deepEqual(all.ranking.map((r) => r.id).sort(), ["alpha", "beta"]);
  assert.equal(sameProject("C:\\proj\\a\\", "c:/proj/a"), true);

  const slot = aggregateUsage(events, {
    skillsById,
    project: "C:/proj/a",
    scope: "project",
    rangeDays: 7,
    now,
    slot: { day: 2, hour: 10 }, // miércoles 10:00
  });
  assert.equal(slot.totalLoads, 1);
  assert.equal(slot.ranking[0].id, "alpha");

  const day = aggregateUsage(events, {
    skillsById,
    project: "C:/proj/a",
    scope: "project",
    rangeDays: 7,
    now,
    day: "2026-12-15",
  });
  assert.equal(day.totalLoads, 1);
  assert.equal(day.ranking[0].id, "alpha");
});

test("appendExtensionEvent persists trimmed events to the extension events file", async () => {
  const host = mockHost();
  const now = new Date().toISOString();
  await appendExtensionEvent(host, { ts: now, event: "skill_loaded", skillId: "alpha", project: "C:/p", trigger: "manual" });
  assert.match(host.store[EXT_EVENTS_PATH], /"skillId":"alpha"/);
  await appendExtensionEvent(host, { ts: now, event: "skill_loaded", skillId: "beta", project: "C:/p", trigger: "manual" });
  const read = await readUsageEvents(host);
  assert.deepEqual(read.events.map((e) => e.skillId), ["alpha", "beta"]);
  assert.deepEqual(read.errors, []);
});

test("readUsageEvents merges plugin, extension and backfill files", async () => {
  const host = mockHost({
    [EXT_EVENTS_PATH]: JSON.stringify({ ts: "2026-12-16T10:00:00.000Z", event: "skill_loaded", skillId: "manual-one", project: "C:/p", trigger: "manual" }) + "\n",
    [BACKFILL_EVENTS_PATH]: JSON.stringify({ ts: "2026-12-16T10:30:00.000Z", event: "skill_loaded", skillId: "backfill-one", project: "C:/p", trigger: "auto", backfilled: true }) + "\n",
    [PLUGIN_EVENTS_PATH]: JSON.stringify({ ts: "2026-12-16T11:00:00.000Z", event: "skill_loaded", skillId: "auto-one", project: "C:/p", trigger: "auto" }) + "\n",
  });
  const read = await readUsageEvents(host);
  assert.deepEqual(read.events.map((e) => e.skillId), ["manual-one", "backfill-one", "auto-one"]);
});
