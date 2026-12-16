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
const DAY_NAMES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const els = {
  project: document.querySelector("#project"),
  helpBtn: document.querySelector("#helpBtn"),
  helpClose: document.querySelector("#helpClose"),
  bankBtn: document.querySelector("#bankBtn"),
  bankClose: document.querySelector("#bankClose"),
  refreshBtn: document.querySelector("#refreshBtn"),
  bankPanel: document.querySelector("#bankPanel"),
  bankPath: document.querySelector("#bankPath"),
  bankError: document.querySelector("#bankError"),
  saveBank: document.querySelector("#saveBank"),
  reloadBank: document.querySelector("#reloadBank"),
  helpPanel: document.querySelector("#helpPanel"),
  configPathLabel: document.querySelector("#configPathLabel"),
  error: document.querySelector("#error"),
  errorTitle: document.querySelector("#errorTitle"),
  errorText: document.querySelector("#errorText"),
  errorDetails: document.querySelector("#errorDetails"),
  errorCode: document.querySelector("#errorCode"),
  errorRetry: document.querySelector("#errorRetry"),
  errorDismiss: document.querySelector("#errorDismiss"),
  projectNotice: document.querySelector("#projectNotice"),
  compactSummary: document.querySelector("#compactSummary"),
  cActive: document.querySelector("#cActive"),
  cTotal: document.querySelector("#cTotal"),
  cTokens: document.querySelector("#cTokens"),
  cSavings: document.querySelector("#cSavings"),
  cBudget: document.querySelector("#cBudget"),
  cMeter: document.querySelector("#cMeter"),
  cMeterWrap: document.querySelector("#cMeterWrap"),
  kpis: document.querySelector("#kpis"),
  kpiActive: document.querySelector("#kpiActive"),
  kpiActiveSub: document.querySelector("#kpiActiveSub"),
  kpiTokensCard: document.querySelector("#kpiTokensCard"),
  kpiBudgetBadge: document.querySelector("#kpiBudgetBadge"),
  kpiTokens: document.querySelector("#kpiTokens"),
  kpiTokensSub: document.querySelector("#kpiTokensSub"),
  kpiMeter: document.querySelector("#kpiMeter"),
  kpiMeterWrap: document.querySelector("#kpiMeterWrap"),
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
  bulkMenu: document.querySelector("#bulkMenu"),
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
  confirmDialog: document.querySelector("#confirmDialog"),
  confirmTitle: document.querySelector("#confirmTitle"),
  confirmBody: document.querySelector("#confirmBody"),
  confirmOk: document.querySelector("#confirmOk"),
  confirmCancel: document.querySelector("#confirmCancel"),
  toast: document.querySelector("#toast"),
  toastMsg: document.querySelector("#toastMsg"),
  toastAction: document.querySelector("#toastAction"),
  toastClose: document.querySelector("#toastClose"),
};

const state = {
  directory: null,
  surface: "page",
  layout: "expanded",
  bankPath: DEFAULT_BANK,
  initialized: false,
  loadedOnce: false,
  uiLoaded: false,
  loading: false,
  saving: false,
  invoking: false,
  error: "",
  errorTitle: "",
  errorRetry: null,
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
  usageSlot: null,
  usageDay: null,
  usageLoading: false,
  importing: false,
  undo: null,
  toastTimer: null,
  toastActionHandler: null,
};

let uiSaveTimer = null;
let pendingFocusKey = null;

