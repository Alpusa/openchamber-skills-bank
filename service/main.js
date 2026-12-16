import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { defaultDbPath, expandHome, runBackfill } from "../scripts/backfill-core.mjs";

const HOST = "127.0.0.1";
const PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT || 0);
const TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || "";
const PROJECT_SOURCES = [".claude/skills", ".agents/skills", ".opencode/skills"];

function estimateTokens(text) {
  return Math.max(1, Math.round(String(text || "").length / 4));
}

function parseFrontmatterLite(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { fm: {}, body: raw };
  const fm = {};
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value === ">" || value === ">-" || value === "|" || value === "|-") {
      const parts = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (!/^\s+/.test(lines[j])) break;
        parts.push(lines[j].trim());
        i = j;
      }
      value = parts.join(" ").trim();
    } else if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    fm[kv[1]] = value;
  }
  return { fm, body: raw.slice(match[0].length) };
}

function skillRecord(raw, id, source, displayPath) {
  const { fm, body } = parseFrontmatterLite(raw);
  const description = typeof fm.description === "string" ? fm.description : "";
  const name = typeof fm.name === "string" ? fm.name : id;
  return {
    id,
    name,
    description,
    descriptionTokens: estimateTokens(`${id}\n${description}`),
    bodyTokens: estimateTokens(body),
    source,
    path: displayPath,
    broken: description.length > 1024 || !description,
    missingDescription: !description,
  };
}

function scanProjectSkills(directory) {
  const map = new Map();
  const unreadable = [];
  const root = path.resolve(directory);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`No existe el directorio del proyecto: ${directory}`);
  }
  for (const sourceRel of PROJECT_SOURCES) {
    const sourceDir = path.join(root, sourceRel);
    if (!fs.existsSync(sourceDir)) continue;
    let entries;
    try {
      entries = fs.readdirSync(sourceDir, { withFileTypes: true });
    } catch {
      unreadable.push({ source: sourceRel, reason: "sin acceso o ruta no encontrada" });
      continue;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry || entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const fullPath = path.join(sourceDir, entry.name);
      let isDirectory = entry.isDirectory();
      let isFile = entry.isFile();
      try {
        const stat = fs.statSync(fullPath);
        isDirectory = stat.isDirectory();
        isFile = stat.isFile();
      } catch {
        continue;
      }
      if (isDirectory) {
        const skillFile = path.join(fullPath, "SKILL.md");
        try {
          const raw = fs.readFileSync(skillFile, "utf8");
          map.set(entry.name, skillRecord(raw, entry.name, sourceRel, `${sourceRel}/${entry.name}/SKILL.md`));
        } catch {
          /* directorio sin SKILL.md o no legible */
        }
      } else if (isFile && entry.name.toLowerCase().endsWith(".md") && entry.name.toLowerCase() !== "skill.md") {
        try {
          const raw = fs.readFileSync(fullPath, "utf8");
          const id = entry.name.replace(/\.md$/i, "");
          map.set(id, skillRecord(raw, id, sourceRel, `${sourceRel}/${entry.name}`));
        } catch {
          /* archivo no legible */
        }
      }
    }
  }
  return {
    skills: [...map.values()].sort((a, b) => a.id.localeCompare(b.id)),
    unreadable,
  };
}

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

const server = http.createServer(async (req, res) => {
  try {
    const auth = req.headers.authorization || "";
    if (TOKEN && auth !== `Bearer ${TOKEN}`) return json(res, 401, { ok: false, error: "unauthorized" });
    const url = new URL(req.url, "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { ok: true });
    if (req.method === "POST" && url.pathname === "/project-skills") {
      let payload = {};
      try {
        const raw = await readBody(req);
        payload = raw ? JSON.parse(raw) : {};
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
    if (req.method === "POST" && url.pathname === "/backfill") {
      let payload = {};
      try {
        const raw = await readBody(req);
        payload = raw ? JSON.parse(raw) : {};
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
