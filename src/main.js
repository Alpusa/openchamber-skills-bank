import { connectHost, HostRequestError } from "@openchamber/sdk";
import { applyHostReady } from "@openchamber/sdk/ui";
import {
  normalizeBankPath,
  emptyConfigText,
  parseConfigText,
  activeFromConfig,
  buildNextConfig,
  applyConfigEdits,
} from "./config.js";
import { loadBank, loadSkillContent, splitFrontmatter } from "./bank.js";
import { discoverProjectSkills } from "./discover.js";
import {
  readUsageEvents,
  appendExtensionEvent,
  clearUsageEvents,
  aggregateUsage,
  normalizeProjectPath,
} from "./usage.js";

const host = connectHost();
const DEFAULT_BANK = "~/Documents/opencode-skills";
const BUDGET_WARN = 1000;
const BUDGET_BAD = 2000;

const els = {
  project: document.querySelector("#project"),
  helpBtn: document.querySelector("#helpBtn"),
  bankBtn: document.querySelector("#bankBtn"),
  refreshBtn: document.querySelector("#refreshBtn"),
  bankPanel: document.querySelector("#bankPanel"),
  bankPath: document.querySelector("#bankPath"),
  saveBank: document.querySelector("#saveBank"),
  reloadBank: document.querySelector("#reloadBank"),
  helpPanel: document.querySelector("#helpPanel"),
  configPathLabel: document.querySelector("#configPathLabel"),
  error: document.querySelector("#error"),
  compactSummary: document.querySelector("#compactSummary"),
  cActive: document.querySelector("#cActive"),
  cTotal: document.querySelector("#cTotal"),
  cTokens: document.querySelector("#cTokens"),
  cBankTotal: document.querySelector("#cBankTotal"),
  cSavings: document.querySelector("#cSavings"),
  cMeter: document.querySelector("#cMeter"),
  kpis: document.querySelector("#kpis"),
  kpiActive: document.querySelector("#kpiActive"),
  kpiActiveSub: document.querySelector("#kpiActiveSub"),
  kpiTokensCard: document.querySelector("#kpiTokensCard"),
  kpiTokens: document.querySelector("#kpiTokens"),
  kpiTokensSub: document.querySelector("#kpiTokensSub"),
  kpiSavings: document.querySelector("#kpiSavings"),
  kpiSavingsSub: document.querySelector("#kpiSavingsSub"),
  kpiPackages: document.querySelector("#kpiPackages"),
  kpiPackagesSub: document.querySelector("#kpiPackagesSub"),
  compactTabs: document.querySelector("#compactTabs"),
  expandedTabs: document.querySelector("#expandedTabs"),
  ctabSkills: document.querySelector("#ctabSkills"),
  ctabPackages: document.querySelector("#ctabPackages"),
  ctabProject: document.querySelector("#ctabProject"),
  etabProject: document.querySelector("#etabProject"),
  managePane: document.querySelector("#managePane"),
  sidebar: document.querySelector("#sidebar"),
  packages: document.querySelector("#packages"),
  packageCount: document.querySelector("#packageCount"),
  search: document.querySelector("#search"),
  stateFilters: document.querySelector("#stateFilters"),
  categorySelect: document.querySelector("#categorySelect"),
  sortSelect: document.querySelector("#sortSelect"),
  resultCount: document.querySelector("#resultCount"),
  activateVisible: document.querySelector("#activateVisible"),
  deactivateVisible: document.querySelector("#deactivateVisible"),
  deactivateAll: document.querySelector("#deactivateAll"),
  undoBtn: document.querySelector("#undoBtn"),
  list: document.querySelector("#list"),
  detailPane: document.querySelector("#detailPane"),
  closeDetail: document.querySelector("#closeDetail"),
  detailBody: document.querySelector("#detailBody"),
  packagesPane: document.querySelector("#packagesPane"),
  packagesCompact: document.querySelector("#packagesCompact"),
  projectPane: document.querySelector("#projectPane"),
  projectContent: document.querySelector("#projectContent"),
  usagePane: document.querySelector("#usagePane"),
  usageContent: document.querySelector("#usageContent"),
  toast: document.querySelector("#toast"),
};

const state = {
  directory: null,
  surface: "page",
  layout: "expanded",
  bankPath: DEFAULT_BANK,
  initialized: false,
  uiLoaded: false,
  loading: false,
  saving: false,
  error: "",
  compactTab: "skills",
  expandedTab: "manage",
  query: "",
  stateFilter: "all",
  categoryFilter: "all",
  sort: "name",
  selectedId: null,
  detailOpen: false,
  skills: [],
  packages: {},
  active: new Set(),
  managedExternal: new Set(),
  discovered: { external: [], matched: [], unreadable: [] },
  configPath: ".opencode/opencode.json",
  configText: "",
  config: {},
  previewCache: new Map(),
  previewId: null,
  previewContent: "",
  previewLoading: false,
  previewError: "",
  usageEvents: [],
  usageErrors: [],
  usageRange: 30,
  usageScope: "project",
  usageLoading: false,
  importing: false,
  clearArmed: false,
  undo: null,
  toastTimer: null,
};

let uiSaveTimer = null;
let clearTimer = null;

function formatTokens(n) {
  const value = Math.max(0, Number(n) || 0);
  if (value >= 1000) return `~${(value / 1000).toFixed(1)}k`;
  return `~${value}`;
}

function formatLastUsed(ts) {
  if (!ts) return "nunca";
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "hace un momento";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `hace ${days} d`;
  return date.toLocaleDateString();
}

function errorText(error) {
  return error instanceof HostRequestError ? `${error.code}: ${error.message}` : error?.message || String(error);
}

function showToast(message, kind = "info") {
  if (state.toastTimer) clearTimeout(state.toastTimer);
  els.toast.textContent = message;
  els.toast.className = `toast${kind === "error" ? " error" : ""}`;
  els.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3800);
}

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

function saveUiState() {
  if (uiSaveTimer) clearTimeout(uiSaveTimer);
  uiSaveTimer = setTimeout(() => {
    host.storage
      .set("uiState", {
        compactTab: state.compactTab,
        expandedTab: state.expandedTab,
        query: state.query,
        stateFilter: state.stateFilter,
        categoryFilter: state.categoryFilter,
        sort: state.sort,
        selectedId: state.selectedId,
        usageRange: state.usageRange,
        usageScope: state.usageScope,
      })
      .catch(() => {});
  }, 250);
}

async function loadConsent(directory) {
  if (!directory) return new Set();
  try {
    const saved = await host.storage.get(consentKey(directory));
    if (Array.isArray(saved)) return new Set(saved.filter((id) => typeof id === "string"));
  } catch {
    /* storage opcional */
  }
  return new Set();
}

async function saveConsent(directory, ids) {
  if (!directory) return;
  try {
    await host.storage.set(consentKey(directory), [...ids]);
  } catch {
    /* storage opcional */
  }
}

