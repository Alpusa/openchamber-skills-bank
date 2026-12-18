import { parse as parseJsonc, modify, applyEdits } from "jsonc-parser";

export const MANAGED_SKILLS_SUFFIX = "/opencode-skills/skills";
export const BANK_PATTERNS = [/^~\/Documents\/opencode-skills\/?$/, /^~\/opencode-skills\/?$/];
export const SKILL_POLICY_ACTION = "skill.use";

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

function matchesSkillResource(pattern, id) {
  if (pattern === id || pattern === "*") return true;
  if (!pattern.includes("*") && !pattern.includes("?")) return false;
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`).test(id);
}

function isSkillPolicyRule(rule) {
  return Boolean(rule) && (rule.action === SKILL_POLICY_ACTION || rule.action === "skill") && typeof rule.resource === "string";
}

// Orden de evaluación: formato legado de la extensión, experimental.policies y policies canónico.
function collectSkillRules(config) {
  const rules = [];
  if (Array.isArray(config?.permissions)) {
    for (const rule of config.permissions) {
      if (!rule || rule.action !== "skill" || typeof rule.resource !== "string") continue;
      if (rule.effect === "allow" || rule.effect === "ask" || rule.effect === "deny") rules.push(rule);
    }
  }
  for (const list of [config?.experimental?.policies, config?.policies]) {
    if (!Array.isArray(list)) continue;
    for (const rule of list) {
      if (!isSkillPolicyRule(rule)) continue;
      if (rule.effect === "allow" || rule.effect === "ask" || rule.effect === "deny") rules.push(rule);
    }
  }
  return rules;
}

export function skillEffect(config, id) {
  const rules = collectSkillRules(config);
  let effect = null;
  for (const rule of rules) {
    if (!matchesSkillResource(rule.resource, id)) continue;
    if (rule.effect === "allow" || rule.effect === "ask" || rule.effect === "deny") {
      effect = rule.effect;
    }
  }
  return effect;
}

export function activeFromConfig(config, skillIds = null) {
  const rules = collectSkillRules(config);
  const states = new Map();
  for (const rule of rules) {
    if (rule.resource.includes("*") || rule.resource.includes("?")) {
      if (rule.resource === "*" && rule.effect === "deny") states.clear();
      continue;
    }
    states.set(rule.resource, rule.effect === "allow");
  }
  // Con IDs conocidos se evalúan también patrones wildcard (p. ej. flutter-*) en orden.
  if (Array.isArray(skillIds)) {
    for (const id of skillIds) {
      if (typeof id !== "string" || !id || id === "*") continue;
      const effect = skillEffect(config, id);
      if (effect !== null) states.set(id, effect === "allow");
    }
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

  // Migra reglas skill del formato legado `permissions` (acción "skill") a `policies` (acción "skill.use").
  const currentPermissions = Array.isArray(config.permissions) ? config.permissions : [];
  const keptPermissions = [];
  const convertedFromPermissions = [];
  for (const rule of currentPermissions) {
    if (!rule || rule.action !== "skill") {
      keptPermissions.push(rule);
      continue;
    }
    if (typeof rule.resource !== "string") continue;
    if (rule.resource === "*" || managedSet.has(rule.resource) || removeSet.has(rule.resource)) continue;
    if (rule.effect === "allow" || rule.effect === "deny") {
      convertedFromPermissions.push({ action: SKILL_POLICY_ACTION, resource: rule.resource, effect: rule.effect });
    }
  }

  // Conserva políticas ajenas y limpia las skill.use gestionadas/eliminadas/comodín.
  const currentPolicies = Array.isArray(config.policies) ? config.policies : [];
  const keptPolicies = [];
  const keptPolicyResources = new Set();
  for (const rule of currentPolicies) {
    if (!rule || rule.action !== SKILL_POLICY_ACTION) {
      keptPolicies.push(rule);
      continue;
    }
    if (typeof rule.resource !== "string") continue;
    if (rule.resource === "*" || managedSet.has(rule.resource) || removeSet.has(rule.resource)) continue;
    if (rule.effect !== "allow" && rule.effect !== "deny") continue;
    keptPolicies.push(rule);
    keptPolicyResources.add(rule.resource);
  }

  // Migra experimental.policies de skills al array canónico `policies`.
  const convertedFromExperimental = [];
  let nextExperimental = config.experimental;
  if (config.experimental && Array.isArray(config.experimental.policies)) {
    const keptExperimentalPolicies = [];
    for (const rule of config.experimental.policies) {
      if (!isSkillPolicyRule(rule)) {
        keptExperimentalPolicies.push(rule);
        continue;
      }
      if (rule.resource === "*" || managedSet.has(rule.resource) || removeSet.has(rule.resource)) continue;
      if (rule.effect === "allow" || rule.effect === "deny") {
        convertedFromExperimental.push({ action: SKILL_POLICY_ACTION, resource: rule.resource, effect: rule.effect });
      }
    }
    nextExperimental = { ...config.experimental, policies: keptExperimentalPolicies };
  }

  const converted = [...convertedFromPermissions, ...convertedFromExperimental].filter(
    (rule) => !keptPolicyResources.has(rule.resource),
  );
  const nextPolicies = [
    ...converted,
    ...keptPolicies,
    ...managed.map((id) => ({
      action: SKILL_POLICY_ACTION,
      resource: id,
      effect: active.has(id) ? "allow" : "deny",
    })),
  ];

  const nextConfig = { ...config, skills: nextSkills, policies: nextPolicies };
  if (config.permissions !== undefined) nextConfig.permissions = keptPermissions;
  if (nextExperimental !== undefined) nextConfig.experimental = nextExperimental;
  return nextConfig;
}

export function applyConfigEdits(originalText, nextConfig) {
  const options = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" } };
  let text = originalText;
  text = applyEdits(text, modify(text, ["skills"], nextConfig.skills, options));
  text = applyEdits(text, modify(text, ["policies"], nextConfig.policies, options));
  if (Object.prototype.hasOwnProperty.call(nextConfig, "permissions")) {
    text = applyEdits(text, modify(text, ["permissions"], nextConfig.permissions, options));
  }
  if (nextConfig.experimental && Array.isArray(nextConfig.experimental.policies)) {
    text = applyEdits(text, modify(text, ["experimental", "policies"], nextConfig.experimental.policies, options));
  }
  return text;
}
