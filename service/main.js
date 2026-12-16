import http from "node:http";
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

const server = http.createServer(async (req, res) => {
  try {
    const auth = req.headers.authorization || "";
    if (TOKEN && auth !== `Bearer ${TOKEN}`) return json(res, 401, { ok: false, error: "unauthorized" });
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
        const directory = expandHome(payload.directory || "");
        if (!directory) return json(res, 400, { ok: false, error: "Falta directory" });
        const result = scanProjectSkills(directory);
        return json(res, 200, { ok: true, ...result });
      } catch (error) {
        return json(res, 500, { ok: false, error: error?.message || String(error) });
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
          directory: payload.directory || null,
          sourcePath: payload.sourcePath,
          bankPath: expandHome(payload.bankPath || "~/Documents/opencode-skills"),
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
          directory: payload.directory || null,
          sourcePath: payload.sourcePath,
          bankPath: expandHome(payload.bankPath || "~/Documents/opencode-skills"),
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
          directory: payload.directory || null,
          sourcePath: payload.sourcePath,
          bankPath: expandHome(payload.bankPath || "~/Documents/opencode-skills"),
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
          bankPath: expandHome(payload.bankPath || "~/Documents/opencode-skills"),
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
      const bankDir = expandHome(payload.bankPath || "~/Documents/opencode-skills");
      const dbPath = expandHome(payload.dbPath || defaultDbPath());
      const outPath = expandHome(payload.outPath || "~/.opencode-skills-bank/usage/events-backfill.jsonl");
      try {
        const summary = await runBackfill({
          bankDir,
          dbPath,
          outPath,
          allSkills: Boolean(payload.allSkills),
          dryRun: Boolean(payload.dryRun),
        });
        return json(res, 200, { ok: true, ...summary });
      } catch (error) {
        return json(res, 500, { ok: false, error: error?.message || String(error) });
      }
    }

    return json(res, 404, { ok: false, error: "not found" });
  } catch (error) {
    return json(res, 500, { ok: false, error: error?.message || String(error) });
  }
});

server.listen(PORT, HOST, () => {
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : PORT;
  console.log(`skills-bank service listening on http://${HOST}:${port}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
