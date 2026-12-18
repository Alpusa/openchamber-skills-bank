import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultDbPath, expandHome, runBackfill } from "../scripts/backfill-core.mjs";
import {
  importSkillToBank,
  inspectSkillImport,
  removeSkillSource,
  rollbackImportedSkill,
  scanProjectSkills,
} from "./skill-io.mjs";

const HOST = "127.0.0.1";
const PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT || 0);
const TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || "";
const DEFAULT_BANK = "~/Documents/opencode-skills";
const ALLOWED_BANK_ROOTS = ["~/Documents/opencode-skills", "~/opencode-skills"];
const BACKFILL_OUT_PATH = "~/.opencode-skills-bank/usage/events-backfill.jsonl";

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 100_000) {
        reject(new Error("Cuerpo demasiado grande"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  const raw = await readBody(req);
  return raw ? JSON.parse(raw) : {};
}

function normalizeForCompare(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function isExistingDirectory(value) {
  try {
    return fs.statSync(value).isDirectory();
  } catch {
    return false;
  }
}

function createValidators(allowedBankRoots = null) {
  const roots = (Array.isArray(allowedBankRoots) && allowedBankRoots.length ? allowedBankRoots : ALLOWED_BANK_ROOTS).map(
    (root) => path.resolve(expandHome(root)),
  );

  function resolveBankPath(raw) {
    const expanded = expandHome(raw || DEFAULT_BANK);
    if (!expanded) throw new Error("Falta la ruta del banco.");
    const resolved = path.resolve(expanded);
    const normalized = normalizeForCompare(resolved);
    if (!roots.some((root) => normalizeForCompare(root) === normalized)) {
      throw new Error("Ruta de banco no permitida para el servicio local.");
    }
    if (!isExistingDirectory(resolved)) throw new Error(`No existe la carpeta del banco: ${resolved}`);
    return resolved;
  }

  function resolveOptionalDirectory(raw) {
    if (raw === null || raw === undefined || raw === "") return null;
    const expanded = expandHome(raw);
    if (!expanded || !path.isAbsolute(expanded)) throw new Error("El directorio del proyecto debe ser una ruta absoluta.");
    const resolved = path.resolve(expanded);
    if (!isExistingDirectory(resolved)) throw new Error(`No existe el directorio del proyecto: ${resolved}`);
    return resolved;
  }

  function resolveProjectDirectory(raw) {
    const directory = resolveOptionalDirectory(raw);
    if (!directory) throw new Error("Falta directory");
    return directory;
  }

  return { resolveBankPath, resolveOptionalDirectory, resolveProjectDirectory };
}

export function createServiceServer(options = {}) {
  const token = options.token !== undefined ? options.token : TOKEN;
  const validators = createValidators(options.allowedBankRoots);
  const defaultUsageOut = path.resolve(expandHome(BACKFILL_OUT_PATH));

  return http.createServer(async (req, res) => {
    try {
      const auth = req.headers.authorization || "";
      // Sin token configurado el servicio queda inaccesible (fail-closed).
      if (!token || auth !== `Bearer ${token}`) return json(res, 401, { ok: false, error: "unauthorized" });
      const url = new URL(req.url, "http://127.0.0.1");
      if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { ok: true });

      if (req.method === "POST" && url.pathname === "/project-skills") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inválido" });
        }
        try {
          const directory = validators.resolveProjectDirectory(payload.directory);
          const result = scanProjectSkills(directory);
          return json(res, 200, { ok: true, ...result });
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }

      if (req.method === "POST" && url.pathname === "/inspect-skill") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inválido" });
        }
        try {
          const preview = inspectSkillImport({
            directory: validators.resolveOptionalDirectory(payload.directory),
            sourcePath: payload.sourcePath,
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id || null,
          });
          return json(res, 200, preview);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }

      if (req.method === "POST" && url.pathname === "/import-skill") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inválido" });
        }
        try {
          const result = importSkillToBank({
            directory: validators.resolveOptionalDirectory(payload.directory),
            sourcePath: payload.sourcePath,
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id || null,
            mode: payload.mode === "move" ? "move" : "copy",
            overwrite: Boolean(payload.overwrite),
            backup: payload.backup !== false,
          });
          return json(res, result.ok ? 200 : 409, result);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }

      if (req.method === "POST" && url.pathname === "/finalize-skill-move") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inválido" });
        }
        try {
          const result = removeSkillSource({
            directory: validators.resolveOptionalDirectory(payload.directory),
            sourcePath: payload.sourcePath,
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id || null,
            expectedChecksum: payload.expectedChecksum || null,
          });
          return json(res, 200, result);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }

      if (req.method === "POST" && url.pathname === "/rollback-skill-import") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inválido" });
        }
        try {
          const result = rollbackImportedSkill({
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id,
            backupPath: payload.backupPath || null,
          });
          return json(res, 200, result);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }

      if (req.method === "POST" && url.pathname === "/backfill") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inválido" });
        }
        try {
          const bankDir = validators.resolveBankPath(payload.bankPath);
          const dbPath = expandHome(payload.dbPath || defaultDbPath());
          if (payload.dbPath && normalizeForCompare(dbPath) !== normalizeForCompare(defaultDbPath())) {
            throw new Error("dbPath no permitido para el servicio local.");
          }
          const outPath = expandHome(payload.outPath || BACKFILL_OUT_PATH);
          if (normalizeForCompare(outPath) !== normalizeForCompare(defaultUsageOut)) {
            throw new Error("outPath no permitido para el servicio local.");
          }
          const summary = await runBackfill({
            bankDir,
            dbPath: defaultDbPath(),
            outPath: defaultUsageOut,
            allSkills: Boolean(payload.allSkills),
            dryRun: Boolean(payload.dryRun),
          });
          return json(res, 200, { ok: true, ...summary });
        } catch (error) {
          const message = error?.message || String(error);
          const notFoundDb = /No se encontró la base de OpenCode|OpenCode database not found/.test(message);
          return json(res, notFoundDb ? 500 : 400, { ok: false, error: message });
        }
      }

      return json(res, 404, { ok: false, error: "not found" });
    } catch (error) {
      return json(res, 500, { ok: false, error: error?.message || String(error) });
    }
  });
}

function isDirectRun() {
  try {
    const entry = process.argv[1] ? path.resolve(process.argv[1]) : "";
    return Boolean(entry) && normalizeForCompare(entry) === normalizeForCompare(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  const server = createServiceServer();
  server.listen(PORT, HOST, () => {
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : PORT;
    console.log(`skills-bank service listening on http://${HOST}:${port}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