function formatTokens(n) {
  const value = Math.max(0, Number(n) || 0);
  if (value >= 1000) return `~${new Intl.NumberFormat("es", { maximumFractionDigits: 1 }).format(value / 1000)}k`;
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

function setError(message, options = {}) {
  state.error = message || "";
  state.errorTitle = options.title || "";
  state.errorRetry = typeof options.onRetry === "function" ? options.onRetry : null;
}

function hideToast() {
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = null;
  state.toastActionHandler = null;
  els.toast.hidden = true;
  els.toastAction.hidden = true;
}

function showToast(message, kind = "info", options = {}) {
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastMsg.textContent = message;
  els.toast.dataset.kind = kind;
  els.toast.setAttribute("role", kind === "error" ? "alert" : "status");
  state.toastActionHandler = typeof options.onAction === "function" ? options.onAction : null;
  if (options.actionLabel && state.toastActionHandler) {
    els.toastAction.textContent = options.actionLabel;
    els.toastAction.hidden = false;
  } else {
    els.toastAction.hidden = true;
  }
  els.toast.hidden = false;
  const duration = options.duration || (kind === "error" ? 8000 : 5000);
  state.toastTimer = setTimeout(hideToast, duration);
}

function confirmAction({ title, body, confirmLabel = "Confirmar", danger = false }) {
  return new Promise((resolve) => {
    els.confirmTitle.textContent = title;
    els.confirmBody.textContent = body;
    els.confirmOk.textContent = confirmLabel;
    els.confirmOk.className = `btn ${danger ? "danger-solid" : "primary"}`;
    els.confirmDialog.returnValue = "cancel";
    const onClose = () => {
      els.confirmDialog.removeEventListener("close", onClose);
      resolve(els.confirmDialog.returnValue === "confirm");
    };
    els.confirmDialog.addEventListener("close", onClose);
    if (typeof els.confirmDialog.showModal === "function") els.confirmDialog.showModal();
    else resolve(false);
  });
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

function managedExternalSkills() {
  return state.discovered.external.filter((skill) => state.managedExternal.has(skill.id));
}

function allProjectSkills() {
  return [...state.skills, ...managedExternalSkills()];
}

function activeEntries() {
  return allProjectSkills().filter((skill) => state.active.has(skill.id));
}

function activeTokensFor(entries) {
  return entries.reduce((sum, skill) => sum + (Number(skill.descriptionTokens) || 0), 0);
}

function budgetInfo(tokens) {
  if (tokens > BUDGET_BAD) return { key: "bad", label: "Alto" };
  if (tokens > BUDGET_WARN) return { key: "warn", label: "Cerca del límite" };
  return { key: "ok", label: "Óptimo" };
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
    setError(errorText(error), {
      title: "No se pudo cargar el banco o la configuración",
      onRetry: () => void loadAll(),
    });
  } finally {
    state.loading = false;
    state.loadedOnce = true;
    renderAll();
  }
}

async function saveBankPath() {
  if (state.saving) return;
  state.saving = true;
  state.error = "";
  els.bankError.hidden = true;
  try {
    let next;
    try {
      next = normalizeBankPath(els.bankPath.value);
    } catch (error) {
      els.bankError.hidden = false;
      els.bankError.textContent = errorText(error);
      els.bankPath.focus();
      return;
    }
    const info = await host.stat(`${next}/skills`);
    if (info.kind !== "directory") throw new Error(`No existe la carpeta ${next}/skills`);
    await host.storage.set("bankPath", next);
    state.bankPath = next;
    showToast("Ruta del banco guardada.", "success");
    closePanels();
    await loadAll();
  } catch (error) {
    els.bankError.hidden = false;
    els.bankError.textContent = errorText(error);
    els.bankPath.focus();
  } finally {
    state.saving = false;
    renderAll();
  }
}

async function persistActive(nextActive, options = {}) {
  if (!state.directory) {
    setError("Abre un proyecto para activar skills.", { title: "Sin proyecto abierto" });
    renderAll();
    return false;
  }
  if (state.saving) return false;
  state.saving = true;
  state.error = "";
  state.errorTitle = "";
  state.errorRetry = null;
  const previous = new Set(state.active);
  const previousManaged = new Set(state.managedExternal);
  const managed = options.managedOverride || state.managedExternal;
  renderAll();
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
    state.undo = options.clearUndo
      ? null
      : { active: previous, managed: previousManaged, selectedId: state.selectedId };
    const count = activeEntries().length;
    if (!options.silent) {
      showToast(`Configuración aplicada: ${count} skill${count === 1 ? "" : "s"} activa${count === 1 ? "" : "s"}.`, "success", {
        actionLabel: state.undo ? "Deshacer" : undefined,
        onAction: state.undo ? () => undoActive() : undefined,
        duration: 7000,
      });
    }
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
    setError(errorText(error), { title: "No se pudo guardar la configuración del proyecto. No se aplicó ningún cambio." });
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
  const visible = filteredSkills();
  const next = new Set(state.active);
  for (const skill of visible) {
    if (active) next.add(skill.id);
    else next.delete(skill.id);
  }
  const changed = visible.some((skill) => state.active.has(skill.id) !== active);
  if (!changed) {
    showToast(active ? "Todas las skills visibles ya están activas." : "Todas las skills visibles ya están inactivas.", "info");
    return;
  }
  const ok = await persistActive(next, { silent: true });
  if (ok) {
    showToast(
      `${active ? "Activadas" : "Desactivadas"} ${visible.length} skill${visible.length === 1 ? "" : "s"} visibles.`,
      "success",
      { actionLabel: "Deshacer", onAction: () => undoActive(), duration: 7000 },
    );
  }
}

async function deactivateAll() {
  const active = activeEntries();
  if (!active.length) return;
  const okConfirm = await confirmAction({
    title: "¿Desactivar todas las skills activas?",
    body: `Se desactivarán ${active.length} skill${active.length === 1 ? "" : "s"} (incluidas las externas gestionadas).\nCoste actual: ${formatTokens(activeTokensFor(active))} tok/sesión.`,
    confirmLabel: "Desactivar todas",
    danger: true,
  });
  if (!okConfirm) return;
  const ok = await persistActive(new Set(), { silent: true });
  if (ok) {
    showToast("Todas las skills quedaron inactivas.", "success", {
      actionLabel: "Deshacer",
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
}

async function undoActive() {
  if (!state.undo) return;
  const snapshot = state.undo;
  const targetActive = new Set(snapshot.active);
  const targetManaged = new Set(snapshot.managed);
  const ok = await persistActive(targetActive, {
    clearUndo: true,
    managedOverride: targetManaged,
    silent: true,
  });
  if (ok) showToast("Cambios deshechos.", "success");
}

async function applyPackage(name, mode) {
  const pkg = state.packages[name];
  if (!pkg || !Array.isArray(pkg.skills)) return;
  const validIds = new Set(state.skills.map((s) => s.id));
  const ids = pkg.skills.filter((id) => typeof id === "string" && validIds.has(id));
  if (!ids.length) return;
  const bankIds = new Set(state.skills.map((s) => s.id));
  const currentBankActive = state.skills.filter((s) => state.active.has(s.id));
  let next;
  if (mode === "replace") {
    const targetSet = new Set(ids);
    const removed = currentBankActive.filter((s) => !targetSet.has(s.id));
    const added = state.skills.filter((s) => targetSet.has(s.id) && !state.active.has(s.id));
    if (!removed.length && !added.length) {
      showToast(`El paquete «${name}» ya está activo completo.`, "info");
      return;
    }
    const externalActive = managedExternalSkills().filter((s) => state.active.has(s.id));
    const before = activeTokensFor([...currentBankActive, ...externalActive]);
    const after = activeTokensFor([...state.skills.filter((s) => targetSet.has(s.id)), ...externalActive]);
    const delta = after - before;
    const okConfirm = await confirmAction({
      title: `¿Reemplazar las skills activas del banco por «${name}»?`,
      body: `Se desactivarán ${removed.length} skill${removed.length === 1 ? "" : "s"} del banco y se activarán ${added.length}.\nCoste estimado: ${formatTokens(after)} tok/sesión (antes ${formatTokens(before)}; ${delta >= 0 ? "+" : "−"}${formatTokens(Math.abs(delta))}).\nLas skills externas gestionadas no se modifican.`,
      confirmLabel: "Reemplazar",
    });
    if (!okConfirm) return;
    next = new Set([...state.active].filter((id) => !bankIds.has(id)));
    for (const id of ids) next.add(id);
  } else {
    next = new Set([...state.active, ...ids]);
  }
  const ok = await persistActive(next, { silent: true });
  if (ok) {
    showToast(`Paquete «${name}» ${mode === "replace" ? "aplicado" : "sumado"}.`, "success", {
      actionLabel: "Deshacer",
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
}

async function permitExternal(id) {
  const nextManaged = new Set(state.managedExternal);
  nextManaged.add(id);
  const ok = await persistActive(new Set(state.active), { managedOverride: nextManaged, silent: true });
  if (ok) {
    showToast(`Gestión permitida para «${id}». Queda inactiva (0 tokens); actívala con el switch.`, "success", {
      actionLabel: "Deshacer",
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
}

async function revokeExternal(id) {
  const okConfirm = await confirmAction({
    title: `¿Dejar de gestionar «${id}»?`,
    body: "Se quitarán sus reglas allow/deny y dejará de estar activa desde Skills Bank. La skill volverá a quedar disponible por defecto fuera del control del banco.\nNo se borra ningún archivo de la skill.",
    confirmLabel: "Dejar de gestionar",
    danger: true,
  });
  if (!okConfirm) return;
  const nextManaged = new Set(state.managedExternal);
  nextManaged.delete(id);
  const nextActive = new Set(state.active);
  nextActive.delete(id);
  const ok = await persistActive(nextActive, { managedOverride: nextManaged, removeRuleIds: [id], silent: true });
  if (ok) {
    showToast(`«${id}» ya no es gestionada por Skills Bank.`, "success", {
      actionLabel: "Deshacer",
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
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
  state.previewId = id;
  state.previewContent = "";
  state.previewLoading = true;
  state.previewError = "";
  if (state.layout === "compact") pendingFocusKey = "detail-close";
  saveUiState();
  renderAll();
  void loadPreview(id);
}

function closeDetail() {
  state.detailOpen = false;
  els.detailPane.classList.remove("open");
  if (state.layout === "compact" && state.selectedId) pendingFocusKey = `row:${state.selectedId}`;
  renderAll();
}

async function invokeSkill(skill) {
  if (state.invoking) return;
  state.invoking = true;
  state.error = "";
  state.errorTitle = "";
  state.errorRetry = null;
  renderDetail();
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
    showToast(`Invocación de «${skill.id}» colocada en el chat. Pulsa enviar para aplicarla.`, "success");
  } catch (error) {
    setError(errorText(error), { title: "No se pudo invocar la skill" });
  } finally {
    state.invoking = false;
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
  const compact = state.surface === "panel" || window.matchMedia("(max-width: 1024px)").matches;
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
  els.projectNotice.hidden = Boolean(state.directory);

  const showManage = compact ? state.compactTab === "skills" : state.expandedTab === "manage";
  els.managePane.hidden = !showManage;
  els.packagesPane.hidden = !(compact && state.compactTab === "packages");
  const showProject = compact ? state.compactTab === "project" : state.expandedTab === "project";
  els.projectPane.hidden = !showProject;
  const showUsage = compact ? state.compactTab === "usage" : state.expandedTab === "usage";
  els.usagePane.hidden = !showUsage;

  const detailOpen = compact && showManage && state.detailOpen;
  els.detailPane.classList.toggle("open", detailOpen);
  const content = els.managePane.querySelector(".content");
  if (detailOpen) {
    els.detailPane.setAttribute("role", "dialog");
    els.detailPane.setAttribute("aria-modal", "true");
    els.detailPane.setAttribute("aria-labelledby", "detailTitle");
    content.inert = true;
    els.sidebar.inert = true;
  } else {
    els.detailPane.removeAttribute("role");
    els.detailPane.removeAttribute("aria-modal");
    els.detailPane.removeAttribute("aria-labelledby");
    content.inert = false;
    els.sidebar.inert = false;
  }

  for (const btn of els.compactTabs.querySelectorAll("[data-ctab]")) {
    const active = btn.dataset.ctab === state.compactTab;
    btn.classList.toggle("active", active);
    if (active) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  }
  for (const btn of els.expandedTabs.querySelectorAll("[data-etab]")) {
    const active = btn.dataset.etab === state.expandedTab;
    btn.classList.toggle("active", active);
    if (active) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  }
}

function renderError() {
  if (state.error) {
    els.error.hidden = false;
    els.errorTitle.textContent = state.errorTitle || "No se pudo completar la acción";
    const match = /^([A-Z_]+):\s*(.*)$/.exec(state.error);
    if (match) {
      els.errorText.textContent = match[2];
      els.errorDetails.hidden = false;
      els.errorCode.textContent = match[1];
    } else {
      els.errorText.textContent = state.error;
      els.errorDetails.hidden = true;
      els.errorCode.textContent = "";
    }
    els.errorRetry.hidden = !state.errorRetry;
    els.errorRetry.onclick = state.errorRetry || null;
  } else {
    els.error.hidden = true;
    els.errorRetry.hidden = true;
    els.errorRetry.onclick = null;
  }
}

function renderKpis() {
  const loadingInitial = state.loading && !state.loadedOnce;
  const all = allProjectSkills();
  const total = all.length;
  const activeSkills = activeEntries();
  const activeCount = activeSkills.length;
  const activeTokens = activeTokensFor(activeSkills);
  const totalTokens = activeTokensFor(all);
  const savings = Math.max(0, totalTokens - activeTokens);
  const hiddenCount = Math.max(0, total - activeCount);
  const budget = budgetInfo(activeTokens);

  if (loadingInitial) {
    els.kpiActive.textContent = "—";
    els.kpiActiveSub.textContent = "Cargando banco…";
    els.kpiTokens.textContent = "—";
    els.kpiTokensSub.textContent = "Cargando banco…";
    els.kpiSavings.textContent = "—";
    els.kpiSavingsSub.textContent = "";
    els.kpiPackages.textContent = "—";
    els.kpiPackagesSub.textContent = "Cargando banco…";
    els.cActive.textContent = "—";
    els.cTotal.textContent = "—";
    els.cTokens.textContent = "Cargando banco…";
    els.cSavings.textContent = "—";
    els.cBudget.textContent = "Cargando…";
    els.cBudget.className = "status-pill neutral";
    els.cMeter.style.width = "0%";
    els.kpiBudgetBadge.textContent = "Cargando…";
    els.kpiBudgetBadge.className = "status-pill neutral";
    els.kpiMeter.style.width = "0%";
    return;
  }

  els.kpiActive.textContent = `${activeCount} de ${total}`;
  const externalActive = managedExternalSkills().filter((s) => state.active.has(s.id)).length;
  els.kpiActiveSub.textContent = state.directory
    ? externalActive
      ? `en este proyecto · ${externalActive} externa${externalActive === 1 ? "" : "s"} gestionada${externalActive === 1 ? "" : "s"}`
      : "en este proyecto"
    : "sin proyecto abierto";

  els.kpiTokens.textContent = formatTokens(activeTokens);
  els.kpiTokensSub.textContent = `Objetivo: ≤1.000 tok/sesión (máx. 2.000)`;
  els.kpiTokensCard.classList.remove("budget-ok", "budget-warn", "budget-bad");
  els.kpiTokensCard.classList.add(`budget-${budget.key}`);
  els.kpiBudgetBadge.textContent = budget.label;
  els.kpiBudgetBadge.className = `status-pill ${budget.key}`;

  const pct = Math.min(100, Math.round((activeTokens / BUDGET_BAD) * 100));
  els.kpiMeter.style.width = `${pct}%`;
  els.kpiMeterWrap.className = `meter ${budget.key === "ok" ? "" : budget.key}`;
  els.kpiMeterWrap.setAttribute("aria-valuenow", String(activeTokens));
  els.kpiMeterWrap.setAttribute("aria-valuetext", `${formatTokens(activeTokens)} de ${BUDGET_BAD} tok/sesión (${budget.label})`);

  els.kpiSavings.textContent = formatTokens(savings);
  els.kpiSavingsSub.textContent = `frente a ${formatTokens(totalTokens)} del banco · ${hiddenCount} inactiva${hiddenCount === 1 ? "" : "s"}`;

  const packageNames = Object.keys(state.packages);
  const inUse = packageNames.filter((name) => packageCoverage(name).active > 0).length;
  els.kpiPackages.textContent = String(packageNames.length);
  els.kpiPackagesSub.textContent = `${inUse} de ${packageNames.length} con skills activas`;

  els.cActive.textContent = String(activeCount);
  els.cTotal.textContent = String(total);
  els.cTokens.textContent = `${formatTokens(activeTokens)} tok/sesión`;
  els.cSavings.textContent = `ahorro estimado ${formatTokens(savings)} · frente a ${formatTokens(totalTokens)}`;
  els.cBudget.textContent = budget.label;
  els.cBudget.className = `status-pill ${budget.key}`;
  els.cMeter.style.width = `${pct}%`;
  els.cMeter.className = budget.key === "ok" ? "" : budget.key;
  els.cMeterWrap.className = `meter ${budget.key === "ok" ? "" : budget.key}`;
  els.cMeterWrap.setAttribute("aria-valuenow", String(activeTokens));
  els.cMeterWrap.setAttribute("aria-valuetext", `${formatTokens(activeTokens)} de ${BUDGET_BAD} tok/sesión (${budget.label})`);

  els.ctabSkills.textContent = String(total);
  els.ctabPackages.textContent = String(packageNames.length);
  const externalCount = state.discovered.external.length;
  els.ctabProject.textContent = externalCount ? String(externalCount) : "";
  els.etabProject.textContent = externalCount ? String(externalCount) : "";

  els.configPathLabel.textContent = state.configPath;
  els.bankBtn.title = `Ruta del banco: ${state.bankPath}`;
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
    const active = state.stateFilter === option.id;
    btn.className = "chip-btn";
    btn.setAttribute("aria-pressed", String(active));
    btn.dataset.focusKey = `state:${option.id}`;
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
  all.textContent = "Todas las categorías";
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
  const isComplete = coverage.total > 0 && coverage.active === coverage.total;
  const isEmpty = coverage.total === 0;
  const card = document.createElement("article");
  card.className = `pkg-card${isComplete ? " is-complete" : coverage.active > 0 ? " is-partial" : ""}${isEmpty ? " is-empty" : ""}`;
  card.dataset.package = name;
  if (state.saving) card.setAttribute("aria-busy", "true");

  const top = document.createElement("div");
  top.className = "pkg-top";
  const pkgName = document.createElement("h3");
  pkgName.className = "pkg-name";
  pkgName.textContent = name;
  pkgName.title = name;
  const right = document.createElement("div");
  right.className = "skill-top";
  if (isComplete) {
    const done = document.createElement("span");
    done.className = "status-pill ok";
    done.textContent = "Aplicado";
    right.appendChild(done);
  } else if (isEmpty) {
    const empty = document.createElement("span");
    empty.className = "status-pill warn";
    empty.textContent = "Sin skills válidas";
    right.appendChild(empty);
  }
  const pkgCount = document.createElement("span");
  pkgCount.className = "pkg-count";
  pkgCount.textContent = `${coverage.active}/${coverage.total}`;
  right.appendChild(pkgCount);
  top.append(pkgName, right);

  const desc = document.createElement("p");
  desc.className = "pkg-desc";
  desc.textContent = isEmpty ? "Este paquete no contiene IDs presentes en el banco." : pkg?.description || "Sin descripción.";
  card.append(top, desc);

  const bar = document.createElement("div");
  bar.className = "pkg-bar";
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", `Cobertura de ${name}`);
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(coverage.total));
  bar.setAttribute("aria-valuenow", String(coverage.active));
  const fill = document.createElement("i");
  fill.style.width = `${coverage.total ? Math.round((coverage.active / coverage.total) * 100) : 0}%`;
  bar.appendChild(fill);
  card.appendChild(bar);

  const actions = document.createElement("div");
  actions.className = "pkg-actions";
  const replaceBtn = document.createElement("button");
  replaceBtn.type = "button";
  replaceBtn.className = "btn primary";
  replaceBtn.textContent = "Reemplazar";
  replaceBtn.title = isComplete
    ? "Este paquete ya está activo completo"
    : isEmpty
      ? "Sin skills válidas"
      : "Reemplaza las skills del banco activas por las de este paquete";
  replaceBtn.dataset.focusKey = `pkg-replace:${name}`;
  replaceBtn.disabled = state.saving || !state.directory || coverage.total === 0 || isComplete;
  replaceBtn.addEventListener("click", () => applyPackage(name, "replace"));
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn";
  addBtn.textContent = "Añadir";
  addBtn.title = isComplete ? "Este paquete ya está activo completo" : "Suma las skills de este paquete a las activas";
  addBtn.dataset.focusKey = `pkg-add:${name}`;
  addBtn.disabled = state.saving || !state.directory || coverage.total === 0 || isComplete;
  addBtn.addEventListener("click", () => applyPackage(name, "add"));
  actions.append(replaceBtn, addBtn);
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
  els.resultCount.textContent = filtered.length === total ? `${total} skills` : `${filtered.length} de ${total} skills`;
  els.list.innerHTML = "";
  if (state.loading) {
    els.list.setAttribute("aria-busy", "true");
    for (let i = 0; i < 5; i++) {
      const sk = document.createElement("div");
      sk.className = "skeleton skeleton-row";
      els.list.appendChild(sk);
    }
    return;
  }
  els.list.removeAttribute("aria-busy");
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "list-empty";
    const strong = document.createElement("strong");
    const text = document.createElement("span");
    if (total) {
      strong.textContent = "Sin resultados";
      const q = state.query.trim() ? ` para «${state.query.trim()}»` : "";
      text.textContent = `Ninguna skill coincide${q} con los filtros actuales.`;
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "btn small";
      clear.textContent = "Limpiar búsqueda y filtros";
      clear.addEventListener("click", () => {
        state.query = "";
        state.stateFilter = "all";
        state.categoryFilter = "all";
        els.search.value = "";
        saveUiState();
        renderAll();
        els.search.focus();
      });
      empty.append(strong, text, clear);
    } else {
      strong.textContent = "Este banco aún no tiene skills";
      text.textContent = "Revisa que la ruta contenga skills/, packages.json y catalog.json.";
      const review = document.createElement("button");
      review.type = "button";
      review.className = "btn small";
      review.textContent = "Revisar ruta del banco";
      review.addEventListener("click", () => openPanel("bank"));
      empty.append(strong, text, review);
    }
    els.list.appendChild(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const skill of filtered) {
    const active = state.active.has(skill.id);
    const selected = state.selectedId === skill.id;
    const row = document.createElement("div");
    row.className = `skill-row${active ? " is-active" : " is-inactive"}${selected ? " is-selected" : ""}`;
    row.setAttribute("role", "listitem");
    row.dataset.skillId = skill.id;

    const main = document.createElement("button");
    main.type = "button";
    main.className = "skill-main";
    main.dataset.focusKey = `row:${skill.id}`;
    if (selected) main.setAttribute("aria-current", "true");
    main.addEventListener("click", () => selectSkill(skill.id));

    const top = document.createElement("span");
    top.className = "skill-top";
    const idEl = document.createElement("span");
    idEl.className = "skill-id";
    idEl.textContent = skill.id;
    const catBadge = document.createElement("span");
    catBadge.className = "badge cat";
    catBadge.textContent = skill.category || "otros";
    const tokenBadge = document.createElement("span");
    tokenBadge.className = "badge tok";
    tokenBadge.textContent = formatTokens(skill.descriptionTokens);
    tokenBadge.title = "Tokens estimados de nombre + descripción por sesión";
    top.append(idEl, catBadge, tokenBadge);
    if (skill.broken) {
      const warn = document.createElement("span");
      warn.className = "badge warn";
      warn.textContent = skill.missingDescription ? "sin descripción" : ">1024";
      warn.title = "Revisa el frontmatter de esta skill";
      top.appendChild(warn);
    }
    const desc = document.createElement("span");
    desc.className = "skill-desc";
    desc.textContent = skill.description || "(sin descripción)";
    main.append(top, desc);

    const side = document.createElement("div");
    side.className = "skill-side";
    const switchBtn = document.createElement("button");
    switchBtn.type = "button";
    switchBtn.className = `switch${active ? " on" : ""}`;
    switchBtn.setAttribute("role", "switch");
    switchBtn.setAttribute("aria-checked", String(active));
    switchBtn.setAttribute("aria-label", `${active ? "Desactivar" : "Activar"} ${skill.id}`);
    switchBtn.title = active ? "Activa: visible para el modelo" : "Inactiva: oculta al modelo (0 tokens)";
    switchBtn.dataset.focusKey = `switch:${skill.id}`;
    switchBtn.disabled = state.saving || !state.directory;
    switchBtn.addEventListener("click", () => toggleSkill(skill.id, !active));
    const tag = document.createElement("span");
    tag.className = `state-tag${active ? " on" : ""}`;
    tag.textContent = active ? "Activa" : "Inactiva";
    side.append(switchBtn, tag);

    row.append(main, side);
    frag.appendChild(row);
  }
  els.list.appendChild(frag);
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

  const hero = document.createElement("header");
  hero.className = "detail-hero";
  const title = document.createElement("h2");
  title.id = "detailTitle";
  title.className = "detail-title";
  title.textContent = skill.id;
  const stateRow = document.createElement("div");
  stateRow.className = "detail-state";
  const statePill = document.createElement("span");
  statePill.className = `status-pill ${active ? "ok" : "neutral"}`;
  statePill.textContent = active ? "Activa" : "Inactiva";
  const cost = document.createElement("span");
  cost.className = "detail-cost";
  cost.textContent = `${formatTokens(skill.descriptionTokens)}/sesión · cuerpo ${formatTokens(skill.bodyTokens)}`;
  cost.title = "Coste estimado de nombre + descripción por sesión y del cuerpo al invocarla";
  const sw = document.createElement("button");
  sw.type = "button";
  sw.id = "detailSwitch";
  sw.className = `switch${active ? " on" : ""}`;
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-checked", String(active));
  sw.setAttribute("aria-label", `${active ? "Desactivar" : "Activar"} ${skill.id}`);
  sw.dataset.focusKey = "detail-switch";
  sw.disabled = state.saving || !state.directory;
  sw.addEventListener("click", () => toggleSkill(skill.id, !active));
  stateRow.append(statePill, cost, sw);
  hero.append(title, stateRow);
  els.detailBody.appendChild(hero);

  const desc = document.createElement("p");
  desc.className = "detail-desc";
  desc.textContent = skill.description || "(sin descripción)";
  els.detailBody.appendChild(desc);

  if (skill.broken) {
    const warn = document.createElement("div");
    warn.className = "banner error";
    warn.textContent = skill.missingDescription
      ? "Esta skill no tiene descripción en el frontmatter; no se anunciará correctamente al modelo."
      : "La descripción supera 1024 caracteres; OpenCode podría omitirla o fallar al cargarla.";
    els.detailBody.appendChild(warn);
  }

  const usage = skillUsageAllTime(skill.id);
  const dl = document.createElement("dl");
  dl.className = "meta-grid";
  const rows = [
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
    if (label === "Ruta") dd.className = "mono";
    dd.textContent = value;
    dl.append(dt, dd);
  }
  els.detailBody.appendChild(dl);

  const actions = document.createElement("div");
  actions.className = "detail-actions";
  const invokeBtn = document.createElement("button");
  invokeBtn.type = "button";
  invokeBtn.className = "btn primary";
  invokeBtn.textContent = state.invoking ? "Invocando…" : "Invocar en el chat";
  invokeBtn.disabled = !state.directory || state.invoking;
  invokeBtn.title = "Coloca las instrucciones de esta skill en el cuadro de chat sin enviarlas";
  invokeBtn.addEventListener("click", () => invokeSkill(skill));
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn";
  copyBtn.textContent = "Copiar ID";
  copyBtn.addEventListener("click", () => copyId(skill));
  actions.append(invokeBtn, copyBtn);
  els.detailBody.appendChild(actions);

  const hint = document.createElement("p");
  hint.className = "detail-hint";
  hint.textContent = active
    ? "Activa: el modelo puede cargarla sola (~" + Math.max(0, skill.descriptionTokens) + " tok/sesión). «Invocar» la carga manualmente en el chat."
    : "Inactiva: 0 tokens y oculta al modelo. «Invocar» coloca sus instrucciones en el cuadro de chat sin enviarlas.";
  els.detailBody.appendChild(hint);

  const previewBlock = document.createElement("details");
  previewBlock.className = "preview-block";
  previewBlock.open = true;
  const summary = document.createElement("summary");
  summary.className = "section-label";
  summary.textContent = "Vista previa · SKILL.md";
  previewBlock.appendChild(summary);

  if (state.previewLoading && state.previewId === skill.id) {
    const loading = document.createElement("div");
    loading.className = "hint";
    loading.textContent = "Cargando SKILL.md...";
    previewBlock.appendChild(loading);
  } else if (state.previewError && state.previewId === skill.id) {
    const err = document.createElement("div");
    err.className = "banner error";
    err.textContent = state.previewError;
    previewBlock.appendChild(err);
  } else if (state.previewId === skill.id) {
    const pre = document.createElement("pre");
    pre.className = "preview";
    pre.textContent = state.previewContent;
    previewBlock.appendChild(pre);
  }
  els.detailBody.appendChild(previewBlock);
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
  if (state.loading && !state.loadedOnce) {
    for (let i = 0; i < 2; i++) {
      const sk = document.createElement("div");
      sk.className = "skeleton";
      sk.style.height = "72px";
      els.projectContent.appendChild(sk);
    }
    return;
  }
  const { external, matched, unreadable } = state.discovered;
  const unmanaged = external.filter((s) => !state.managedExternal.has(s.id));

  if (external.length) {
    const banner = document.createElement("div");
    banner.className = `proj-banner${unmanaged.length ? "" : " success"}`;
    const b = document.createElement("b");
    b.textContent = unmanaged.length
      ? `${unmanaged.length} skill${unmanaged.length === 1 ? "" : "s"} del proyecto fuera de tu banco`
      : "Todas las skills externas detectadas están autorizadas";
    const span = document.createElement("span");
    span.textContent = unmanaged.length
      ? "Puedes autorizar a Skills Bank para gestionar su visibilidad y consumo. Al permitirlo quedan inactivas (0 tokens) hasta que las actives con su switch. Gestionar solo añade/quita reglas de permiso; no modifica archivos."
      : "Cada skill gestionada se controla con su switch; las no gestionadas no se tocan.";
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
        sw.dataset.focusKey = `ext-switch:${skill.id}`;
        sw.disabled = state.saving;
        sw.addEventListener("click", () => toggleExternal(skill.id, !active));
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "btn small danger-ghost";
        revoke.textContent = "Dejar de gestionar";
        revoke.title = "Quita las reglas de permiso de esta skill y olvida el consentimiento";
        revoke.dataset.focusKey = `ext-revoke:${skill.id}`;
        revoke.disabled = state.saving;
        revoke.addEventListener("click", () => revokeExternal(skill.id));
        row.append(tag, sw, revoke);
      } else {
        const note = document.createElement("span");
        note.className = "proj-note";
        note.textContent = "No se toca hasta que lo permitas. Quedará inactiva (0 tokens) al gestionarla.";
        const allow = document.createElement("button");
        allow.type = "button";
        allow.className = "btn small primary";
        allow.textContent = "Permitir gestión";
        allow.title = `Permite a Skills Bank gestionar ${skill.id}; no se activará automáticamente`;
        allow.dataset.focusKey = `ext-allow:${skill.id}`;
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

function openSkillFromUsage(id) {
  const exists = state.skills.some((skill) => skill.id === id);
  if (!exists) {
    showToast(`«${id}» ya no está en el banco actual.`, "info");
    return;
  }
  state.selectedId = id;
  state.detailOpen = true;
  if (state.layout === "compact") {
    state.compactTab = "skills";
    pendingFocusKey = "detail-close";
  } else {
    pendingFocusKey = `row:${id}`;
  }
  saveUiState();
  renderAll();
  if (!state.previewCache.has(id)) void loadPreview(id);
}

async function copyUsageReport(agg, scopeLabel, filterLabel) {
  const lines = [
    "Skills Bank — Informe de uso",
    `Periodo: últimos ${agg.rangeDays} días`,
    `Alcance: ${scopeLabel}`,
    `Filtro: ${filterLabel || "ninguno"}`,
    `Invocaciones: ${agg.totalLoads} (${agg.autoCount} auto · ${agg.manualCount} manual)`,
    `Tokens estimados por uso: ${formatTokens(agg.ranking.reduce((sum, item) => sum + item.estTokens, 0))}`,
    "",
    "Ranking de uso:",
  ];
  if (!agg.ranking.length) lines.push("  (sin registros en el periodo)");
  for (const [index, item] of agg.ranking.slice(0, 30).entries()) {
    lines.push(
      `${index + 1}. ${item.id} — ${item.total} usos (${item.auto} auto, ${item.manual} manual) · ${formatTokens(item.estTokens)} tok est. · última ${formatLastUsed(item.lastUsed)}`,
    );
  }
  if (agg.ranking.length > 30) lines.push(`… y ${agg.ranking.length - 30} skills más.`);
  try {
    await host.writeClipboard(lines.join("\n"));
    showToast("Informe de uso copiado al portapapeles.", "success");
  } catch (error) {
    showToast(`No se pudo copiar el informe: ${errorText(error)}`, "error");
  }
}

function renderUsage() {
  els.usageContent.innerHTML = "";
  const compact = state.layout === "compact";
  const effectiveScope = state.directory ? state.usageScope : "all";
  const skillsById = Object.fromEntries(allProjectSkills().map((skill) => [skill.id, skill]));
  const now = Date.now();
  const baseAgg = aggregateUsage(state.usageEvents, {
    skillsById,
    project: state.directory,
    scope: effectiveScope,
    rangeDays: state.usageRange,
    now,
  });
  const hasSliceFilter = Boolean(state.usageSlot || state.usageDay);
  const filterLabel = state.usageSlot
    ? `${DAY_NAMES[state.usageSlot.day]} ${String(state.usageSlot.hour).padStart(2, "0")}:00`
    : state.usageDay
      ? `Día ${state.usageDay}`
      : "";
  const agg = hasSliceFilter
    ? aggregateUsage(state.usageEvents, {
        skillsById,
        project: state.directory,
        scope: effectiveScope,
        rangeDays: state.usageRange,
        now,
        slot: state.usageSlot,
        day: state.usageDay,
      })
    : baseAgg;

  const toolbar = document.createElement("div");
  toolbar.className = "usage-toolbar";
  const controls = document.createElement("div");
  controls.className = "usage-controls";
  const period = document.createElement("select");
  period.id = "usagePeriod";
  period.className = "text-input";
  period.dataset.focusKey = "usage-period";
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
    state.usageSlot = null;
    state.usageDay = null;
    saveUiState();
    renderAll();
  });
  const scope = document.createElement("select");
  scope.id = "usageScope";
  scope.className = "text-input";
  scope.dataset.focusKey = "usage-scope";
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
    state.usageSlot = null;
    state.usageDay = null;
    saveUiState();
    renderAll();
  });
  controls.append(period, scope);

  const actions = document.createElement("div");
  actions.className = "usage-actions";
  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "btn small";
  importBtn.dataset.focusKey = "usage-import";
  importBtn.textContent = state.importing ? "Importando…" : "Importar historial";
  importBtn.title = "Lee la base local de OpenCode e importa las llamadas históricas a skills del banco";
  importBtn.disabled = state.importing || state.loading || state.usageLoading;
  importBtn.addEventListener("click", () => void importHistory());
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn small danger-ghost";
  clearBtn.dataset.focusKey = "usage-clear";
  clearBtn.textContent = "Borrar historial";
  clearBtn.disabled = state.usageLoading || state.importing;
  clearBtn.title = "Elimina el historial local de uso (no afecta a las skills)";
  clearBtn.addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "¿Borrar el historial de uso?",
      body: "Se eliminarán los registros locales de uso de los últimos 90 días.\nNo afecta a tus skills ni a su configuración.",
      confirmLabel: "Borrar historial",
      danger: true,
    });
    if (!ok) return;
    try {
      await clearUsageEvents(host);
      await loadUsageRaw();
      showToast("Historial de uso borrado.", "info");
    } catch (error) {
      setError(errorText(error), { title: "No se pudo borrar el historial de uso" });
    }
    renderAll();
  });
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn small";
  copyBtn.dataset.focusKey = "usage-copy";
  copyBtn.textContent = "Copiar informe";
  copyBtn.title = "Copia un resumen en texto del uso del periodo y filtro actuales";
  copyBtn.disabled = state.usageLoading || state.importing;
  copyBtn.addEventListener("click", () =>
    void copyUsageReport(agg, effectiveScope === "project" ? "Proyecto actual" : "Todos los proyectos", filterLabel),
  );
  actions.append(copyBtn, importBtn, clearBtn);
  toolbar.append(controls, actions);
  els.usageContent.appendChild(toolbar);

  if (hasSliceFilter) {
    const filterBar = document.createElement("div");
    filterBar.className = "usage-filter-bar";
    const pill = document.createElement("span");
    pill.className = "usage-filter-pill";
    pill.textContent = `Filtro activo: ${filterLabel}`;
    const clearFilter = document.createElement("button");
    clearFilter.type = "button";
    clearFilter.className = "btn small";
    clearFilter.dataset.focusKey = "usage-clear-filter";
    clearFilter.textContent = "Quitar filtro";
    clearFilter.addEventListener("click", () => {
      state.usageSlot = null;
      state.usageDay = null;
      pendingFocusKey = "usage-period";
      renderAll();
    });
    filterBar.append(pill, clearFilter);
    els.usageContent.appendChild(filterBar);
  }

  if (state.usageErrors.length) {
    const warn = document.createElement("div");
    warn.className = "banner error";
    warn.textContent = `No se pudo leer parte del historial local: ${state.usageErrors.join(" · ")}`;
    els.usageContent.appendChild(warn);
  }

  if (state.usageLoading) {
    const cards = document.createElement("div");
    cards.className = "usage-cards";
    for (let i = 0; i < 3; i++) {
      const sk = document.createElement("div");
      sk.className = "skeleton";
      sk.style.height = "72px";
      cards.appendChild(sk);
    }
    els.usageContent.appendChild(cards);
    const box = document.createElement("div");
    box.className = "skeleton";
    box.style.height = "160px";
    els.usageContent.appendChild(box);
    return;
  }

  const activeSkills = activeEntries();
  const unusedActive = activeSkills.filter((skill) => !baseAgg.bySkill.has(skill.id));
  const unusedTokens = activeTokensFor(unusedActive);
  const top = agg.topSkills[0];

  const cards = document.createElement("div");
  cards.className = "usage-cards";
  const makeCard = (label, value, sub) => {
    const card = document.createElement("div");
    card.className = "usage-card";
    const lbl = document.createElement("span");
    lbl.className = "label";
    lbl.textContent = label;
    const b = document.createElement("b");
    b.textContent = value;
    const small = document.createElement("small");
    small.textContent = sub;
    card.append(lbl, b, small);
    return card;
  };
  cards.append(
    makeCard("Invocaciones", String(agg.totalLoads), `${agg.autoCount} auto · ${agg.manualCount} manual`),
    makeCard("Skill más usada", top ? top.id : "—", top ? `${top.total} usos · ${formatTokens(top.estTokens)} tok est.` : "sin registros en el periodo"),
    makeCard("Activas sin uso", String(unusedActive.length), unusedActive.length ? `ahorrarías ${formatTokens(unusedTokens)}/sesión` : "sin skills activas sin uso"),
  );
  els.usageContent.appendChild(cards);

  if (!agg.totalLoads) {
    const box = document.createElement("div");
    box.className = "usage-box";
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const strong = document.createElement("strong");
    if (hasSliceFilter) {
      strong.textContent = `Sin invocaciones en ${filterLabel}`;
      empty.appendChild(strong);
      const text = document.createElement("span");
      text.textContent = "Prueba con otra celda o día, o quita el filtro para ver todo el periodo.";
      empty.appendChild(text);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small";
      btn.textContent = "Quitar filtro";
      btn.addEventListener("click", () => {
        state.usageSlot = null;
        state.usageDay = null;
        pendingFocusKey = "usage-period";
        renderAll();
      });
      empty.appendChild(btn);
    } else {
      strong.textContent = "Aún no hay invocaciones en este periodo";
      empty.appendChild(strong);
      const steps = [
        "Invoca una skill desde su detalle para registrarla siempre.",
        "Instala el plugin (permiso «Añadir un plugin a OpenCode») para registrar cargas automáticas.",
        "Importa el historial anterior si ya usabas skills.",
      ];
      for (const text of steps) {
        const p = document.createElement("span");
        p.textContent = text;
        empty.appendChild(p);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small primary";
      btn.textContent = state.importing ? "Importando…" : "Importar historial";
      btn.disabled = state.importing;
      btn.addEventListener("click", () => void importHistory());
      empty.appendChild(btn);
    }
    box.appendChild(empty);
    els.usageContent.appendChild(box);
  } else {
    const unusedBankIds = unusedActive.filter((s) => state.skills.some((bank) => bank.id === s.id)).map((s) => s.id);
    const manualInactive = agg.ranking.filter((r) => r.manual > 0 && !state.active.has(r.id));

    if (unusedActive.length || manualInactive.length) {
      const box = document.createElement("div");
      box.className = "usage-box";
      const title = document.createElement("h3");
      title.textContent = "Sugerencias";
      box.appendChild(title);
      const list = document.createElement("div");
      list.className = "insight-list";
      if (unusedActive.length) {
        const item = document.createElement("div");
        item.className = "insight-item";
        const text = document.createElement("p");
        text.className = "insight";
        const b = document.createElement("b");
        b.textContent = `${unusedActive.length} skill${unusedActive.length === 1 ? "" : "s"} activa${unusedActive.length === 1 ? "" : "s"} sin uso en ${agg.rangeDays} días: `;
        text.append(b, document.createTextNode(`${unusedActive.slice(0, 5).map((s) => s.id).join(", ")}${unusedActive.length > 5 ? "…" : ""}. Podrías desactivarla${unusedActive.length === 1 ? "" : "s"} para ahorrar ~${unusedTokens} tokens/sesión.`));
        item.appendChild(text);
        if (unusedBankIds.length && state.directory) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn small";
          btn.textContent = "Desactivar sin uso";
          btn.dataset.focusKey = "insight-deactivate-unused";
          btn.disabled = state.saving;
          btn.addEventListener("click", async () => {
            const active = activeEntries();
            const target = new Set(unusedBankIds);
            const next = new Set([...state.active].filter((id) => !target.has(id)));
            const removed = active.filter((s) => target.has(s.id));
            const ok = await confirmAction({
              title: "¿Desactivar las skills activas sin uso?",
              body: `Se desactivarán ${removed.length} skill${removed.length === 1 ? "" : "s"} del banco: ${removed.map((s) => s.id).join(", ")}.\nAhorro estimado: ${formatTokens(activeTokensFor(removed))} tok/sesión.`,
              confirmLabel: "Desactivar",
              danger: true,
            });
            if (!ok) return;
            const saved = await persistActive(next, { silent: true });
            if (saved) {
              showToast(`Desactivadas ${removed.length} skill${removed.length === 1 ? "" : "s"} sin uso.`, "success", {
                actionLabel: "Deshacer",
                onAction: () => undoActive(),
                duration: 7000,
              });
            }
          });
          item.appendChild(btn);
        }
        list.appendChild(item);
      }
      if (manualInactive.length) {
        const item = document.createElement("div");
        item.className = "insight-item";
        const text = document.createElement("p");
        text.className = "insight";
        const b = document.createElement("b");
        b.textContent = "Uso manual en skills inactivas: ";
        text.append(b, document.createTextNode(`${manualInactive.slice(0, 5).map((r) => r.id).join(", ")}. Podrías activarlas si las usas con frecuencia.`));
        item.appendChild(text);
        if (state.directory) {
          const ids = manualInactive.map((r) => r.id).filter((id) => state.skills.some((s) => s.id === id));
          if (ids.length) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn small";
            btn.textContent = "Activar estas";
            btn.dataset.focusKey = "insight-activate-manual";
            btn.disabled = state.saving;
            btn.addEventListener("click", async () => {
              const next = new Set([...state.active, ...ids]);
              const saved = await persistActive(next, { silent: true });
              if (saved) {
                showToast(`Activadas ${ids.length} skill${ids.length === 1 ? "" : "s"} con uso manual.`, "success", {
                  actionLabel: "Deshacer",
                  onAction: () => undoActive(),
                  duration: 7000,
                });
              }
            });
            item.appendChild(btn);
          }
        }
        list.appendChild(item);
      }
      box.appendChild(list);
      els.usageContent.appendChild(box);
    }

    const grid = document.createElement("div");
    grid.className = "usage-grid";

    const rankBox = document.createElement("div");
    rankBox.className = "usage-box";
    const rankTitle = document.createElement("h3");
    rankTitle.textContent = "Ranking de uso";
    rankBox.appendChild(rankTitle);
    const rankHint = document.createElement("div");
    rankHint.className = "hint";
    rankHint.style.marginBottom = "4px";
    rankHint.textContent = "Toca una skill para abrir su detalle.";
    rankBox.appendChild(rankHint);
    const maxCount = Math.max(1, ...agg.ranking.map((r) => r.total));
    const rankLimit = compact ? 8 : 15;
    for (const [index, item] of agg.ranking.slice(0, rankLimit).entries()) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "rank-row";
      row.dataset.focusKey = `rank:${item.id}`;
      row.title = `Abrir detalle de ${item.id}`;
      row.addEventListener("click", () => openSkillFromUsage(item.id));
      const pos = document.createElement("span");
      pos.className = "rank-pos";
      pos.textContent = `#${index + 1}`;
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
      row.append(pos, name, meta, bar);
      rankBox.appendChild(row);
    }
    if (agg.ranking.length > rankLimit) {
      const more = document.createElement("div");
      more.className = "hint";
      more.style.marginTop = "6px";
      more.textContent = `Mostrando ${rankLimit} de ${agg.ranking.length} skills usadas.`;
      rankBox.appendChild(more);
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
    let maxHeat = 0;
    let peakHeat = { day: 0, hour: 0, value: 0 };
    for (let d = 0; d < 7; d++) {
      for (let h = 0; h < 24; h++) {
        const v = baseAgg.heatmap[d][h];
        if (v > maxHeat) maxHeat = v;
        if (v > peakHeat.value) peakHeat = { day: d, hour: h, value: v };
      }
    }
    const heatSummary = peakHeat.value
      ? `Mayor actividad: ${DAY_NAMES[peakHeat.day]} ${String(peakHeat.hour).padStart(2, "0")}:00 · ${peakHeat.value} uso${peakHeat.value === 1 ? "" : "s"}`
      : "Sin actividad en el periodo";
    const heatHint = document.createElement("div");
    heatHint.className = "hint";
    heatHint.style.marginBottom = "4px";
    heatHint.textContent = "Toca una celda para filtrar el uso por día y hora.";
    heatBox.appendChild(heatHint);
    const heatWrap = document.createElement("div");
    heatWrap.className = "heatmap-wrap";
    const heat = document.createElement("div");
    heat.className = "heatmap";
    heat.setAttribute("role", "group");
    heat.setAttribute("aria-label", `Mapa de calor de uso por día y hora. ${heatSummary}`);
    for (let d = 0; d < 7; d++) {
      const label = document.createElement("span");
      label.className = "heat-label";
      label.textContent = DAY_NAMES[d];
      heat.appendChild(label);
      for (let h = 0; h < 24; h++) {
        const value = baseAgg.heatmap[d][h];
        const cell = document.createElement("button");
        cell.type = "button";
        const selected = state.usageSlot && state.usageSlot.day === d && state.usageSlot.hour === h;
        cell.className = `heat-cell${value ? " has" : ""}${selected ? " selected" : ""}`;
        if (value) {
          const pct = Math.max(22, Math.round((value / Math.max(1, maxHeat)) * 100));
          cell.style.background = `color-mix(in srgb, var(--accent) ${pct}%, transparent)`;
        }
        const slotLabel = `${DAY_NAMES[d]} ${String(h).padStart(2, "0")}:00`;
        cell.dataset.focusKey = `heat:${d}:${h}`;
        cell.title = `${slotLabel} · ${value} uso${value === 1 ? "" : "s"}`;
        cell.setAttribute("aria-label", `${slotLabel}: ${value} uso${value === 1 ? "" : "s"}. Toca para filtrar.`);
        cell.setAttribute("aria-pressed", String(Boolean(selected)));
        if (value) {
          cell.addEventListener("click", () => {
            const same = state.usageSlot && state.usageSlot.day === d && state.usageSlot.hour === h;
            state.usageSlot = same ? null : { day: d, hour: h };
            state.usageDay = null;
            renderAll();
          });
        } else {
          cell.disabled = true;
        }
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
    const legend = document.createElement("div");
    legend.className = "heat-legend";
    legend.textContent = "Menos ";
    for (const pct of [14, 40, 70, 100]) {
      const sw = document.createElement("i");
      sw.style.background = `color-mix(in srgb, var(--accent) ${pct}%, transparent)`;
      legend.appendChild(sw);
    }
    legend.append(document.createTextNode(" Más"));
    heatBox.appendChild(legend);
    const heatFoot = document.createElement("div");
    heatFoot.className = "hint";
    heatFoot.style.marginTop = "4px";
    heatFoot.textContent = heatSummary;
    heatBox.appendChild(heatFoot);
    rightCol.appendChild(heatBox);

    const trendBox = document.createElement("div");
    trendBox.className = "usage-box";
    const trendTitle = document.createElement("h3");
    trendTitle.textContent =
      baseAgg.rangeDays > baseAgg.trend.length
        ? `Tendencia · últimos ${baseAgg.trend.length} días (del periodo de ${baseAgg.rangeDays})`
        : `Tendencia · últimos ${baseAgg.trend.length} días`;
    trendBox.appendChild(trendTitle);
    const trendHint = document.createElement("div");
    trendHint.className = "hint";
    trendHint.style.marginBottom = "4px";
    trendHint.textContent = "Toca un día para filtrar el uso por fecha.";
    trendBox.appendChild(trendHint);
    const trend = document.createElement("div");
    trend.className = "trend";
    trend.style.setProperty("--days", String(baseAgg.trend.length));
    trend.setAttribute("role", "group");
    let maxTrend = 0;
    let peakTrend = { day: "", count: 0 };
    for (const point of baseAgg.trend) {
      if (point.count > maxTrend) maxTrend = point.count;
      if (point.count > peakTrend.count) peakTrend = point;
    }
    const trendTotal = baseAgg.trend.reduce((sum, point) => sum + point.count, 0);
    const maxTrendSafe = Math.max(1, maxTrend);
    for (const [index, point] of baseAgg.trend.entries()) {
      const col = document.createElement("button");
      col.type = "button";
      const selected = state.usageDay === point.day;
      col.className = `trend-col${point.count === maxTrend && point.count > 0 ? " is-peak" : ""}${selected ? " selected" : ""}`;
      col.dataset.focusKey = `trend:${point.day}`;
      col.title = `${point.day} · ${point.count} uso${point.count === 1 ? "" : "s"}`;
      col.setAttribute("aria-label", `${point.day}: ${point.count} uso${point.count === 1 ? "" : "s"}. Toca para filtrar por día.`);
      col.setAttribute("aria-pressed", String(selected));
      if (point.count > 0) {
        col.addEventListener("click", () => {
          const same = state.usageDay === point.day;
          state.usageDay = same ? null : point.day;
          state.usageSlot = null;
          renderAll();
        });
      } else {
        col.disabled = true;
      }
      const bar = document.createElement("div");
      bar.className = `trend-bar${point.count ? "" : " zero"}`;
      const pct = point.count ? Math.max(8, Math.round((point.count / maxTrendSafe) * 100)) : 0;
      bar.style.height = `${Math.max(2, Math.round((pct / 100) * 78))}px`;
      col.append(bar);
      const day = document.createElement("span");
      day.className = "trend-day";
      day.textContent = index === 0 || index === baseAgg.trend.length - 1 || index % 5 === 0 ? point.day.slice(8) : "";
      col.appendChild(day);
      trend.appendChild(col);
    }
    trendBox.appendChild(trend);
    const trendFoot = document.createElement("div");
    trendFoot.className = "hint";
    trendFoot.style.marginTop = "6px";
    trendFoot.textContent = peakTrend.count
      ? `Pico: ${peakTrend.day} (${peakTrend.count} uso${peakTrend.count === 1 ? "" : "s"}) · Total: ${trendTotal}`
      : "Sin uso en el periodo.";
    trendBox.appendChild(trendFoot);
    rightCol.appendChild(trendBox);


    grid.appendChild(rightCol);
    els.usageContent.appendChild(grid);
  }

  const privacy = document.createElement("details");
  privacy.className = "privacy-note";
  const summary = document.createElement("summary");
  summary.textContent = "Privacidad y retención";
  const p = document.createElement("p");
  p.textContent =
    "Historial local en ~/.opencode-skills-bank/usage: solo IDs de skill, hora, proyecto, sesión y origen; nunca prompts ni contenido. Retención: 90 días. El historial anterior se importa con «Importar historial».";
  privacy.append(summary, p);
  els.usageContent.appendChild(privacy);
}

function renderControls() {
  const noProject = !state.directory;
  const busy = state.saving || state.loading;
  const visible = filteredSkills();
  const visibleAnyActive = visible.some((skill) => state.active.has(skill.id));
  const visibleAnyInactive = visible.some((skill) => !state.active.has(skill.id));
  const activeAll = activeEntries();

  els.activateVisible.textContent = `Activar visibles (${visible.length})`;
  els.activateVisible.disabled = busy || noProject || visible.length === 0 || !visibleAnyInactive;
  els.deactivateVisible.textContent = `Desactivar visibles (${visible.length})`;
  els.deactivateVisible.disabled = busy || noProject || visible.length === 0 || !visibleAnyActive;
  els.deactivateAll.textContent = `Desactivar todas las activas (${activeAll.length})`;
  els.deactivateAll.disabled = busy || noProject || activeAll.length === 0;
  els.undoBtn.hidden = !state.undo;
  els.undoBtn.disabled = busy || noProject;
  if (els.undoBtn.hidden && els.bulkMenu.open) els.bulkMenu.open = false;

  els.saveBank.disabled = state.saving;
  els.reloadBank.disabled = state.loading;
  els.refreshBtn.disabled = busy;
  els.refreshBtn.textContent = state.loading ? "…" : "↻";
  els.refreshBtn.setAttribute("aria-busy", String(state.loading));

  els.sortSelect.value = state.sort;
  els.categorySelect.value = state.categoryFilter;
  if (document.activeElement !== els.search) els.search.value = state.query;
}

function captureUiState() {
  const active = document.activeElement;
  return {
    focusKey: active && active.dataset ? active.dataset.focusKey || null : null,
    list: els.list.scrollTop,
    sidebar: els.sidebar.scrollTop,
    detail: els.detailBody.scrollTop,
    usage: els.usageContent.scrollTop,
    project: els.projectContent.scrollTop,
  };
}

function restoreUiState(snap) {
  els.list.scrollTop = snap.list;
  els.sidebar.scrollTop = snap.sidebar;
  els.detailBody.scrollTop = snap.detail;
  els.usageContent.scrollTop = snap.usage;
  els.projectContent.scrollTop = snap.project;
  const key = pendingFocusKey || snap.focusKey;
  pendingFocusKey = null;
  if (!key) return;
  if (key === "detail-close") {
    els.closeDetail.focus({ preventScroll: true });
    return;
  }
  const selector = `[data-focus-key="${String(key).replace(/"/g, '\\"')}"]`;
  const target = document.querySelector(selector);
  if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
}

function renderAll() {
  const snap = captureUiState();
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
  restoreUiState(snap);
}

function openPanel(name) {
  const isBank = name === "bank";
  const open = isBank ? els.bankPanel.hidden : els.helpPanel.hidden;
  closePanels(false);
  if (!open) return;
  if (isBank) {
    els.bankPanel.hidden = false;
    els.bankBtn.setAttribute("aria-expanded", "true");
    els.bankError.hidden = true;
    els.bankPath.focus();
    els.bankPath.select();
  } else {
    els.helpPanel.hidden = false;
    els.helpBtn.setAttribute("aria-expanded", "true");
    els.helpClose.focus();
  }
}

function closePanels(restoreFocus = true) {
  const wasBank = !els.bankPanel.hidden;
  const wasHelp = !els.helpPanel.hidden;
  els.bankPanel.hidden = true;
  els.helpPanel.hidden = true;
  els.bankBtn.setAttribute("aria-expanded", "false");
  els.helpBtn.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    if (wasBank) els.bankBtn.focus();
    else if (wasHelp) els.helpBtn.focus();
  }
}

function closeTransient() {
  if (els.bulkMenu.open) {
    els.bulkMenu.open = false;
    return true;
  }
  if (!els.bankPanel.hidden || !els.helpPanel.hidden) {
    closePanels(true);
    return true;
  }
  if (state.layout === "compact" && state.detailOpen) {
    closeDetail();
    return true;
  }
  if (!els.toast.hidden) {
    hideToast();
    return true;
  }
  return false;
}

els.saveBank.addEventListener("click", saveBankPath);
els.reloadBank.addEventListener("click", () => void loadAll());
els.refreshBtn.addEventListener("click", () => void loadAll());
els.bankBtn.addEventListener("click", () => openPanel("bank"));
els.helpBtn.addEventListener("click", () => openPanel("help"));
els.bankClose.addEventListener("click", () => closePanels(true));
els.helpClose.addEventListener("click", () => closePanels(true));
els.errorDismiss.addEventListener("click", () => {
  state.error = "";
  state.errorTitle = "";
  state.errorRetry = null;
  renderAll();
});
els.errorRetry.addEventListener("click", () => {
  const retry = state.errorRetry;
  state.error = "";
  state.errorTitle = "";
  state.errorRetry = null;
  if (retry) retry();
  else renderAll();
});
els.toastClose.addEventListener("click", hideToast);
els.toastAction.addEventListener("click", () => {
  const action = state.toastActionHandler;
  hideToast();
  if (action) action();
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
els.activateVisible.addEventListener("click", () => {
  els.bulkMenu.open = false;
  void setVisibleActive(true);
});
els.deactivateVisible.addEventListener("click", () => {
  els.bulkMenu.open = false;
  void setVisibleActive(false);
});
els.deactivateAll.addEventListener("click", () => {
  els.bulkMenu.open = false;
  void deactivateAll();
});
els.undoBtn.addEventListener("click", () => void undoActive());
els.closeDetail.addEventListener("click", closeDetail);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (els.confirmDialog.open) return;
    if (closeTransient()) event.preventDefault();
  }
});
document.addEventListener("click", (event) => {
  if (!els.bulkMenu.open) return;
  if (!els.bulkMenu.contains(event.target)) els.bulkMenu.open = false;
});
document.addEventListener("click", (event) => {
  if (els.bankPanel.hidden && els.helpPanel.hidden) return;
  if (els.bankPanel.contains(event.target) || els.helpPanel.contains(event.target)) return;
  if (event.target === els.bankBtn || event.target.closest("#bankBtn")) return;
  if (event.target === els.helpBtn || event.target.closest("#helpBtn")) return;
  closePanels(false);
});

for (const btn of els.compactTabs.querySelectorAll("[data-ctab]")) {
  btn.dataset.focusKey = `ctab:${btn.dataset.ctab}`;
  btn.addEventListener("click", () => {
    state.compactTab = btn.dataset.ctab;
    state.detailOpen = false;
    saveUiState();
    if (state.compactTab === "usage") void loadUsageRaw().then(() => renderAll());
    else renderAll();
  });
}
for (const btn of els.expandedTabs.querySelectorAll("[data-etab]")) {
  btn.dataset.focusKey = `etab:${btn.dataset.etab}`;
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

function initStaticFocusKeys() {
  const pairs = [
    [els.search, "search"],
    [els.categorySelect, "category"],
    [els.sortSelect, "sort"],
    [els.bankPath, "bank-path"],
    [els.saveBank, "bank-save"],
    [els.reloadBank, "bank-reload"],
    [els.refreshBtn, "refresh"],
    [els.bankBtn, "bank-btn"],
    [els.helpBtn, "help-btn"],
    [els.bankClose, "bank-close"],
    [els.helpClose, "help-close"],
    [els.closeDetail, "close-detail"],
    [els.undoBtn, "undo"],
    [els.activateVisible, "bulk-activate"],
    [els.deactivateVisible, "bulk-deactivate"],
    [els.deactivateAll, "bulk-deactivate-all"],
  ];
  for (const [el, key] of pairs) if (el) el.dataset.focusKey = key;
}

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

initStaticFocusKeys();

host.onReady((ctx) => {
  applyHostReady(ctx, document.documentElement);
  updateLayout(ctx.surface);
  els.project.textContent = ctx.directory || "Sin proyecto abierto";
  els.project.title = ctx.directory || "";
  const changed = state.directory !== ctx.directory;
  state.directory = ctx.directory;
  if (changed || !state.initialized) {
    state.initialized = true;
    state.detailOpen = false;
    state.usageSlot = null;
    state.usageDay = null;
    state.selectedId = state.selectedId || null;
    void init();
  } else {
    renderAll();
  }
});

updateLayout("page");
renderAll();
