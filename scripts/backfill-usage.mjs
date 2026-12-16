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

function resolveDbPath() {
  if (process.env.OPENCODE_DB_PATH) return expandHome(process.env.OPENCODE_DB_PATH);
  const result = spawnSync("opencode", ["debug", "paths"], { encoding: "utf8", timeout: 10000 });
  if (result.status === 0 && result.stdout) {
    const match = /^db\s+(.+)$/m.exec(result.stdout);
    if (match) return match[1].trim();
  }
  return defaultDbPath();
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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usageHelp();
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
  });

  console.log(`Base OpenCode: ${summary.dbPath}`);
  console.log(
    `Banco: ${summary.bankDir}${summary.allowedSkills !== null ? ` (${summary.allowedSkills} skills)` : " (sin filtro de banco)"}`,
  );
  console.log(`Llamadas skill encontradas: ${summary.scanned}; fuera del banco omitidas: ${summary.skipped}`);
  console.log(`Eventos a importar: ${summary.imported}`);
  if (summary.range) {
    console.log(`Rango: ${summary.range.from} → ${summary.range.to}`);
    console.log("Top skills:");
    for (const item of summary.topSkills) console.log(`  ${String(item.count).padStart(5)}  ${item.id}`);
    console.log("Proyectos:");
    for (const item of summary.projects.slice(0, 8)) console.log(`  ${String(item.count).padStart(5)}  ${item.project}`);
  }
  if (summary.dryRun) console.log("Dry-run: no se escribió ningún archivo.");
  else console.log(`Escrito: ${summary.outPath}`);
}

main().catch((error) => {
  console.error(`backfill-usage: ${error?.message || error}`);
  process.exitCode = 1;
});
