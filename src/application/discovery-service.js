import { splitFrontmatter, tokens } from "../domain/skills.js";

const DEFAULT_SOURCES = [".claude/skills", ".agents/skills", ".opencode/skills"];

function skillFromContent(raw, id, source, path) {
  const { fm, body } = splitFrontmatter(raw);
  const description = typeof fm.description === "string" ? fm.description : "";
  const name = typeof fm.name === "string" ? fm.name : id;
  return {
    id,
    name,
    description,
    descriptionTokens: tokens(`${id}\n${description}`),
    bodyTokens: tokens(body),
    source,
    path,
    broken: description.length > 1024 || !description,
    missingDescription: !description,
  };
}

async function scanSource(host, sourcePath, sourceLabel, map) {
  let entries;
  try {
    const result = await host.listDir(sourcePath);
    entries = Array.isArray(result?.entries) ? result.entries : [];
  } catch {
    return false;
  }
  for (const entry of entries) {
    if (!entry || typeof entry.name !== "string") continue;
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    if (entry.kind === "directory") {
      const filePath = `${sourcePath}/${entry.name}/SKILL.md`;
      try {
        const { content } = await host.readFile(filePath);
        map.set(entry.name, skillFromContent(content, entry.name, sourceLabel, filePath));
      } catch {
        /* directorio sin SKILL.md o no legible */
      }
    } else if (entry.kind === "file" && entry.name.toLowerCase().endsWith(".md")) {
      if (entry.name.toLowerCase() === "skill.md") continue;
      const id = entry.name.replace(/\.md$/i, "");
      try {
        const { content } = await host.readFile(`${sourcePath}/${entry.name}`);
        map.set(id, skillFromContent(content, id, sourceLabel, `${sourcePath}/${entry.name}`));
      } catch {
        /* archivo no legible */
      }
    }
  }
  return true;
}

async function scanWithService(host, directory) {
  if (!directory) return null;
  try {
    const response = await host.serviceRequest({
      method: "POST",
      path: "/project-skills",
      body: JSON.stringify({ directory }),
    });
    if (!response || response.status >= 400) return null;
    const data = JSON.parse(response.body);
    if (!data || data.ok === false || !Array.isArray(data.skills)) return null;
    return { skills: data.skills, unreadable: Array.isArray(data.unreadable) ? data.unreadable : [] };
  } catch {
    return null;
  }
}

export async function discoverProjectSkills(host, { config, bankPath, bankSkillIds, directory = null }) {
  const map = new Map();
  const unreadable = [];
  const scanned = new Set();
  const bankSource = `${bankPath}/skills`.replace(/\\/g, "/").replace(/\/+$/, "");

  for (const sourcePath of DEFAULT_SOURCES) {
    await scanSource(host, sourcePath, sourcePath, map);
    scanned.add(sourcePath);
  }

  const configured = Array.isArray(config?.skills) ? config.skills : [];
  for (const raw of configured) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const normalized = raw.trim().replace(/\\/g, "/").replace(/\/+$/, "");
    if (!normalized || /^https?:\/\//i.test(normalized)) continue;
    if (normalized === bankSource || normalized.endsWith("/opencode-skills/skills")) continue;
    let sourcePath = normalized;
    if (sourcePath.startsWith("./")) sourcePath = sourcePath.slice(2);
    if (scanned.has(sourcePath) || scanned.has(normalized)) continue;
    const ok = await scanSource(host, sourcePath, normalized, map);
    if (ok) scanned.add(sourcePath);
    else unreadable.push({ source: raw, reason: "sin acceso o ruta no encontrada" });
  }

  // El servicio local puede leer junctions/symlinks y rutas que el API de archivos bloquea.
  const viaService = await scanWithService(host, directory);
  if (viaService) {
    for (const skill of viaService.skills) {
      if (!skill || typeof skill.id !== "string") continue;
      const existing = map.get(skill.id);
      if (!existing) {
        map.set(skill.id, skill);
      } else if (skill.source && existing.source && skill.source.startsWith(".opencode")) {
        map.set(skill.id, skill);
      }
    }
    for (const item of viaService.unreadable) {
      if (!unreadable.some((u) => u.source === item.source)) unreadable.push(item);
    }
  }

  const external = [];
  const matched = [];
  for (const item of [...map.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    if (bankSkillIds.has(item.id)) matched.push({ ...item, bankSkill: true });
    else external.push(item);
  }
  return { external, matched, unreadable };
}
