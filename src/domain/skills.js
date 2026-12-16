import { parse as parseYaml } from "yaml";

export function tokens(text) {
  return Math.max(1, Math.round(String(text).length / 4));
}

export function splitFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { fm: {}, body: raw };
  let fm = {};
  try {
    const parsed = parseYaml(match[1]);
    if (parsed && typeof parsed === "object") fm = parsed;
  } catch {
    fm = {};
  }
  return { fm, body: raw.slice(match[0].length) };
}

export function skillFromContent(raw, id, meta = {}) {
  const { fm, body } = splitFrontmatter(raw);
  const description = typeof fm.description === "string" ? fm.description : "";
  const name = typeof fm.name === "string" ? fm.name : id;
  return {
    id,
    name,
    description,
    descriptionTokens: tokens(`${id}\n${description}`),
    bodyTokens: tokens(body),
    category: typeof meta.category === "string" && meta.category ? meta.category : "otros",
    license: typeof meta.license === "string" ? meta.license : "",
    origin: typeof meta.origin === "string" ? meta.origin : "",
    tip: typeof meta.tip === "string" ? meta.tip : "",
    broken: description.length > 1024 || !description,
    missingDescription: !description,
  };
}

export function categories(skills) {
  const counts = new Map();
  for (const skill of skills) {
    const cat = skill.category || "otros";
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

export function filteredSkills(state) {
  const query = state.query.trim().toLowerCase();
  const list = state.skills.filter((skill) => {
    if (state.stateFilter === "active" && !state.active.has(skill.id)) return false;
    if (state.stateFilter === "inactive" && state.active.has(skill.id)) return false;
    if (state.categoryFilter !== "all" && (skill.category || "otros") !== state.categoryFilter) return false;
    if (!query) return true;
    return (
      skill.id.toLowerCase().includes(query) ||
      skill.name.toLowerCase().includes(query) ||
      skill.description.toLowerCase().includes(query) ||
      (skill.category || "").toLowerCase().includes(query)
    );
  });
  if (state.sort === "tokens") list.sort((a, b) => b.descriptionTokens - a.descriptionTokens || a.id.localeCompare(b.id));
  else if (state.sort === "active") {
    list.sort((a, b) => Number(state.active.has(b.id)) - Number(state.active.has(a.id)) || a.id.localeCompare(b.id));
  } else list.sort((a, b) => a.id.localeCompare(b.id));
  return list;
}

export function activeSkillList(state) {
  return state.skills.filter((skill) => state.active.has(skill.id));
}

export function managedExternalSkills(state) {
  return state.discovered.external.filter((skill) => state.managedExternal.has(skill.id));
}

export function allProjectSkills(state) {
  return [...state.skills, ...managedExternalSkills(state)];
}

export function activeEntries(state) {
  return allProjectSkills(state).filter((skill) => state.active.has(skill.id));
}

export function activeTokensFor(entries) {
  return entries.reduce((sum, skill) => sum + (Number(skill.descriptionTokens) || 0), 0);
}

export function budgetInfo(tokens) {
  if (tokens > 2000) return { key: "bad", label: "Alto", labelKey: "budget.bad" };
  if (tokens > 1000) return { key: "warn", label: "Cerca del límite", labelKey: "budget.warn" };
  return { key: "ok", label: "Óptimo", labelKey: "budget.ok" };
}

export function selectedSkill(state) {
  return state.skills.find((skill) => skill.id === state.selectedId) || null;
}

export function packageCoverage(state, name) {
  const pkg = state.packages[name];
  if (!pkg || !Array.isArray(pkg.skills)) return { active: 0, total: 0, ids: [] };
  const valid = new Set(state.skills.map((s) => s.id));
  const ids = pkg.skills.filter((id) => typeof id === "string" && valid.has(id));
  return { active: ids.filter((id) => state.active.has(id)).length, total: ids.length, ids };
}

export function skillUsageAllTime(events, id) {
  let count = 0;
  let last = 0;
  for (const event of events) {
    if (event.event === "skill_loaded" && event.skillId === id) {
      count += 1;
      const ts = Date.parse(event.ts);
      if (Number.isFinite(ts)) last = Math.max(last, ts);
    }
  }
  return { count, last };
}
