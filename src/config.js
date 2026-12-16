import { parse as parseJsonc, modify, applyEdits } from "jsonc-parser";

export const MANAGED_SKILLS_SUFFIX = "/opencode-skills/skills";
export const BANK_PATTERNS = [/^~\/Documents\/opencode-skills\/?$/, /^~\/opencode-skills\/?$/];

export function normalizeBankPath(input) {
  const raw = String(input || "").trim().replace(/\\/g, "/").replace(/\/+$/, "");
  if (!BANK_PATTERNS.some((re) => re.test(raw))) {
    throw new Error(
      "Ruta no permitida. El banco debe estar en ~/Documents/opencode-skills o ~/opencode-skills (patrones aprobados de la extensión).",
    );
  }
  return raw;
}

export function emptyConfigText() {
  return '{\n  "$schema": "https://opencode.ai/config.json"\n}\n';
}

export function parseConfigText(text) {
  const errors = [];
  const value = parseJsonc(text, errors, { allowTrailingComma: true, disallowComments: false });
  if (errors.length || !value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("No se pudo interpretar la configuración del proyecto como JSONC válido.");
  }
  return value;
}

export function activeFromConfig(config) {
  const rules = Array.isArray(config?.permissions) ? config.permissions : [];
  const states = new Map();
  for (const rule of rules) {
    if (!rule || rule.action !== "skill" || typeof rule.resource !== "string") continue;
    if (rule.resource === "*") {
      if (rule.effect === "deny") states.clear();
      continue;
    }
    states.set(rule.resource, rule.effect === "allow");
  }
  return new Set([...states.entries()].filter(([, active]) => active).map(([id]) => id));
}

export function buildNextConfig(config, bankPath, activeIds, managedIds = activeIds, removeRuleIds = []) {
  const currentSkills = Array.isArray(config.skills) ? config.skills.slice() : [];
  const source = `${bankPath}/skills`;
  const nextSkills = currentSkills.filter((entry) => {
    if (typeof entry !== "string") return true;
    if (entry === source) return false;
    return !entry.replace(/\\/g, "/").endsWith(MANAGED_SKILLS_SUFFIX);
  });
  nextSkills.push(source);

  const active = new Set(activeIds);
  const managed = [...new Set(managedIds)].filter((id) => typeof id === "string" && id && id !== "*").sort();
  const managedSet = new Set(managed);
  const removeSet = new Set(removeRuleIds);
  const currentPermissions = Array.isArray(config.permissions) ? config.permissions : [];
  const keptPermissions = currentPermissions.filter((rule) => {
    if (!rule || rule.action !== "skill") return true;
    if (rule.resource === "*") return false;
    if (managedSet.has(rule.resource)) return false;
    if (removeSet.has(rule.resource)) return false;
    return true;
  });
  const nextPermissions = [
    ...keptPermissions,
    ...managed.map((id) => ({ action: "skill", resource: id, effect: active.has(id) ? "allow" : "deny" })),
  ];
  return { ...config, skills: nextSkills, permissions: nextPermissions };
}

export function applyConfigEdits(originalText, nextConfig) {
  const options = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" } };
  let text = originalText;
  let edits = modify(text, ["skills"], nextConfig.skills, options);
  text = applyEdits(text, edits);
  edits = modify(text, ["permissions"], nextConfig.permissions, options);
  return applyEdits(text, edits);
}
