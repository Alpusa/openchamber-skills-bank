#!/usr/bin/env node
/**
 * Importa el uso histórico de skills desde la base local de OpenCode
 * al almacén local de la extensión Skills Bank.
 *
 * Solo guarda metadatos: timestamp, proyecto, sesión, callId, skillId y trigger.
 * No lee ni escribe prompts ni contenido de conversaciones.
 */
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { defaultDbPath, expandHome, runBackfill } from "./backfill-core.mjs";

const MESSAGES = {
  es: {
    missingValue: "Falta valor para {flag}",
    unknownArg: "Argumento desconocido: {arg}",
    invalidLang: "Idioma no soportado: {lang} (usa es o en)",
    help: `Uso: node scripts/backfill-usage.mjs [opciones]

Opciones:
  --bank <ruta>     Ruta del banco (por defecto ~/Documents/opencode-skills)
  --db <ruta>       Ruta de opencode.db (por defecto la que reporta "opencode debug paths")
  --out <ruta>      Archivo de salida (por defecto ~/.opencode-skills-bank/usage/events-backfill.jsonl)
  --all-skills      Importa cualquier skill histórica, no solo las del banco actual
  --dry-run         Muestra el resumen sin escribir el archivo
  --lang <es|en>    Idioma de la salida y ayuda (por defecto es; env SKILLS_BANK_LANG)
  --help            Muestra esta ayuda
`,
    db: "Base OpenCode: {path}",
    bank: "Banco: {path}",
    bankFiltered: " ({count} skills)",
    bankAll: " (sin filtro de banco)",
    scanned: "Llamadas skill encontradas: {scanned}; fuera del banco omitidas: {skipped}",
    imported: "Eventos a importar: {imported}",
    range: "Rango: {from} → {to}",
    topSkills: "Top skills:",
    projects: "Proyectos:",
    dryRun: "Dry-run: no se escribió ningún archivo.",
    written: "Escrito: {path}",
  },
  en: {
    missingValue: "Missing value for {flag}",
    unknownArg: "Unknown argument: {arg}",
    invalidLang: "Unsupported language: {lang} (use es or en)",
    help: `Usage: node scripts/backfill-usage.mjs [options]

Options:
  --bank <path>     Bank path (default ~/Documents/opencode-skills)
  --db <path>       opencode.db path (default reported by "opencode debug paths")
  --out <path>      Output file (default ~/.opencode-skills-bank/usage/events-backfill.jsonl)
  --all-skills      Import any historical skill, not only current bank skills
  --dry-run         Show the summary without writing the file
  --lang <es|en>    Output/help language (default es; env SKILLS_BANK_LANG)
  --help            Show this help
`,
    db: "OpenCode database: {path}",
    bank: "Bank: {path}",
    bankFiltered: " ({count} skills)",
    bankAll: " (no bank filter)",
    scanned: "Skill calls found: {scanned}; skipped outside bank: {skipped}",
    imported: "Events to import: {imported}",
    range: "Range: {from} → {to}",
    topSkills: "Top skills:",
    projects: "Projects:",
    dryRun: "Dry-run: no file was written.",
    written: "Written: {path}",
  },
};

let activeLang = "es";

function defaultLang(env = process.env) {
  const raw = String(env.SKILLS_BANK_LANG || "").trim().toLowerCase();
  return raw === "en" ? "en" : "es";
}

function tr(lang, key, vars = {}) {
  const template = MESSAGES[lang]?.[key] ?? MESSAGES.es[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

function parseArgs(argv) {
  const args = { allSkills: false, dryRun: false, lang: defaultLang() };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--all-skills") args.allSkills = true;
    else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--lang") {
      const value = String(argv[++i] || "").trim().toLowerCase();
      if (value !== "es" && value !== "en") throw new Error(tr(args.lang, "invalidLang", { lang: value || "?" }));
      args.lang = value;
    } else if (token === "--bank" || token === "--db" || token === "--out") {
      const value = argv[++i];
      if (!value) throw new Error(tr(args.lang, "missingValue", { flag: token }));
      args[token.slice(2)] = value;
    } else if (token === "--help" || token === "-h") {
      args.help = true;
    } else {
      throw new Error(tr(args.lang, "unknownArg", { arg: token }));
    }
  }
  return args;
}

function resolveDbPath() {
  if (process.env.OPENCODE_DB_PATH) return expandHome(process.env.OPENCODE_DB_PATH);
  const result = spawnSync("opencode", ["debug", "paths"], { encoding: "utf8", timeout: 10000 });
  if (result.status === 0 && result.stdout) {
    const match = /^db\s+(.+)$/m.exec(result.stdout);
    if (match) return match[1].trim();
  }
  return defaultDbPath();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  activeLang = args.lang;
  if (args.help) {
    console.log(tr(args.lang, "help"));
    return;
  }
  const bankDir = expandHome(args.bank || path.join(os.homedir(), "Documents", "opencode-skills"));
  const dbPath = expandHome(args.db || resolveDbPath());
  const outPath = expandHome(
    args.out || path.join(os.homedir(), ".opencode-skills-bank", "usage", "events-backfill.jsonl"),
  );
  const summary = await runBackfill({
    bankDir,
    dbPath,
    outPath,
    allSkills: args.allSkills,
    dryRun: args.dryRun,
    lang: args.lang,
  });

  console.log(tr(args.lang, "db", { path: summary.dbPath }));
  console.log(
    tr(args.lang, "bank", { path: summary.bankDir }) +
      (summary.allowedSkills !== null
        ? tr(args.lang, "bankFiltered", { count: summary.allowedSkills })
        : tr(args.lang, "bankAll")),
  );
  console.log(tr(args.lang, "scanned", { scanned: summary.scanned, skipped: summary.skipped }));
  console.log(tr(args.lang, "imported", { imported: summary.imported }));
  if (summary.range) {
    console.log(tr(args.lang, "range", { from: summary.range.from, to: summary.range.to }));
    console.log(tr(args.lang, "topSkills"));
    for (const item of summary.topSkills) console.log(`  ${String(item.count).padStart(5)}  ${item.id}`);
    console.log(tr(args.lang, "projects"));
    for (const item of summary.projects.slice(0, 8)) console.log(`  ${String(item.count).padStart(5)}  ${item.project}`);
  }
  if (summary.dryRun) console.log(tr(args.lang, "dryRun"));
  else console.log(tr(args.lang, "written", { path: summary.outPath }));
}

main().catch((error) => {
  console.error(`backfill-usage: ${error?.message || error}`);
  process.exitCode = 1;
});
