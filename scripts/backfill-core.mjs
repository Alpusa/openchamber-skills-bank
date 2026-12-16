import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function expandHome(value) {
  const raw = String(value || "").trim();
  if (raw === "~") return os.homedir();
  if (raw.startsWith("~/") || raw.startsWith("~\\")) return path.join(os.homedir(), raw.slice(2));
  return raw;
}

export function defaultDbPath() {
  if (process.env.OPENCODE_DB_PATH) return expandHome(process.env.OPENCODE_DB_PATH);
  return path.join(os.homedir(), ".local", "share", "opencode", "opencode.db");
}

function message(lang, es, en) {
  return lang === "en" ? en : es;
}

function bankSkillIds(bankDir, lang = "es") {
  const skillsDir = path.join(bankDir, "skills");
  if (!fs.existsSync(skillsDir)) {
    throw new Error(message(lang, `No existe la carpeta de skills del banco: ${skillsDir}`, `Bank skills folder does not exist: ${skillsDir}`));
  }
  return new Set(
    fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  );
}

function parseToolData(raw) {
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const toolName = data.tool || data.name;
    if (toolName !== "skill") return null;
    const input = data.state?.input || data.input || {};
    const skillId = input.id || input.name || input.skillId;
    if (typeof skillId !== "string" || !skillId) return null;
    const callId = data.callID || data.id || "";
    return { skillId, callId };
  } catch {
    return null;
  }
}

export async function runBackfill(options = {}) {
  const bankDir = expandHome(options.bankDir || path.join(os.homedir(), "Documents", "opencode-skills"));
  const dbPath = expandHome(options.dbPath || defaultDbPath());
  const outPath = expandHome(
    options.outPath || path.join(os.homedir(), ".opencode-skills-bank", "usage", "events-backfill.jsonl"),
  );
  const lang = options.lang === "en" ? "en" : "es";
  if (!fs.existsSync(dbPath)) {
    throw new Error(message(lang, `No se encontró la base de OpenCode: ${dbPath}`, `OpenCode database not found: ${dbPath}`));
  }

  const allowed = options.allSkills ? null : bankSkillIds(bankDir, lang);
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const events = new Map();
  let scanned = 0;
  let skippedUnknown = 0;

  function addEvent(row, parsed, source) {
    if (!parsed) return;
    scanned += 1;
    if (allowed && !allowed.has(parsed.skillId)) {
      skippedUnknown += 1;
      return;
    }
    const ts = Number(row.time_created) || Date.parse(row.time_created) || Date.now();
    const callId = parsed.callId || row.call_id || row.id || "";
    const key = `${callId}|${parsed.skillId}|${row.session_id || ""}`;
    if (events.has(key)) return;
    events.set(key, {
      ts: new Date(ts).toISOString(),
      event: "skill_loaded",
      project: row.directory || "",
      directory: row.directory || "",
      sessionId: row.session_id || "",
      callId,
      skillId: parsed.skillId,
      trigger: "auto",
      backfilled: true,
      source,
    });
  }

  try {
    const v1 = db.prepare(
      `SELECT p.id, p.message_id, p.session_id, p.time_created, p.data,
              COALESCE(sv.directory, s.directory, '') AS directory
       FROM part p
       LEFT JOIN session s ON s.id = p.session_id
       LEFT JOIN session_v2 sv ON sv.id = p.session_id
       WHERE p.data LIKE '%"tool":"skill"%'`,
    );
    for (const row of v1.iterate()) addEvent(row, parseToolData(row.data), "backfill-v1");

    const v2 = db.prepare(
      `SELECT sp.call_id, sp.message_id, sp.session_id, sp.time_created, sp.data,
              COALESCE(sv.directory, s.directory, '') AS directory
       FROM session_part sp
       LEFT JOIN session_v2 sv ON sv.id = sp.session_id
       LEFT JOIN session s ON s.id = sp.session_id
       WHERE sp.type = 'tool' AND sp.data LIKE '%"name":"skill"%'`,
    );
    for (const row of v2.iterate()) addEvent(row, parseToolData(row.data), "backfill-v2");
  } finally {
    db.close();
  }

  const sorted = [...events.values()].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const bySkill = new Map();
  const byProject = new Map();
  for (const event of sorted) {
    bySkill.set(event.skillId, (bySkill.get(event.skillId) || 0) + 1);
    byProject.set(event.project || "(sin proyecto)", (byProject.get(event.project || "(sin proyecto)") || 0) + 1);
  }
  const topSkills = [...bySkill.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([id, count]) => ({ id, count }));
  const projects = [...byProject.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([project, count]) => ({ project, count }));

  const summary = {
    dbPath,
    bankDir,
    allowedSkills: allowed ? allowed.size : null,
    scanned,
    skipped: skippedUnknown,
    imported: sorted.length,
    range: sorted.length ? { from: sorted[0].ts, to: sorted[sorted.length - 1].ts } : null,
    topSkills,
    projects,
    outPath,
    written: false,
    dryRun: Boolean(options.dryRun),
  };

  if (!options.dryRun) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const content = sorted.map((event) => JSON.stringify(event)).join("\n") + (sorted.length ? "\n" : "");
    fs.writeFileSync(outPath, content, "utf8");
    summary.written = true;
  }
  return summary;
}