async function findConfigPath() {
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

async function readProjectConfig() {
  const path = await findConfigPath();
  let text = emptyConfigText();
  let exists = false;
  try {
    const { content } = await host.readFile(path);
    text = content;
    exists = true;
  } catch (error) {
    if (!(error instanceof HostRequestError) || error.code !== "NOT_FOUND") throw error;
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

function categories() {
  const counts = new Map();
  for (const skill of state.skills) {
    const cat = skill.category || "otros";
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function filteredSkills() {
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

function activeSkillList() {
  return state.skills.filter((skill) => state.active.has(skill.id));
}

function selectedSkill() {
  return state.skills.find((skill) => skill.id === state.selectedId) || null;
}

function packageCoverage(name) {
  const pkg = state.packages[name];
  if (!pkg || !Array.isArray(pkg.skills)) return { active: 0, total: 0, ids: [] };
  const valid = new Set(state.skills.map((s) => s.id));
  const ids = pkg.skills.filter((id) => typeof id === "string" && valid.has(id));
  return { active: ids.filter((id) => state.active.has(id)).length, total: ids.length, ids };
}

async function loadUsageRaw() {
  state.usageLoading = true;
  try {
    const res = await readUsageEvents(host);
    state.usageEvents = res.events;
    state.usageErrors = res.errors;
  } catch (error) {
    state.usageErrors = [errorText(error)];
  } finally {
    state.usageLoading = false;
  }
}

async function importHistory() {
  if (state.importing) return;
  state.importing = true;
  renderAll();
  try {
    const response = await host.serviceRequest({
      method: "POST",
      path: "/backfill",
      body: JSON.stringify({ bankPath: state.bankPath }),
    });
    let data = null;
    try {
      data = JSON.parse(response.body);
    } catch {
      data = null;
    }
    if (!data || data.ok === false || response.status >= 400) {
      throw new Error(data?.error || `HTTP ${response.status}`);
    }
    await loadUsageRaw();
    showToast(`Historial importado: ${data.imported} eventos de ${data.allowedSkills ?? "todas las"} skills del banco.`, "success");
  } catch (error) {
    const code = error instanceof HostRequestError ? error.code : "";
    if (code === "NO_SERVICE") {
      showToast(
        "El servicio local no está aprobado o no está disponible. Activa el permiso «Ejecutar un servicio local» en Settings → Extensions.",
        "error",
      );
    } else {
      showToast(`No se pudo importar el historial: ${errorText(error)}`, "error");
    }
  } finally {
    state.importing = false;
    renderAll();
  }
}

async function loadAll() {
  if (state.loading) return;
  state.loading = true;
  state.error = "";
  renderAll();
  try {
    const saved = await host.storage.get("bankPath");
    if (typeof saved === "string" && saved.trim()) {
      try {
        state.bankPath = normalizeBankPath(saved);
      } catch {
        state.bankPath = DEFAULT_BANK;
      }
    }
    els.bankPath.value = state.bankPath;

    const bank = await loadBank(host, state.bankPath);
    state.skills = bank.skills;
    state.packages = bank.packages;
    state.previewCache.clear();
    state.previewId = null;
    state.previewContent = "";
    state.previewError = "";

    if (state.directory) {
      const projectConfig = await readProjectConfig();
      state.configPath = projectConfig.path;
      state.configText = projectConfig.text;
      state.config = projectConfig.config;
      state.active = activeFromConfig(projectConfig.config);
      state.managedExternal = await loadConsent(state.directory);
      try {
        state.discovered = await discoverProjectSkills(host, {
          config: projectConfig.config,
          bankPath: state.bankPath,
          bankSkillIds: new Set(state.skills.map((s) => s.id)),
        });
      } catch {
        state.discovered = { external: [], matched: [], unreadable: [] };
      }
    } else {
      state.active = new Set();
      state.managedExternal = new Set();
      state.discovered = { external: [], matched: [], unreadable: [] };
      state.configPath = ".opencode/opencode.json";
      state.configText = "";
      state.config = {};
    }

    await loadUsageRaw();

    if (state.categoryFilter !== "all" && !categories().some(([cat]) => cat === state.categoryFilter)) {
      state.categoryFilter = "all";
    }
    const ids = new Set(state.skills.map((s) => s.id));
    if (!state.selectedId || !ids.has(state.selectedId)) {
      const firstActive = state.skills.find((skill) => state.active.has(skill.id));
      state.selectedId = firstActive?.id || state.skills[0]?.id || null;
    }
    if (state.selectedId) void loadPreview(state.selectedId);
  } catch (error) {
    state.error = errorText(error);
  } finally {
    state.loading = false;
    renderAll();
  }
}

async function saveBankPath() {
  if (state.saving) return;
  state.saving = true;
  state.error = "";
  try {
    const next = normalizeBankPath(els.bankPath.value);
    const info = await host.stat(`${next}/skills`);
    if (info.kind !== "directory") throw new Error(`No existe la carpeta ${next}/skills`);
    await host.storage.set("bankPath", next);
    state.bankPath = next;
    showToast("Ruta del banco guardada.", "success");
    els.bankPanel.hidden = true;
    els.bankBtn.setAttribute("aria-expanded", "false");
    await loadAll();
  } catch (error) {
    state.error = errorText(error);
    renderAll();
  } finally {
    state.saving = false;
    renderAll();
  }
}

async function persistActive(nextActive, options = {}) {
  if (!state.directory) {
    state.error = "Abre un proyecto para activar skills.";
    renderAll();
    return false;
  }
  if (state.saving) return false;
  state.saving = true;
  state.error = "";
  const previous = new Set(state.active);
  const previousManaged = new Set(state.managedExternal);
  const managed = options.managedOverride || state.managedExternal;
  try {
    const projectConfig = await readProjectConfig();
    const bankIds = state.skills.map((s) => s.id);
    const managedIds = [...new Set([...bankIds, ...managed])];
    const nextConfig = buildNextConfig(
      projectConfig.config,
      state.bankPath,
      [...nextActive],
      managedIds,
      options.removeRuleIds || [],
    );
    const nextText = applyConfigEdits(projectConfig.text, nextConfig);
    await host.writeFile(projectConfig.path, nextText);
    state.configPath = projectConfig.path;
    state.configText = nextText;
    state.config = parseConfigText(nextText);
    state.active = activeFromConfig(state.config);
    if (options.managedOverride) {
      state.managedExternal = new Set(managed);
      await saveConsent(state.directory, state.managedExternal);
    }
    if (options.clearUndo) state.undo = null;
    else state.undo = previous;
    const count = activeSkillList().length;
    showToast(`Configuración aplicada: ${count} skill${count === 1 ? "" : "s"} activa${count === 1 ? "" : "s"}.`, "success");
    void appendExtensionEvent(host, {
      ts: new Date().toISOString(),
      event: "active_changed",
      project: state.directory,
      activeIds: [...state.active],
    }).catch(() => {});
    return true;
  } catch (error) {
    state.active = previous;
    state.managedExternal = previousManaged;
    state.error = errorText(error);
    showToast(`No se pudo guardar la configuración: ${errorText(error)}`, "error");
    return false;
  } finally {
    state.saving = false;
    renderAll();
  }
}

async function toggleSkill(id, checked) {
  const next = new Set(state.active);
  if (checked) next.add(id);
  else next.delete(id);
  await persistActive(next);
}

async function setVisibleActive(active) {
  const next = new Set(state.active);
  for (const skill of filteredSkills()) {
    if (active) next.add(skill.id);
    else next.delete(skill.id);
  }
  await persistActive(next);
}

async function deactivateAll() {
  await persistActive(new Set());
}

async function undoActive() {
  if (!state.undo) return;
  const target = new Set(state.undo);
  await persistActive(target, { clearUndo: true });
}

async function applyPackage(name, mode) {
  const pkg = state.packages[name];
  if (!pkg || !Array.isArray(pkg.skills)) return;
  const validIds = new Set(state.skills.map((s) => s.id));
  const ids = pkg.skills.filter((id) => typeof id === "string" && validIds.has(id));
  const bankIds = new Set(state.skills.map((s) => s.id));
  let next;
  if (mode === "replace") {
    next = new Set([...state.active].filter((id) => !bankIds.has(id)));
    for (const id of ids) next.add(id);
  } else {
    next = new Set([...state.active, ...ids]);
  }
  const ok = await persistActive(next);
  if (ok) showToast(`Paquete "${name}" ${mode === "replace" ? "aplicado" : "sumado"}.`, "success");
}

async function permitExternal(id) {
  const nextManaged = new Set(state.managedExternal);
  nextManaged.add(id);
  const nextActive = new Set(state.active);
  nextActive.add(id);
  const ok = await persistActive(nextActive, { managedOverride: nextManaged });
  if (ok) showToast(`Gestión permitida para "${id}".`, "success");
}

async function revokeExternal(id) {
  const nextManaged = new Set(state.managedExternal);
  nextManaged.delete(id);
  const nextActive = new Set(state.active);
  nextActive.delete(id);
  const ok = await persistActive(nextActive, { managedOverride: nextManaged, removeRuleIds: [id] });
  if (ok) showToast(`"${id}" ya no es gestionada por Skills Bank.`, "info");
}

async function toggleExternal(id, checked) {
  const next = new Set(state.active);
  if (checked) next.add(id);
  else next.delete(id);
  await persistActive(next);
}

async function loadPreview(id) {
  if (state.previewCache.has(id)) {
    state.previewId = id;
    state.previewContent = state.previewCache.get(id);
    state.previewLoading = false;
    state.previewError = "";
    renderDetail();
    return;
  }
  state.previewId = id;
  state.previewContent = "";
  state.previewLoading = true;
  state.previewError = "";
  renderDetail();
  try {
    const content = await loadSkillContent(host, state.bankPath, id);
    state.previewCache.set(id, content);
    if (state.selectedId === id && state.previewId === id) {
      state.previewContent = content;
      state.previewLoading = false;
      state.previewError = "";
    }
  } catch (error) {
    if (state.selectedId === id && state.previewId === id) {
      state.previewLoading = false;
      state.previewError = errorText(error);
    }
  }
  if (state.selectedId === id) renderDetail();
}

function selectSkill(id) {
  state.selectedId = id;
  state.detailOpen = true;
  saveUiState();
  renderAll();
  state.previewId = null;
  state.previewContent = "";
  state.previewError = "";
  void loadPreview(id);
}

function closeDetail() {
  state.detailOpen = false;
  renderVisibility();
  renderDetail();
}

async function invokeSkill(skill) {
  state.error = "";
  try {
    if (!state.directory) throw new Error("Abre un proyecto y una sesión para invocar una skill.");
    const content = await loadSkillContent(host, state.bankPath, skill.id);
    const { body } = splitFrontmatter(content);
    const header = `[Skill "${skill.id}" invocada bajo demanda desde el banco personal]\nDirectorio base de esta skill: ${state.bankPath}/skills/${skill.id}\nUsa ese directorio como base para cualquier archivo relativo referenciado por la skill.\n\n`;
    let text = header + body.trim();
    if (text.length > 14000) {
      text =
        header +
        `Lee y aplica las instrucciones completas de la skill desde:\n${state.bankPath}/skills/${skill.id}/SKILL.md\n\nResumen/descripcion: ${skill.description}`;
    }
    await host.compose({ text, mode: "replace" });
    try {
      await appendExtensionEvent(host, {
        ts: new Date().toISOString(),
        event: "skill_loaded",
        project: state.directory,
        skillId: skill.id,
        trigger: "manual",
      });
      await loadUsageRaw();
    } catch {
      /* el uso es best-effort */
    }
    showToast(`Invocación de "${skill.id}" colocada en el chat. Pulsa enviar para aplicarla.`, "success");
    renderAll();
  } catch (error) {
    state.error = errorText(error);
    showToast(`No se pudo invocar: ${errorText(error)}`, "error");
    renderAll();
  }
}

async function copyId(skill) {
  try {
    await host.writeClipboard(skill.id);
    showToast(`ID copiado: ${skill.id}`, "success");
  } catch (error) {
    showToast(`No se pudo copiar: ${errorText(error)}`, "error");
  }
}

function updateLayout(surface) {
  state.surface = surface || state.surface;
  const compact = state.surface === "panel" || window.matchMedia("(max-width: 760px)").matches;
  const next = compact ? "compact" : "expanded";
  const changed = state.layout !== next;
  state.layout = next;
  document.body.dataset.layout = next;
  return changed;
}

function renderVisibility() {
  const compact = state.layout === "compact";
  document.body.dataset.layout = state.layout;
  els.compactSummary.hidden = !compact;
  els.compactTabs.hidden = !compact;
  els.kpis.hidden = compact;
  els.expandedTabs.hidden = compact;

  const showManage = compact ? state.compactTab === "skills" : state.expandedTab === "manage";
  els.managePane.hidden = !showManage;
  els.packagesPane.hidden = !(compact && state.compactTab === "packages");
  const showProject = compact ? state.compactTab === "project" : state.expandedTab === "project";
  els.projectPane.hidden = !showProject;
  const showUsage = compact ? state.compactTab === "usage" : state.expandedTab === "usage";
  els.usagePane.hidden = !showUsage;
  els.detailPane.classList.toggle("open", compact && showManage && state.detailOpen);

  for (const btn of els.compactTabs.querySelectorAll("[data-ctab]")) {
    btn.classList.toggle("active", btn.dataset.ctab === state.compactTab);
  }
  for (const btn of els.expandedTabs.querySelectorAll("[data-etab]")) {
    btn.classList.toggle("active", btn.dataset.etab === state.expandedTab);
  }
}

function renderError() {
  if (state.error) {
    els.error.hidden = false;
    els.error.textContent = state.error;
  } else {
    els.error.hidden = true;
    els.error.textContent = "";
  }
}

function renderKpis() {
  const total = state.skills.length;
  const activeSkills = activeSkillList();
  const activeCount = activeSkills.length;
  const activeTokens = activeSkills.reduce((sum, s) => sum + s.descriptionTokens, 0);
  const totalTokens = state.skills.reduce((sum, s) => sum + s.descriptionTokens, 0);
  const savings = Math.max(0, totalTokens - activeTokens);
  const hiddenCount = Math.max(0, total - activeCount);

  els.kpiActive.textContent = `${activeCount}/${total}`;
  els.kpiActiveSub.textContent = state.directory ? "en este proyecto" : "sin proyecto abierto";

  els.kpiTokens.textContent = formatTokens(activeTokens);
  els.kpiTokensSub.textContent = `banco completo ${formatTokens(totalTokens)}`;
  els.kpiTokensCard.classList.remove("budget-ok", "budget-warn", "budget-bad");
  let budgetClass = "budget-ok";
  if (activeTokens > BUDGET_BAD) budgetClass = "budget-bad";
  else if (activeTokens > BUDGET_WARN) budgetClass = "budget-warn";
  els.kpiTokensCard.classList.add(budgetClass);

  els.kpiSavings.textContent = formatTokens(savings);
  els.kpiSavingsSub.textContent = `${hiddenCount} skill${hiddenCount === 1 ? "" : "s"} oculta${hiddenCount === 1 ? "" : "s"} (0 tokens)`;

  const packageNames = Object.keys(state.packages);
  const inUse = packageNames.filter((name) => packageCoverage(name).active > 0).length;
  els.kpiPackages.textContent = String(packageNames.length);
  els.kpiPackagesSub.textContent = `${inUse} con skills activas`;

  els.cActive.textContent = String(activeCount);
  els.cTotal.textContent = String(total);
  els.cTokens.textContent = `${formatTokens(activeTokens)} tok/sesión`;
  els.cBankTotal.textContent = `Banco completo ${formatTokens(totalTokens)}`;
  els.cSavings.textContent = `ahorro ${formatTokens(savings)}`;
  const pct = Math.min(100, Math.round((activeTokens / BUDGET_BAD) * 100));
  els.cMeter.style.width = `${pct}%`;
  els.cMeter.className = activeTokens > BUDGET_BAD ? "bad" : activeTokens > BUDGET_WARN ? "warn" : "";

  els.ctabSkills.textContent = String(total);
  els.ctabPackages.textContent = String(packageNames.length);
  const externalCount = state.discovered.external.length;
  els.ctabProject.textContent = externalCount ? ` · ${externalCount}` : "";
  els.etabProject.textContent = externalCount ? ` · ${externalCount}` : "";

  els.configPathLabel.textContent = state.configPath;
  els.bankBtn.title = `Banco: ${state.bankPath}`;
}

function renderStateFilters() {
  const total = state.skills.length;
  const active = activeSkillList().length;
  const options = [
    { id: "all", label: `Todas ${total}` },
    { id: "active", label: `Activas ${active}` },
    { id: "inactive", label: `Inactivas ${Math.max(0, total - active)}` },
  ];
  els.stateFilters.innerHTML = "";
  for (const option of options) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip-btn${state.stateFilter === option.id ? " active" : ""}`;
    btn.textContent = option.label;
    btn.addEventListener("click", () => {
      state.stateFilter = option.id;
      saveUiState();
      renderAll();
    });
    els.stateFilters.appendChild(btn);
  }
}

function renderCategoryOptions() {
  const list = categories();
  els.categorySelect.innerHTML = "";
  const all = document.createElement("option");
  all.value = "all";
  all.textContent = `Todas las categorías (${state.skills.length})`;
  els.categorySelect.appendChild(all);
  for (const [cat, count] of list) {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = `${cat} (${count})`;
    els.categorySelect.appendChild(opt);
  }
  if (!list.some(([cat]) => cat === state.categoryFilter)) state.categoryFilter = "all";
  els.categorySelect.value = state.categoryFilter;
}

function buildPackageCard(name) {
  const pkg = state.packages[name];
  const coverage = packageCoverage(name);
  const card = document.createElement("div");
  card.className = "pkg-card";
  card.title = pkg?.description || "";

  const top = document.createElement("div");
  top.className = "pkg-top";
  const pkgName = document.createElement("span");
  pkgName.className = "pkg-name";
  pkgName.textContent = name;
  const pkgCount = document.createElement("span");
  pkgCount.className = "pkg-count";
  pkgCount.textContent = `${coverage.active}/${coverage.total} activas`;
  top.append(pkgName, pkgCount);

  if (pkg?.description) {
    const desc = document.createElement("div");
    desc.className = "pkg-desc";
    desc.textContent = pkg.description;
    card.append(top, desc);
  } else {
    card.appendChild(top);
  }

  const bar = document.createElement("div");
  bar.className = "pkg-bar";
  const fill = document.createElement("i");
  fill.style.width = `${coverage.total ? Math.round((coverage.active / coverage.total) * 100) : 0}%`;
  bar.appendChild(fill);
  card.appendChild(bar);

  const actions = document.createElement("div");
  actions.className = "pkg-actions";
  const applyBtn = document.createElement("button");
  applyBtn.type = "button";
  applyBtn.className = "btn primary";
  applyBtn.textContent = "Aplicar";
  applyBtn.title = "Reemplaza las skills del banco activas por las de este paquete";
  applyBtn.disabled = state.saving || !state.directory || coverage.total === 0;
  applyBtn.addEventListener("click", () => applyPackage(name, "replace"));
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn";
  addBtn.textContent = "＋ Sumar";
  addBtn.title = "Suma las skills de este paquete a las activas";
  addBtn.disabled = state.saving || !state.directory || coverage.total === 0;
  addBtn.addEventListener("click", () => applyPackage(name, "add"));
  actions.append(applyBtn, addBtn);
  card.appendChild(actions);
  return card;
}

function renderPackages() {
  const names = Object.keys(state.packages).sort((a, b) => a.localeCompare(b));
  els.packages.innerHTML = "";
  els.packagesCompact.innerHTML = "";
  els.packageCount.textContent = names.length ? `(${names.length})` : "";
  if (!names.length) {
    const span = document.createElement("span");
    span.className = "hint";
    span.textContent = "Sin packages.json en el banco.";
    els.packages.appendChild(span);
    els.packagesCompact.appendChild(span.cloneNode(true));
    return;
  }
  for (const name of names) {
    els.packages.appendChild(buildPackageCard(name));
    els.packagesCompact.appendChild(buildPackageCard(name));
  }
}

function renderList() {
  const filtered = filteredSkills();
  const total = state.skills.length;
  els.resultCount.textContent = filtered.length === total ? `${total} skills` : `${filtered.length} de ${total}`;
  const prevScroll = els.list.scrollTop;
  els.list.innerHTML = "";
  if (state.loading) {
    const empty = document.createElement("div");
    empty.className = "list-empty";
    empty.textContent = "Cargando banco de skills...";
    els.list.appendChild(empty);
    return;
  }
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "list-empty";
    empty.textContent = total ? "Sin resultados para los filtros actuales." : "No se encontraron skills en el banco.";
    els.list.appendChild(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const skill of filtered) {
    const active = state.active.has(skill.id);
    const selected = state.selectedId === skill.id;
    const row = document.createElement("div");
    row.className = `skill-row${active ? "" : " inactive"}${selected ? " selected" : ""}`;
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(selected));
    row.tabIndex = 0;
    row.dataset.skillId = skill.id;
    row.addEventListener("click", (event) => {
      if (event.target.closest(".switch-wrap")) return;
      selectSkill(skill.id);
    });
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        if (event.target.closest(".switch-wrap")) return;
        event.preventDefault();
        selectSkill(skill.id);
      }
    });

    const switchWrap = document.createElement("div");
    switchWrap.className = "switch-wrap";
    const switchBtn = document.createElement("button");
    switchBtn.type = "button";
    switchBtn.className = `switch${active ? " on" : ""}`;
    switchBtn.setAttribute("role", "switch");
    switchBtn.setAttribute("aria-checked", String(active));
    switchBtn.setAttribute("aria-label", `${active ? "Desactivar" : "Activar"} ${skill.id}`);
    switchBtn.title = active ? "Activa: visible para el modelo" : "Inactiva: oculta al modelo (0 tokens)";
    switchBtn.disabled = state.saving || !state.directory;
    switchBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleSkill(skill.id, !active);
    });
    switchWrap.appendChild(switchBtn);

    const main = document.createElement("div");
    main.className = "skill-main";
    const top = document.createElement("div");
    top.className = "skill-top";
    const idEl = document.createElement("span");
    idEl.className = "skill-id";
    idEl.textContent = skill.id;
    const catBadge = document.createElement("span");
    catBadge.className = "badge cat";
    catBadge.textContent = skill.category || "otros";
    const tokenBadge = document.createElement("span");
    tokenBadge.className = "badge";
    tokenBadge.textContent = `${formatTokens(skill.descriptionTokens)} tok/sesión`;
    tokenBadge.title = "Costo estimado de nombre + descripción por sesión";
    top.append(idEl, catBadge, tokenBadge);
    if (skill.broken) {
      const warn = document.createElement("span");
      warn.className = "badge warn";
      warn.textContent = skill.missingDescription ? "sin descripción" : "descripción >1024";
      warn.title = "Revisa el frontmatter de esta skill";
      top.appendChild(warn);
    }
    const desc = document.createElement("div");
    desc.className = "skill-desc";
    desc.textContent = skill.description || "(sin descripción)";
    main.append(top, desc);

    const tag = document.createElement("span");
    tag.className = `state-tag${active ? " on" : ""}`;
    tag.textContent = active ? "Activa" : "Inactiva";

    row.append(switchWrap, main, tag);
    frag.appendChild(row);
  }
  els.list.appendChild(frag);
  els.list.scrollTop = prevScroll;
}

function skillUsageAllTime(id) {
  let count = 0;
  let last = 0;
  for (const event of state.usageEvents) {
    if (event.event === "skill_loaded" && event.skillId === id) {
      count += 1;
      const ts = Date.parse(event.ts);
      if (Number.isFinite(ts)) last = Math.max(last, ts);
    }
  }
  return { count, last };
}

function renderDetail() {
  els.detailBody.innerHTML = "";
  const skill = selectedSkill();
  if (!skill) {
    const empty = document.createElement("div");
    empty.className = "detail-empty";
    empty.textContent = "Selecciona una skill para ver su detalle y su SKILL.md.";
    els.detailBody.appendChild(empty);
    return;
  }
  const active = state.active.has(skill.id);

  const title = document.createElement("div");
  title.className = "detail-title";
  title.textContent = skill.id;

  const desc = document.createElement("div");
  desc.className = "detail-desc";
  desc.textContent = skill.description || "(sin descripción)";

  if (skill.broken) {
    const warn = document.createElement("div");
    warn.className = "error-banner";
    warn.style.fontSize = "11.5px";
    warn.textContent = skill.missingDescription
      ? "Esta skill no tiene descripción en el frontmatter; no se anunciará correctamente al modelo."
      : "La descripción supera 1024 caracteres; OpenCode podría omitirla o fallar al cargarla.";
    els.detailBody.append(title, warn, desc);
  } else {
    els.detailBody.append(title, desc);
  }

  const usage = skillUsageAllTime(skill.id);
  const dl = document.createElement("dl");
  dl.className = "meta-grid";
  const rows = [
    ["Estado", active ? "Activa (visible al modelo)" : "Inactiva (oculta, 0 tokens)"],
    ["Tokens", `${formatTokens(skill.descriptionTokens)} por sesión · cuerpo ${formatTokens(skill.bodyTokens)}`],
    ["Uso", usage.count ? `${usage.count} invocación${usage.count === 1 ? "" : "es"} · ${formatLastUsed(usage.last)}` : "Sin registros de uso"],
    ["Categoría", skill.category || "otros"],
    ["Licencia", skill.license || "—"],
    ["Origen", skill.origin || "—"],
  ];
  if (skill.tip) rows.push(["Tip", skill.tip]);
  rows.push(["Ruta", `${state.bankPath}/skills/${skill.id}`]);
  for (const [label, value] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    dl.append(dt, dd);
  }
  els.detailBody.appendChild(dl);

  const actions = document.createElement("div");
  actions.className = "detail-actions";
  const invokeBtn = document.createElement("button");
  invokeBtn.type = "button";
  invokeBtn.className = "btn primary";
  invokeBtn.textContent = "Invocar bajo demanda";
  invokeBtn.disabled = !state.directory;
  invokeBtn.title = "Coloca las instrucciones de esta skill en el cuadro de chat sin enviarlas";
  invokeBtn.addEventListener("click", () => invokeSkill(skill));
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn";
  copyBtn.textContent = "Copiar ID";
  copyBtn.addEventListener("click", () => copyId(skill));
  actions.append(invokeBtn, copyBtn);
  els.detailBody.appendChild(actions);

  const hint = document.createElement("div");
  hint.className = "detail-hint";
  hint.textContent = active
    ? "Activa: OpenCode la anuncia al modelo y puede cargarla automáticamente. Invocar la carga manualmente en el chat."
    : "Inactiva: no se anuncia al modelo (0 tokens). Invocar coloca sus instrucciones en el cuadro de chat sin enviarlas.";
  els.detailBody.appendChild(hint);

  const previewLabel = document.createElement("div");
  previewLabel.className = "section-label";
  previewLabel.textContent = "Vista previa · SKILL.md";
  els.detailBody.appendChild(previewLabel);

  if (state.previewLoading && state.previewId === skill.id) {
    const loading = document.createElement("div");
    loading.className = "hint";
    loading.textContent = "Cargando SKILL.md...";
    els.detailBody.appendChild(loading);
  } else if (state.previewError && state.previewId === skill.id) {
    const err = document.createElement("div");
    err.className = "error-banner";
    err.textContent = state.previewError;
    els.detailBody.appendChild(err);
  } else {
    const pre = document.createElement("pre");
    pre.className = "preview";
    pre.textContent = state.previewId === skill.id ? state.previewContent : "";
    els.detailBody.appendChild(pre);
  }
}

function renderProject() {
  els.projectContent.innerHTML = "";
  if (!state.directory) {
    const empty = document.createElement("div");
    empty.className = "detail-empty";
    empty.textContent = "Abre un proyecto para detectar sus skills y cruzarlas con el banco.";
    els.projectContent.appendChild(empty);
    return;
  }
  const { external, matched, unreadable } = state.discovered;
  const unmanaged = external.filter((s) => !state.managedExternal.has(s.id));

  if (external.length) {
    const banner = document.createElement("div");
    banner.className = "proj-banner";
    const b = document.createElement("b");
    b.textContent = unmanaged.length
      ? `${unmanaged.length} skill${unmanaged.length === 1 ? "" : "s"} del proyecto fuera de tu banco`
      : "Todas las skills externas detectadas están autorizadas";
    const span = document.createElement("span");
    span.textContent =
      "Puedes autorizar a Skills Bank para gestionar su visibilidad y consumo. Gestionar solo añade/quita reglas de permiso; no modifica archivos de las skills.";
    banner.append(b, span);
    els.projectContent.appendChild(banner);
  } else {
    const ok = document.createElement("div");
    ok.className = "proj-banner";
    ok.innerHTML = "<b>Sin skills externas detectadas</b><span>Se revisaron .opencode/skills, .claude/skills, .agents/skills y las rutas locales configuradas.</span>";
    els.projectContent.appendChild(ok);
  }

  if (external.length) {
    const label = document.createElement("div");
    label.className = "proj-section-title";
    label.textContent = `Skills del proyecto fuera del banco (${external.length})`;
    els.projectContent.appendChild(label);
    const list = document.createElement("div");
    list.className = "proj-list";
    for (const skill of external) {
      const managed = state.managedExternal.has(skill.id);
      const active = state.active.has(skill.id);
      const card = document.createElement("div");
      card.className = "proj-item";

      const head = document.createElement("div");
      head.className = "proj-head";
      const idEl = document.createElement("span");
      idEl.className = "skill-id";
      idEl.textContent = skill.id;
      const badges = document.createElement("div");
      badges.className = "skill-top";
      const stateBadge = document.createElement("span");
      stateBadge.className = `badge ${managed ? "ok" : "warn"}`;
      stateBadge.textContent = managed ? "Gestionada" : "Sin gestionar";
      const tokenBadge = document.createElement("span");
      tokenBadge.className = "badge";
      tokenBadge.textContent = `${formatTokens(skill.descriptionTokens)} tok/sesión`;
      badges.append(stateBadge, tokenBadge);
      head.append(idEl, badges);

      const source = document.createElement("div");
      source.className = "proj-source";
      source.textContent = `${skill.path} · ${formatTokens(skill.bodyTokens)} tok de cuerpo`;

      const desc = document.createElement("div");
      desc.className = "pkg-desc";
      desc.textContent = skill.description || "(sin descripción)";

      const row = document.createElement("div");
      row.className = "proj-row";
      if (managed) {
        const tag = document.createElement("span");
        tag.className = `state-tag${active ? " on" : ""}`;
        tag.textContent = active ? "Activa" : "Inactiva";
        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = `switch${active ? " on" : ""}`;
        sw.setAttribute("role", "switch");
        sw.setAttribute("aria-checked", String(active));
        sw.setAttribute("aria-label", `${active ? "Desactivar" : "Activar"} ${skill.id}`);
        sw.disabled = state.saving;
        sw.addEventListener("click", () => toggleExternal(skill.id, !active));
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "btn small";
        revoke.textContent = "Dejar de gestionar";
        revoke.title = "Quita las reglas de permiso de esta skill y olvida el consentimiento";
        revoke.disabled = state.saving;
        revoke.addEventListener("click", () => revokeExternal(skill.id));
        row.append(tag, sw, revoke);
      } else {
        const note = document.createElement("span");
        note.className = "proj-note";
        note.textContent = "No se modifica hasta que lo autorices.";
        const allow = document.createElement("button");
        allow.type = "button";
        allow.className = "btn small primary";
        allow.textContent = "Permitir gestión";
        allow.disabled = state.saving;
        allow.addEventListener("click", () => permitExternal(skill.id));
        row.append(note, allow);
      }
      card.append(head, source, desc, row);
      list.appendChild(card);
    }
    els.projectContent.appendChild(list);
  }

  if (matched.length) {
    const label = document.createElement("div");
    label.className = "proj-section-title";
    label.textContent = `También en tu banco (${matched.length})`;
    els.projectContent.appendChild(label);
    const list = document.createElement("div");
    list.className = "proj-list";
    for (const skill of matched) {
      const card = document.createElement("div");
      card.className = "proj-item";
      const head = document.createElement("div");
      head.className = "proj-head";
      const idEl = document.createElement("span");
      idEl.className = "skill-id";
      idEl.textContent = skill.id;
      const badge = document.createElement("span");
      badge.className = "badge ok";
      badge.textContent = "Cubierta por el banco";
      head.append(idEl, badge);
      const source = document.createElement("div");
      source.className = "proj-source";
      source.textContent = skill.path;
      const note = document.createElement("div");
      note.className = "proj-note";
      note.textContent = "Existe en el proyecto y en el banco; las reglas de Skills Bank controlan el ID desde el banco.";
      card.append(head, source, note);
      list.appendChild(card);
    }
    els.projectContent.appendChild(list);
  }

  if (unreadable.length) {
    const label = document.createElement("div");
    label.className = "proj-section-title";
    label.textContent = `Fuentes no legibles (${unreadable.length})`;
    els.projectContent.appendChild(label);
    const list = document.createElement("div");
    list.className = "proj-list";
    for (const item of unreadable) {
      const card = document.createElement("div");
      card.className = "proj-item";
      const source = document.createElement("div");
      source.className = "proj-source";
      source.textContent = item.source;
      const reason = document.createElement("div");
      reason.className = "proj-note";
      reason.textContent = item.reason;
      card.append(source, reason);
      list.appendChild(card);
    }
    els.projectContent.appendChild(list);
  }
}

function renderUsage() {
  els.usageContent.innerHTML = "";
  const compact = state.layout === "compact";
  const effectiveScope = state.directory ? state.usageScope : "all";
  const skillsById = Object.fromEntries(state.skills.map((skill) => [skill.id, skill]));
  const agg = aggregateUsage(state.usageEvents, {
    skillsById,
    project: state.directory,
    scope: effectiveScope,
    rangeDays: state.usageRange,
    now: Date.now(),
  });

  const controls = document.createElement("div");
  controls.className = "usage-controls";
  const period = document.createElement("select");
  period.className = "text-input";
  period.style.flex = "0 0 auto";
  period.setAttribute("aria-label", "Periodo de uso");
  for (const days of [7, 30, 90]) {
    const opt = document.createElement("option");
    opt.value = String(days);
    opt.textContent = `Últimos ${days} días`;
    opt.selected = state.usageRange === days;
    period.appendChild(opt);
  }
  period.addEventListener("change", () => {
    state.usageRange = Number(period.value);
    saveUiState();
    renderAll();
  });
  const scope = document.createElement("select");
  scope.className = "text-input";
  scope.style.flex = "0 0 auto";
  scope.setAttribute("aria-label", "Alcance de uso");
  const optProject = document.createElement("option");
  optProject.value = "project";
  optProject.textContent = "Proyecto actual";
  optProject.disabled = !state.directory;
  optProject.selected = effectiveScope === "project";
  const optAll = document.createElement("option");
  optAll.value = "all";
  optAll.textContent = "Todos los proyectos";
  optAll.selected = effectiveScope === "all";
  scope.append(optProject, optAll);
  scope.addEventListener("change", () => {
    state.usageScope = scope.value;
    saveUiState();
    renderAll();
  });
  const refreshUsage = document.createElement("button");
  refreshUsage.type = "button";
  refreshUsage.className = "btn small";
  refreshUsage.textContent = "Actualizar uso";
  refreshUsage.addEventListener("click", async () => {
    await loadUsageRaw();
    renderAll();
    showToast("Historial de uso recargado.", "info");
  });
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn small danger";
  clearBtn.textContent = state.clearArmed ? "¿Confirmar borrado?" : "Borrar historial";
  clearBtn.title = "Elimina el historial local de uso (no afecta a las skills)";
  clearBtn.addEventListener("click", async () => {
    if (!state.clearArmed) {
      state.clearArmed = true;
      renderUsage();
      if (clearTimer) clearTimeout(clearTimer);
      clearTimer = setTimeout(() => {
        state.clearArmed = false;
        if (!els.usagePane.hidden) renderUsage();
      }, 4000);
      return;
    }
    state.clearArmed = false;
    try {
      await clearUsageEvents(host);
      await loadUsageRaw();
      showToast("Historial de uso borrado.", "info");
    } catch (error) {
      showToast(`No se pudo borrar el historial: ${errorText(error)}`, "error");
    }
    renderAll();
  });
  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "btn small";
  importBtn.textContent = state.importing ? "Importando..." : "Importar historial";
  importBtn.title = "Lee la base local de OpenCode e importa las llamadas históricas a skills del banco";
  importBtn.disabled = state.importing || state.loading;
  importBtn.addEventListener("click", () => void importHistory());
  controls.append(period, scope, importBtn, refreshUsage, clearBtn);
  els.usageContent.appendChild(controls);

  if (state.usageErrors.length) {
    const warn = document.createElement("div");
    warn.className = "error-banner";
    warn.textContent = `No se pudo leer parte del historial local: ${state.usageErrors.join(" · ")}`;
    els.usageContent.appendChild(warn);
  }

  const activeSkills = state.skills.filter((skill) => state.active.has(skill.id));
  const unusedActive = activeSkills.filter((skill) => !agg.bySkill.has(skill.id));
  const unusedTokens = unusedActive.reduce((sum, skill) => sum + skill.descriptionTokens, 0);
  const top = agg.topSkills[0];

  const cards = document.createElement("div");
  cards.className = "usage-cards";
  const makeCard = (label, value, sub) => {
    const card = document.createElement("div");
    card.className = "usage-card";
    const span = document.createElement("span");
    span.textContent = label;
    const b = document.createElement("b");
    b.textContent = value;
    const small = document.createElement("small");
    small.textContent = sub;
    card.append(span, b, small);
    return card;
  };
  cards.append(
    makeCard("Invocaciones", String(agg.totalLoads), `${agg.autoCount} auto · ${agg.manualCount} manual`),
    makeCard("Skill más usada", top ? top.id : "—", top ? `${top.total} usos · ${formatTokens(top.estTokens)} tok est.` : "sin registros en el periodo"),
    makeCard(
      "Activas sin uso",
      String(unusedActive.length),
      unusedActive.length ? `ahorrarías ${formatTokens(unusedTokens)}/sesión` : "sin skills activas sin uso",
    ),
  );
  els.usageContent.appendChild(cards);

  if (!agg.totalLoads) {
    const empty = document.createElement("div");
    empty.className = "usage-box";
    const msg = document.createElement("div");
    msg.className = "insight";
    msg.innerHTML =
      "<b>Aún no hay invocaciones registradas en este periodo.</b><br>Las invocaciones manuales desde <b>Invocar</b> se registran siempre. Para registrar también las cargas automáticas que hace el modelo, instala la extensión con permiso de <b>Añadir un plugin a OpenCode</b> y vuelve a abrir OpenCode. Para importar el historial anterior pulsa <b>Importar historial</b>.";
    empty.appendChild(msg);
    els.usageContent.appendChild(empty);
  } else {
    const insights = [];
    if (unusedActive.length) {
      insights.push(
        `<b>${unusedActive.length} skill${unusedActive.length === 1 ? "" : "s"} activa${unusedActive.length === 1 ? "" : "s"} sin uso</b> en ${agg.rangeDays} días: ${unusedActive
          .slice(0, 5)
          .map((s) => s.id)
          .join(", ")}${unusedActive.length > 5 ? "…" : ""}. Podrías desactivarla${unusedActive.length === 1 ? "" : "s"} para ahorrar ~${unusedTokens} tokens/sesión.`,
      );
    }
    const manualInactive = agg.ranking.filter((r) => r.manual > 0 && !state.active.has(r.id));
    if (manualInactive.length) {
      insights.push(
        `<b>Uso manual en skills inactivas:</b> ${manualInactive
          .slice(0, 5)
          .map((r) => r.id)
          .join(", ")}. Podrías activarlas si las usas con frecuencia.`,
      );
    }
    if (insights.length) {
      const box = document.createElement("div");
      box.className = "usage-box";
      const title = document.createElement("h3");
      title.textContent = "Sugerencias";
      box.appendChild(title);
      for (const text of insights) {
        const p = document.createElement("div");
        p.className = "insight";
        p.innerHTML = text;
        box.appendChild(p);
      }
      els.usageContent.appendChild(box);
    }

    const grid = document.createElement("div");
    grid.className = "usage-grid";

    const rankBox = document.createElement("div");
    rankBox.className = "usage-box";
    const rankTitle = document.createElement("h3");
    rankTitle.textContent = "Ranking de uso";
    rankBox.appendChild(rankTitle);
    const maxCount = Math.max(1, ...agg.ranking.map((r) => r.total));
    for (const item of agg.ranking.slice(0, compact ? 8 : 15)) {
      const row = document.createElement("div");
      row.className = "rank-row";
      const name = document.createElement("span");
      name.className = "rank-name";
      name.textContent = item.id;
      const meta = document.createElement("span");
      meta.className = "rank-meta";
      meta.textContent = `${item.total} usos · ${formatTokens(item.estTokens)} tok · ${formatLastUsed(item.lastUsed)}`;
      const bar = document.createElement("div");
      bar.className = "rank-bar";
      const fill = document.createElement("i");
      fill.style.width = `${Math.max(4, Math.round((item.total / maxCount) * 100))}%`;
      bar.appendChild(fill);
      row.append(name, meta, bar);
      rankBox.appendChild(row);
    }
    grid.appendChild(rankBox);

    const rightCol = document.createElement("div");
    rightCol.style.display = "flex";
    rightCol.style.flexDirection = "column";
    rightCol.style.gap = "8px";
    rightCol.style.minWidth = "0";

    const heatBox = document.createElement("div");
    heatBox.className = "usage-box";
    const heatTitle = document.createElement("h3");
    heatTitle.textContent = "¿En qué momentos? (hora local)";
    heatBox.appendChild(heatTitle);
    const heatWrap = document.createElement("div");
    heatWrap.className = "heatmap-wrap";
    const heat = document.createElement("div");
    heat.className = "heatmap";
    const dayLabels = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
    const maxHeat = Math.max(1, ...agg.heatmap.flat());
    for (let d = 0; d < 7; d++) {
      const label = document.createElement("span");
      label.className = "heat-label";
      label.textContent = dayLabels[d];
      heat.appendChild(label);
      for (let h = 0; h < 24; h++) {
        const value = agg.heatmap[d][h];
        const cell = document.createElement("span");
        cell.className = `heat-cell${value ? " has" : ""}`;
        if (value) {
          const pct = Math.max(22, Math.round((value / maxHeat) * 100));
          cell.style.background = `color-mix(in srgb, var(--accent) ${pct}%, transparent)`;
        }
        cell.title = `${dayLabels[d]} ${String(h).padStart(2, "0")}:00 · ${value} uso${value === 1 ? "" : "s"}`;
        heat.appendChild(cell);
      }
    }
    heatWrap.appendChild(heat);
    const hours = document.createElement("div");
    hours.className = "heat-hours";
    hours.appendChild(document.createElement("span"));
    for (let h = 0; h < 24; h++) {
      const span = document.createElement("span");
      span.textContent = h % 6 === 0 ? String(h) : "";
      span.style.textAlign = "left";
      hours.appendChild(span);
    }
    heatWrap.appendChild(hours);
    heatBox.appendChild(heatWrap);
    rightCol.appendChild(heatBox);

    const trendBox = document.createElement("div");
    trendBox.className = "usage-box";
    const trendTitle = document.createElement("h3");
    trendTitle.textContent = `Tendencia · últimos ${agg.rangeDays} días`;
    trendBox.appendChild(trendTitle);
    const trend = document.createElement("div");
    trend.className = "trend";
    const maxTrend = Math.max(1, ...agg.trend.map((d) => d.count));
    for (const point of agg.trend) {
      const col = document.createElement("div");
      col.className = "trend-col";
      const bar = document.createElement("div");
      bar.className = "trend-bar";
      const pct = point.count ? Math.max(4, Math.round((point.count / maxTrend) * 100)) : 0;
      bar.style.height = `${Math.max(2, Math.round((pct / 100) * 78))}px`;
      bar.style.opacity = point.count ? "0.85" : "0.18";
      col.title = `${point.day} · ${point.count} uso${point.count === 1 ? "" : "s"}`;
      const day = document.createElement("span");
      day.className = "trend-day";
      day.textContent = point.day.slice(5);
      col.append(bar, day);
      trend.appendChild(col);
    }
    trendBox.appendChild(trend);
    rightCol.appendChild(trendBox);

    grid.appendChild(rightCol);
    els.usageContent.appendChild(grid);
  }

  const footnote = document.createElement("div");
  footnote.className = "hint";
  footnote.textContent =
    "Historial local en ~/.opencode-skills-bank/usage (solo IDs de skill, hora, proyecto, sesión y origen; nunca prompts ni contenido). Retención: 90 días. Historial anterior importable con el botón Importar historial.";
  els.usageContent.appendChild(footnote);
}

function renderControls() {
  const noProject = !state.directory;
  const busy = state.saving || state.loading;
  els.activateVisible.disabled = busy || noProject;
  els.deactivateVisible.disabled = busy || noProject;
  els.deactivateAll.disabled = busy || noProject || state.active.size === 0;
  els.undoBtn.hidden = !state.undo;
  els.undoBtn.disabled = busy || noProject;
  els.saveBank.disabled = state.saving;
  els.reloadBank.disabled = state.loading;
  els.sortSelect.value = state.sort;
  els.categorySelect.value = state.categoryFilter;
  if (document.activeElement !== els.search) els.search.value = state.query;
}

function renderAll() {
  renderVisibility();
  renderError();
  renderKpis();
  renderStateFilters();
  renderCategoryOptions();
  renderPackages();
  renderList();
  renderDetail();
  renderProject();
  if (!els.usagePane.hidden) renderUsage();
  renderControls();
}

els.saveBank.addEventListener("click", saveBankPath);
els.reloadBank.addEventListener("click", () => {
  void loadAll();
});
els.refreshBtn.addEventListener("click", () => {
  void loadAll();
});
els.bankBtn.addEventListener("click", () => {
  const next = els.bankPanel.hidden;
  els.bankPanel.hidden = !next;
  els.bankBtn.setAttribute("aria-expanded", String(next));
});
els.helpBtn.addEventListener("click", () => {
  const next = els.helpPanel.hidden;
  els.helpPanel.hidden = !next;
  els.helpBtn.setAttribute("aria-expanded", String(next));
});
els.search.addEventListener("input", () => {
  state.query = els.search.value;
  saveUiState();
  renderList();
  renderControls();
});
els.categorySelect.addEventListener("change", () => {
  state.categoryFilter = els.categorySelect.value;
  saveUiState();
  renderAll();
});
els.sortSelect.addEventListener("change", () => {
  state.sort = els.sortSelect.value;
  saveUiState();
  renderAll();
});
els.activateVisible.addEventListener("click", () => setVisibleActive(true));
els.deactivateVisible.addEventListener("click", () => setVisibleActive(false));
els.deactivateAll.addEventListener("click", deactivateAll);
els.undoBtn.addEventListener("click", undoActive);
els.closeDetail.addEventListener("click", closeDetail);

for (const btn of els.compactTabs.querySelectorAll("[data-ctab]")) {
  btn.addEventListener("click", () => {
    state.compactTab = btn.dataset.ctab;
    state.detailOpen = false;
    saveUiState();
    if (state.compactTab === "usage") void loadUsageRaw().then(() => renderAll());
    else renderAll();
  });
}
for (const btn of els.expandedTabs.querySelectorAll("[data-etab]")) {
  btn.addEventListener("click", () => {
    state.expandedTab = btn.dataset.etab;
    saveUiState();
    if (state.expandedTab === "usage") void loadUsageRaw().then(() => renderAll());
    else renderAll();
  });
}
window.addEventListener("resize", () => {
  const changed = updateLayout(state.surface);
  if (changed) renderAll();
});

async function init() {
  if (!state.uiLoaded) {
    state.uiLoaded = true;
    try {
      const saved = await host.storage.get("uiState");
      if (saved && typeof saved === "object") {
        if (["skills", "packages", "project", "usage"].includes(saved.compactTab)) state.compactTab = saved.compactTab;
        if (["manage", "project", "usage"].includes(saved.expandedTab)) state.expandedTab = saved.expandedTab;
        if (typeof saved.query === "string") state.query = saved.query;
        if (["all", "active", "inactive"].includes(saved.stateFilter)) state.stateFilter = saved.stateFilter;
        if (typeof saved.categoryFilter === "string") state.categoryFilter = saved.categoryFilter;
        if (["name", "tokens", "active"].includes(saved.sort)) state.sort = saved.sort;
        if (typeof saved.selectedId === "string" || saved.selectedId === null) state.selectedId = saved.selectedId;
        if ([7, 30, 90].includes(Number(saved.usageRange))) state.usageRange = Number(saved.usageRange);
        if (["project", "all"].includes(saved.usageScope)) state.usageScope = saved.usageScope;
        els.search.value = state.query;
      }
    } catch {
      /* storage opcional */
    }
  }
  await loadAll();
}

host.onReady((ctx) => {
  applyHostReady(ctx, document.documentElement);
  updateLayout(ctx.surface);
  els.project.textContent = ctx.directory || "Sin proyecto abierto";
  const changed = state.directory !== ctx.directory;
  state.directory = ctx.directory;
  if (changed || !state.initialized) {
    state.initialized = true;
    state.detailOpen = false;
    void init();
  } else {
    renderAll();
  }
});

updateLayout("page");
renderAll();
