import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const MAX_BYTES = 384 * 1024;
const KEEP_LINES = 1500;
const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const seenCalls = new Set();

function usageFile() {
  return path.join(os.homedir(), ".opencode-skills-bank", "usage", "events-plugin.jsonl");
}

function trimIfNeeded(file) {
  try {
    const stat = fs.statSync(file);
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean);
    const minTs = Date.now() - RETENTION_MS;
    const retained = lines.filter((line) => {
      try {
        const event = JSON.parse(line);
        const ts = Date.parse(event.ts);
        return Number.isFinite(ts) && ts >= minTs;
      } catch {
        return false;
      }
    });
    const trimmed = retained.slice(-KEEP_LINES);
    if (stat.size <= MAX_BYTES && trimmed.length === lines.length) return;
    fs.writeFileSync(file, trimmed.join("\n") + (trimmed.length ? "\n" : ""), "utf8");
  } catch {
    /* no-op */
  }
}

function appendEvent(event) {
  const file = usageFile();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(event) + "\n", "utf8");
    trimIfNeeded(file);
  } catch {
    /* nunca debe romper OpenCode por telemetría local */
  }
}

export default {
  id: "skills-bank-usage",
  async setup(ctx) {
    const project =
      ctx?.location?.project?.canonical || ctx?.location?.project?.directory || ctx?.location?.directory || "";
    const directory = ctx?.location?.directory || "";
    try {
      fs.mkdirSync(path.dirname(usageFile()), { recursive: true });
    } catch {
      /* ignore */
    }
    await ctx.tool.hook("execute.before", (event) => {
      try {
        if (!event || event.tool !== "skill") return;
        const skillId = event.input && (event.input.id || event.input.skillId || event.input.name);
        if (typeof skillId !== "string" || !skillId) return;
        const callId = typeof event.id === "string" ? event.id : "";
        if (callId) {
          const key = `${callId}|${skillId}`;
          if (seenCalls.has(key)) return;
          seenCalls.add(key);
          if (seenCalls.size > 4000) {
            const first = seenCalls.values().next().value;
            seenCalls.delete(first);
          }
        }
        appendEvent({
          ts: new Date().toISOString(),
          event: "skill_loaded",
          project,
          directory,
          sessionId: typeof event.sessionID === "string" ? event.sessionID : "",
          callId,
          skillId,
          trigger: "auto",
        });
      } catch {
        /* no-op */
      }
    });
  },
};
