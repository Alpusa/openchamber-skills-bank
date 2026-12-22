import {
  normalizeBankPath,
  emptyConfigText,
  parseConfigText,
  activeFromConfig,
  buildNextConfig,
  applyConfigEdits,
} from "../domain/config.js";
import { normalizeProjectPath } from "../domain/usage.js";
import { normalizePackageRecords } from "../domain/packages.js";

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function consentKey(directory) {
  return `consent:${hashString(normalizeProjectPath(directory))}`;
}

function packageStateKey(directory) {
  return `packageState:${hashString(normalizeProjectPath(directory))}`;
}

export async function findConfigPath(host) {
  for (const p of [".opencode/opencode.jsonc", ".opencode/opencode.json"]) {
    try {
      const info = await host.stat(p);
      if (info.kind === "file") return p;
    } catch {
      /* ignore */
    }
  }
  return ".opencode/opencode.json";
}

export async function readProjectConfig(host) {
  const path = await findConfigPath(host);
  let text = emptyConfigText();
  let exists = false;
  try {
    const { content } = await host.readFile(path);
    text = content;
    exists = true;
  } catch (error) {
    if (error?.code !== "NOT_FOUND") throw error;
  }
  let config;
  try {
    config = parseConfigText(text);
  } catch (error) {
    if (!exists) config = { $schema: "https://opencode.ai/config.json" };
    else throw error;
  }
  return { path, text, config };
}

export async function persistProjectConfig(host, state, nextActive, managedExternal, removeRuleIds = []) {
  const projectConfig = await readProjectConfig(host);
  const bankIds = state.skills.map((s) => s.id);
  const managedIds = [...new Set([...bankIds, ...managedExternal])];
  const nextConfig = buildNextConfig(
    projectConfig.config,
    state.bankPath,
    [...nextActive],
    managedIds,
    removeRuleIds,
  );
  const nextText = applyConfigEdits(projectConfig.text, nextConfig);
  await host.writeFile(projectConfig.path, nextText);
  return { path: projectConfig.path, text: nextText, config: parseConfigText(nextText) };
}

export async function loadConsent(host, directory) {
  if (!directory) return new Set();
  try {
    const saved = await host.storage.get(consentKey(directory));
    if (Array.isArray(saved)) return new Set(saved.filter((id) => typeof id === "string"));
  } catch {
    /* storage opcional */
  }
  return new Set();
}

export async function saveConsent(host, directory, ids) {
  if (!directory) return;
  try {
    await host.storage.set(consentKey(directory), [...ids]);
  } catch {
    /* storage opcional */
  }
}

export async function loadPackageState(host, directory) {
  if (!directory) return {};
  try {
    const saved = await host.storage.get(packageStateKey(directory));
    return normalizePackageRecords(saved);
  } catch {
    /* storage opcional */
  }
  return {};
}

export async function savePackageState(host, directory, appliedPackages) {
  if (!directory) return;
  try {
    await host.storage.set(packageStateKey(directory), normalizePackageRecords(appliedPackages));
  } catch {
    /* storage opcional */
  }
}

export { normalizeBankPath, activeFromConfig };
