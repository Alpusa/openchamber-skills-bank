import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const SKILL_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PROJECT_SOURCES = [".claude/skills", ".agents/skills", ".opencode/skills"];
const SKIP_NAMES = new Set([".git", "node_modules", ".DS_Store", "Thumbs.db"]);

function expandHome(value) {
  const raw = String(value || "").trim();
  if (raw === "~") return process.env.USERPROFILE || process.env.HOME || raw;
  if (raw.startsWith("~/") || raw.startsWith("~\\")) {
    return path.join(process.env.USERPROFILE || process.env.HOME || "~", raw.slice(2));
  }
  return raw;
}

function estimateTokens(text) {
  return Math.max(1, Math.round(String(text || "").length / 4));
}

export function parseFrontmatterLite(raw) {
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

export function skillRecord(raw, id, source, displayPath) {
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

function scanSourceDirectory(sourceDir, sourceRel, map, unreadable) {
  if (!fs.existsSync(sourceDir)) return false;
  let entries;
  try {
    entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  } catch {
    unreadable.push({ source: sourceRel, reason: "sin acceso o ruta no encontrada" });
    return false;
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
  return true;
}

function extractConfiguredSkillSources(root) {
  const candidates = [path.join(root, ".opencode", "opencode.jsonc"), path.join(root, ".opencode", "opencode.json")];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) return [];
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const keyMatch = /"skills"\s*:\s*\[/.exec(text);
  if (!keyMatch) return [];
  let index = keyMatch.index + keyMatch[0].length;
  let depth = 1;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (; index < text.length; index++) {
    const ch = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  if (end < 0) return [];
  const content = text.slice(keyMatch.index + keyMatch[0].length, end);
  const values = [];
  const stringRe = /"((?:\\.|[^"\\])*)"/g;
  let match;
  while ((match = stringRe.exec(content))) {
    try {
      values.push(JSON.parse(`"${match[1]}"`));
    } catch {
      /* string inválido */
    }
  }
  return values;
}

export function scanProjectSkills(directory) {
  const map = new Map();
  const unreadable = [];
  const root = path.resolve(directory);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`No existe el directorio del proyecto: ${directory}`);
  }
  const scannedDirs = new Set();
  for (const sourceRel of PROJECT_SOURCES) {
    const sourceDir = path.join(root, sourceRel);
    if (scanSourceDirectory(sourceDir, sourceRel, map, unreadable)) {
      scannedDirs.add(path.resolve(sourceDir));
    }
  }

  for (const raw of extractConfiguredSkillSources(root)) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const normalized = raw.trim().replace(/\\/g, "/").replace(/\/+$/, "");
    if (!normalized || /^https?:\/\//i.test(normalized)) continue;
    if (normalized.endsWith("/opencode-skills/skills") || normalized === "opencode-skills/skills") continue;
    let sourceDir;
    if (normalized.startsWith("~/") || normalized.startsWith("~\\")) sourceDir = path.join(expandHome("~"), normalized.slice(2));
    else if (path.isAbsolute(normalized)) sourceDir = path.resolve(normalized);
    else sourceDir = path.resolve(root, normalized.replace(/^\.\//, ""));
    const resolved = path.resolve(sourceDir);
    if (scannedDirs.has(resolved)) continue;
    if (scanSourceDirectory(sourceDir, normalized, map, unreadable)) scannedDirs.add(resolved);
    else unreadable.push({ source: raw, reason: "sin acceso o ruta no encontrada" });
  }

  return {
    skills: [...map.values()].sort((a, b) => a.id.localeCompare(b.id)),
    unreadable,
  };
}

export function resolveSkillSource(directory, sourcePath) {
  const raw = String(sourcePath || "").trim();
  if (!raw) throw new Error("Indica una ruta de skill válida.");
  const expanded = expandHome(raw);
  let candidate;
  if (path.isAbsolute(expanded)) candidate = expanded;
  else if (path.isAbsolute(directory || "")) candidate = path.resolve(directory, expanded);
  else {
    throw new Error("Sin proyecto abierto indica una ruta absoluta o que empiece por ~/.");
  }
  if (!fs.existsSync(candidate)) throw new Error(`No existe la ruta: ${candidate}`);
  const lstat = fs.lstatSync(candidate);
  const isLink = lstat.isSymbolicLink();
  let stat;
  try {
    stat = fs.statSync(candidate);
  } catch {
    throw new Error(`No se puede leer la ruta: ${candidate}`);
  }
  let sourceDir;
  let flatFile = null;
  if (stat.isDirectory()) {
    sourceDir = candidate;
    if (!fs.existsSync(path.join(sourceDir, "SKILL.md"))) {
      throw new Error("La carpeta no contiene un archivo SKILL.md.");
    }
  } else if (stat.isFile() && candidate.toLowerCase().endsWith(".md")) {
    flatFile = candidate;
    sourceDir = path.dirname(candidate);
  } else {
    throw new Error("La ruta debe ser una carpeta de skill o un archivo SKILL.md / .md.");
  }
  const id = flatFile ? path.basename(flatFile, path.extname(flatFile)) : path.basename(sourceDir);
  return { candidate, sourceDir, flatFile, isLink, id };
}

function walkFiles(root, flatFile = null, prefix = "", depth = 0, acc = []) {
  if (flatFile) {
    const rel = "SKILL.md";
    acc.push({ rel, full: flatFile, size: fs.statSync(flatFile).size });
    return acc;
  }
  if (depth > 12) return acc;
  const entries = fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (!entry || SKIP_NAMES.has(entry.name)) continue;
    const full = path.join(root, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (stat.isDirectory()) walkFiles(full, null, rel, depth + 1, acc);
    else if (stat.isFile()) acc.push({ rel, full, size: stat.size });
  }
  return acc;
}

function treeSignature(root, flatFile = null) {
  const files = walkFiles(root, flatFile).sort((a, b) => a.rel.localeCompare(b.rel));
  const hash = crypto.createHash("sha256");
  let totalBytes = 0;
  for (const file of files) {
    const content = fs.readFileSync(file.full);
    const fileHash = crypto.createHash("sha256").update(content).digest("hex");
    hash.update(file.rel);
    hash.update("\0");
    hash.update(fileHash);
    hash.update("\n");
    totalBytes += file.size;
  }
  return { files, totalBytes, checksum: hash.digest("hex") };
}

function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function normalizePathCase(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function detectLicense(fm, sourceDir) {
  const declared = typeof fm.license === "string" && fm.license.trim() ? fm.license.trim() : "";
  let licenseFiles = [];
  try {
    licenseFiles = fs
      .readdirSync(sourceDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^(licen[cs]e|copying|notice|third[_-]?party[_-]?notices)(\.|$)/i.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    licenseFiles = [];
  }
  const license = declared || (licenseFiles.length ? `ver archivo de licencia incluido (${licenseFiles[0]})` : "unverified");
  return { license, licenseFiles };
}

export function inspectSkillImport({ directory = null, sourcePath, bankPath, id = null }) {
  const src = resolveSkillSource(directory, sourcePath);
  const requestedId = id && String(id).trim() ? String(id).trim() : src.id;
  if (!SKILL_ID_PATTERN.test(requestedId)) {
    throw new Error(
      `ID inválido «${requestedId}». Usa minúsculas, números y guiones (^[a-z0-9]+(-[a-z0-9]+)*$).`,
    );
  }
  const bankRoot = path.resolve(expandHome(bankPath));
  if (!fs.existsSync(bankRoot) || !fs.statSync(bankRoot).isDirectory()) {
    throw new Error(`No existe la carpeta del banco: ${bankRoot}`);
  }
  if (isInside(bankRoot, src.sourceDir)) {
    throw new Error("La skill ya está dentro del banco; no se puede importar sobre sí misma.");
  }
  const skillFile = src.flatFile || path.join(src.sourceDir, "SKILL.md");
  const raw = fs.readFileSync(skillFile, "utf8");
  const { fm } = parseFrontmatterLite(raw);
  const description = typeof fm.description === "string" ? fm.description : "";
  const name = typeof fm.name === "string" ? fm.name : requestedId;
  const { license, licenseFiles } = detectLicense(fm, src.sourceDir);
  const { files, totalBytes, checksum } = treeSignature(src.flatFile ? null : src.sourceDir, src.flatFile);
  const targetDir = path.join(bankRoot, "skills", requestedId);

  let canMove = true;
  let moveReason = "";
  const outsideProject = Boolean(directory && !isInside(directory, src.sourceDir));
  try {
    const rootPath = path.parse(src.sourceDir).root;
    const realSource = normalizePathCase(fs.realpathSync(src.sourceDir));
    const lexicalSource = normalizePathCase(src.sourceDir);
    if (src.isLink || realSource !== lexicalSource) {
      canMove = false;
      moveReason = "El origen es o pasa por un enlace/junction; solo se permite copiar.";
    } else if (normalizePathCase(src.sourceDir) === normalizePathCase(rootPath)) {
      canMove = false;
      moveReason = "No se puede mover una raíz de disco.";
    }
  } catch {
    canMove = false;
    moveReason = "No se pudo verificar la ruta real del origen; usa Solo copiar.";
  }

  return {
    ok: true,
    id: requestedId,
    suggestedId: src.id,
    name,
    description,
    descriptionTokens: estimateTokens(`${requestedId}\n${description}`),
    sourceInput: sourcePath,
    sourceDir: src.sourceDir,
    skillFile,
    flatFile: Boolean(src.flatFile),
    isLink: src.isLink,
    outsideProject,
    license,
    licenseFiles,
    filesCount: files.length,
    totalBytes,
    fileSample: files.slice(0, 20).map((file) => file.rel),
    checksum,
    targetPath: targetDir,
    targetExists: fs.existsSync(targetDir),
    canMove,
    moveReason,
    bankPath: bankRoot,
  };
}

function copyIntoStaging(src, stagingDir, flatFile) {
  fs.mkdirSync(stagingDir, { recursive: true });
  if (flatFile) {
    fs.copyFileSync(flatFile, path.join(stagingDir, "SKILL.md"));
    return;
  }
  fs.cpSync(src.sourceDir, stagingDir, {
    recursive: true,
    force: true,
    dereference: true,
    filter: (source) => {
      const name = path.basename(source);
      return !SKIP_NAMES.has(name);
    },
  });
}

export function importSkillToBank({
  directory = null,
  sourcePath,
  bankPath,
  id = null,
  mode = "copy",
  overwrite = false,
  backup = true,
}) {
  if (mode !== "copy" && mode !== "move") throw new Error("Modo de importación inválido.");
  const preview = inspectSkillImport({ directory, sourcePath, bankPath, id });
  if (mode === "move" && !preview.canMove) {
    throw new Error(preview.moveReason || "No se puede mover esta skill; usa Solo copiar.");
  }
  const src = resolveSkillSource(directory, sourcePath);
  const skillsDir = path.join(preview.bankPath, "skills");
  fs.mkdirSync(skillsDir, { recursive: true });
  const targetDir = preview.targetPath;

  let backupPath = null;
  if (fs.existsSync(targetDir)) {
    if (!overwrite) {
      return {
        ok: false,
        code: "conflict",
        id: preview.id,
        targetPath: targetDir,
        error: `Ya existe una skill «${preview.id}» en el banco.`,
      };
    }
    if (backup) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const backupsDir = path.join(preview.bankPath, ".backups");
      fs.mkdirSync(backupsDir, { recursive: true });
      backupPath = path.join(backupsDir, `${preview.id}-${stamp}`);
      fs.cpSync(targetDir, backupPath, { recursive: true, force: true });
    }
  }

  const stagingDir = path.join(skillsDir, `.import-${preview.id}-${process.pid}-${Date.now()}`);
  try {
    copyIntoStaging(src, stagingDir, src.flatFile);
    const copied = treeSignature(stagingDir);
    if (copied.checksum !== preview.checksum) {
      throw new Error("La verificación de integridad de la copia falló; no se modificó el banco.");
    }
    if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
    fs.renameSync(stagingDir, targetDir);
  } catch (error) {
    try {
      if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      /* limpieza best-effort */
    }
    throw error;
  }

  const removedSource = false;
  return {
    ok: true,
    id: preview.id,
    name: preview.name,
    description: preview.description,
    mode,
    pendingMove: mode === "move",
    targetPath: targetDir,
    backupPath,
    removedSource,
    filesCount: preview.filesCount,
    totalBytes: preview.totalBytes,
    checksum: preview.checksum,
    license: preview.license,
    licenseFiles: preview.licenseFiles,
    sourceInput: sourcePath,
    sourceDir: preview.sourceDir,
    overwritten: Boolean(backupPath) || overwrite,
  };
}

export function removeSkillSource({ directory = null, sourcePath, bankPath, expectedChecksum = null }) {
  const src = resolveSkillSource(directory, sourcePath);
  const bankRoot = path.resolve(expandHome(bankPath || "~/Documents/opencode-skills"));
  if (fs.existsSync(bankRoot) && isInside(bankRoot, src.sourceDir)) {
    throw new Error("El origen está dentro del banco; no se elimina.");
  }
  let realSource;
  try {
    realSource = normalizePathCase(fs.realpathSync(src.sourceDir));
  } catch {
    throw new Error("No se pudo verificar la ruta real del origen; no se elimina.");
  }
  if (src.isLink || realSource !== normalizePathCase(src.sourceDir)) {
    throw new Error("El origen es o pasa por un enlace/junction; no se elimina automáticamente.");
  }
  const rootPath = path.parse(src.sourceDir).root;
  if (normalizePathCase(src.sourceDir) === normalizePathCase(rootPath)) {
    throw new Error("No se puede eliminar una raíz de disco.");
  }
  const current = treeSignature(src.flatFile ? null : src.sourceDir, src.flatFile);
  if (expectedChecksum && current.checksum !== expectedChecksum) {
    throw new Error("El origen cambió después de la copia; no se eliminó. Revísalo y vuelve a importar si procede.");
  }
  if (src.flatFile) fs.unlinkSync(src.flatFile);
  else fs.rmSync(src.sourceDir, { recursive: true, force: true });
  return { ok: true, removedSource: true, checksum: current.checksum };
}

export function rollbackImportedSkill({ bankPath, id, backupPath = null }) {
  if (!SKILL_ID_PATTERN.test(String(id || ""))) throw new Error("ID de skill inválido para rollback.");
  const bankRoot = path.resolve(expandHome(bankPath || "~/Documents/opencode-skills"));
  const targetDir = path.join(bankRoot, "skills", id);
  if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
  let restored = false;
  if (backupPath) {
    const backupsRoot = path.join(bankRoot, ".backups");
    const resolvedBackup = path.resolve(expandHome(backupPath));
    if (!isInside(backupsRoot, resolvedBackup)) throw new Error("Ruta de backup inválida.");
    if (fs.existsSync(resolvedBackup)) {
      fs.cpSync(resolvedBackup, targetDir, { recursive: true, force: true });
      restored = true;
    }
  }
  return { ok: true, restored, targetPath: targetDir };
}
