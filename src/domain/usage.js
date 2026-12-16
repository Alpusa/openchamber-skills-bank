export const USAGE_RETENTION_DAYS = 90;
const MAX_EXT_EVENTS = 1500;

export function normalizeProjectPath(value) {
  return String(value || "")
    .replace(/\\/g, "/")
    .replace(/\/+$/, "")
    .toLowerCase();
}

export function sameProject(a, b) {
  if (!a || !b) return false;
  return normalizeProjectPath(a) === normalizeProjectPath(b);
}

export function parseEventLines(text) {
  const result = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const event = JSON.parse(trimmed);
      if (event && typeof event === "object" && typeof event.ts === "string" && typeof event.event === "string") {
        result.push(event);
      }
    } catch {
      /* línea corrupta: se ignora */
    }
  }
  return result;
}

export function trimEvents(events, now = Date.now(), retentionDays = USAGE_RETENTION_DAYS, maxEvents = MAX_EXT_EVENTS) {
  const minTs = now - retentionDays * 24 * 60 * 60 * 1000;
  const kept = events
    .filter((event) => {
      const ts = Date.parse(event.ts);
      return Number.isFinite(ts) && ts >= minTs;
    })
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  return kept.slice(Math.max(0, kept.length - maxEvents));
}

export function dedupeEvents(events) {
  const seenCalls = new Set();
  const seenExact = new Set();
  const result = [];
  for (const event of events) {
    if (event.event === "skill_loaded" && typeof event.callId === "string" && event.callId) {
      const key = `${event.callId}|${event.skillId}`;
      if (seenCalls.has(key)) continue;
      seenCalls.add(key);
    } else {
      const key = `${event.ts}|${event.event}|${event.project || ""}|${event.skillId || ""}|${event.trigger || ""}`;
      if (seenExact.has(key)) continue;
      seenExact.add(key);
    }
    result.push(event);
  }
  return result.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
}

function localDayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function aggregateUsage(events, options = {}) {
  const {
    skillsById = {},
    project = null,
    scope = "project",
    rangeDays = 30,
    now = Date.now(),
    slot = null,
    day = null,
  } = options;
  const end = new Date(now);
  const start = now - rangeDays * 24 * 60 * 60 * 1000;
  const filterProject = scope === "project" && project;
  const filterSlot = slot && Number.isInteger(slot.day) && Number.isInteger(slot.hour) ? slot : null;
  const filterDay = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;

  const bySkill = new Map();
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
  const trendDays = Math.min(Math.max(1, rangeDays), 30);
  const dayKeys = [];
  for (let i = trendDays - 1; i >= 0; i--) {
    dayKeys.push(localDayKey(new Date(now - i * 24 * 60 * 60 * 1000)));
  }
  const daily = Object.fromEntries(dayKeys.map((key) => [key, 0]));

  let totalLoads = 0;
  let autoCount = 0;
  let manualCount = 0;
  const projectSet = new Set();

  for (const event of events) {
    if (event.event !== "skill_loaded" || typeof event.skillId !== "string") continue;
    const ts = Date.parse(event.ts);
    if (!Number.isFinite(ts) || ts < start || ts > now + 60_000) continue;
    if (filterProject && !sameProject(event.project, project)) continue;
    const date = new Date(ts);
    const dayIndex = (date.getDay() + 6) % 7; // 0 = lunes
    const hour = date.getHours();
    const key = localDayKey(date);
    if (filterSlot && (dayIndex !== filterSlot.day || hour !== filterSlot.hour)) continue;
    if (filterDay && key !== filterDay) continue;
    const trigger = event.trigger === "manual" ? "manual" : "auto";
    const skill = skillsById[event.skillId];
    const bodyTokens = Number(skill?.bodyTokens) || 0;
    const entry = bySkill.get(event.skillId) || {
      id: event.skillId,
      total: 0,
      auto: 0,
      manual: 0,
      lastUsed: 0,
      estTokens: 0,
    };
    entry.total += 1;
    if (trigger === "manual") entry.manual += 1;
    else entry.auto += 1;
    entry.lastUsed = Math.max(entry.lastUsed, ts);
    entry.estTokens = entry.total * bodyTokens;
    bySkill.set(event.skillId, entry);
    totalLoads += 1;
    if (trigger === "manual") manualCount += 1;
    else autoCount += 1;
    if (event.project) projectSet.add(event.project);

    heatmap[dayIndex][hour] += 1;
    if (key in daily) daily[key] += 1;
  }

  const ranking = [...bySkill.values()].sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
  return {
    rangeDays,
    scope,
    project,
    totalLoads,
    autoCount,
    manualCount,
    ranking,
    topSkills: ranking.slice(0, 10),
    bySkill,
    heatmap,
    trend: dayKeys.map((key) => ({ day: key, count: daily[key] })),
    projects: [...projectSet].sort(),
    generatedAt: now,
    endDate: end,
  };
}
