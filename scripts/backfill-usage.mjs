#!/usr/bin/env node
/**
 * Importa el uso histórico de skills desde la base local de OpenCode
 * (sesiones V1 y V2) al almacén local de la extensión Skills Bank.
 *
 * Solo guarda metadatos: timestamp, proyecto, sesión, callId, skillId y trigger.
 * No lee ni escribe prompts ni contenido de conversaciones.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

function parseArgs(argv) {
  const args = { allSkills: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--all-skills") args.allSkills = true;
    else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--bank" || token === "--db" || token === "--out") {
      const value = argv[++i];
      if (!value) throw new Error(`Falta valor para ${token}`);
      args[token.slice(2)] = value;
    } else if (token === "--help" || token === "-h") {
      args.help = true;
    } else {
      throw new Error(`Argumento desconocido: ${token}`);
    }
  }
  return args;
}

function expandHome(value) {
  const raw = String(value || "").trim();
  if (raw === "~") return os.homedir();
  if (raw.startsWith("~/") || raw.startsWith("~\\")) return path.join(os.homedir(), raw.slice(2));
  return raw;
}

function opencodeDbPath() {
  if (process.env.OPENCODE_DB_PATH) return expandHome(process.env.OPENCODE_DB_PATH);
  const result = spawnSync("opencode", ["debug", "paths"], { encoding: "utf8", timeout: 10000 });
  if (result.status === 0 && result.stdout) {
    const match = /^db\s+(.+)$/m.exec(result.stdout);
    if (match) return match[1].trim();
  }
  return path.join(os.homedir(), ".local", "share", "opencode", "opencode.db");
}

function bankSkillIds(bankDir) {
  const skillsDir = path.join(bankDir, "skills");
  if (!fs.existsSync(skillsDir)) throw new Error(`No existe la carpeta de skills del banco: ${skillsDir}`);
  return new Set(
    fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  );
}

function usageHelp() {
  console.log(`Uso: node scripts/backfill-usage.mjs [opciones]

Opciones:
  --bank <ruta>     Ruta del banco (por defecto ~/Documents/opencode-skills)
  --db <ruta>       Ruta de opencode.db (por defecto la que reporta "opencode debug paths")
  --out <ruta>      Archivo de salida (por defecto ~/.opencode-skills-bank/usage/events-backfill.jsonl)
  --all-skills      Importa cualquier skill histórica, no solo las del banco actual
  --dry-run         Muestra el resumen sin escribir el archivo
  --help            Muestra esta ayuda
`);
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

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usageHelp();
    return;
  }
  const bankDir = expandHome(args.bank || path.join(os.homedir(), "Documents", "opencode-skills"));
  const dbPath = expandHome(args.db || opencodeDbPath());
  const outPath = expandHome(
    args.out || path.join(os.homedir(), ".opencode-skills-bank", "usage", "events-backfill.jsonl"),
  );
  if (!fs.existsSync(dbPath)) throw new Error(`No se encontró la base de OpenCode: ${dbPath}`);

  const allowed = args.allSkills ? null : bankSkillIds(bankDir);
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
  const top = [...bySkill.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);

  console.log(`Base OpenCode: ${dbPath}`);
  console.log(`Banco: ${bankDir}${allowed ? ` (${allowed.size} skills)` : " (sin filtro de banco)"}`);
  console.log(`Llamadas skill encontradas: ${scanned}; fuera del banco omitidas: ${skippedUnknown}`);
  console.log(`Eventos a importar: ${sorted.length}`);
  if (sorted.length) {
    console.log(`Rango: ${sorted[0].ts} → ${sorted[sorted.length - 1].ts}`);
    console.log("Top skills:");
    for (const [id, count] of top) console.log(`  ${String(count).padStart(5)}  ${id}`);
    console.log("Proyectos:");
    for (const [dir, count] of [...byProject.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
      console.log(`  ${String(count).padStart(5)}  ${dir}`);
    }
  }

  if (args.dryRun) {
    console.log("Dry-run: no se escribió ningún archivo.");
    return;
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const content = sorted.map((event) => JSON.stringify(event)).join("\n") + (sorted.length ? "\n" : "");
  fs.writeFileSync(outPath, content, "utf8");
  console.log(`Escrito: ${outPath}`);
}

try {
  main();
} catch (error) {
  console.error(`backfill-usage: ${error?.message || error}`);
  process.exitCode = 1;
}
