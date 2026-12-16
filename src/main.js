import { createOpenChamberHost, applyHostReady } from "./infrastructure/openchamber-host.js";
import {
  normalizeBankPath,
  activeFromConfig,
  readProjectConfig,
  persistProjectConfig,
  loadConsent,
  saveConsent,
} from "./application/project-service.js";
import { loadBank, loadSkillContent } from "./application/bank-service.js";
import { discoverProjectSkills } from "./application/discovery-service.js";
import {
  inspectSkillViaService,
  importSkillViaService,
  registerImportedSkill,
  finalizeSkillMoveViaService,
  rollbackImportedSkillViaService,
} from "./application/import-service.js";
import {
  readUsageEvents,
  appendExtensionEvent,
  clearUsageEvents,
  requestHistoryImport,
} from "./application/usage-service.js";
import {
  activeEntries,
  activeTokensFor,
  filteredSkills,
  managedExternalSkills,
  splitFrontmatter,
} from "./domain/skills.js";
import { skillEffect } from "./domain/config.js";
import { formatBytes, formatTokens, errorText } from "./ui/format.js";
import {
  confirmAction,
  hideToast,
  showToast,
  setError,
  openPanel,
  closePanels,
  closeTransient,
  initStaticFocusKeys,
} from "./ui/feedback.js";
import { renderDetail } from "./ui/render-skills.js";
import { renderImportPreview, resetImportForm, showImportError } from "./ui/import-dialog.js";
import { renderAll } from "./ui/render-all.js";
import { getElements } from "./ui/elements.js";

const host = createOpenChamberHost();
const els = getElements();
const DEFAULT_BANK = "~/Documents/opencode-skills";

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
  importPreview: null,
  importBusy: false,
  undo: null,
  toastTimer: null,
  toastActionHandler: null,
};

const app = {
  host,
  state,
  els,
  actions: {},
  pendingFocusKey: null,
};

let uiSaveTimer = null;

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

function clearFilters() {
  state.query = "";
  state.stateFilter = "all";
  state.categoryFilter = "all";
  els.search.value = "";
  saveUiState();
  renderAll(app);
  els.search.focus();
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
  renderAll(app);
  try {
    const response = await requestHistoryImport(host, state.bankPath);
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
    showToast(
      app,
      `Historial importado: ${data.imported} eventos de ${data.allowedSkills ?? "todas las"} skills del banco.`,
      "success",
    );
  } catch (error) {
    const code = error && typeof error === "object" ? error.code : "";
    if (code === "NO_SERVICE") {
      showToast(
        app,
        "El servicio local no está aprobado o no está disponible. Activa el permiso «Ejecutar un servicio local» en Settings → Extensions.",
        "error",
      );
    } else {
      showToast(app, `No se pudo importar el historial: ${errorText(error)}`, "error");
    }
  } finally {
    state.importing = false;
    renderAll(app);
  }
}

async function clearUsageHistory() {
  const ok = await confirmAction(app, {
    title: "¿Borrar el historial de uso?",
    body: "Se eliminarán los registros locales de uso de los últimos 90 días.\nNo afecta a tus skills ni a su configuración.",
    confirmLabel: "Borrar historial",
    danger: true,
  });
  if (!ok) return;
  try {
    await clearUsageEvents(host);
    await loadUsageRaw();
    showToast(app, "Historial de uso borrado.", "info");
  } catch (error) {
    setError(app, errorText(error), { title: "No se pudo borrar el historial de uso" });
  }
  renderAll(app);
}

async function loadAll() {
  if (state.loading) return;
  state.loading = true;
  state.error = "";
  state.errorTitle = "";
  state.errorRetry = null;
  renderAll(app);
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
      const projectConfig = await readProjectConfig(host);
      state.configPath = projectConfig.path;
      state.configText = projectConfig.text;
      state.config = projectConfig.config;
      state.active = activeFromConfig(projectConfig.config);
      state.managedExternal = await loadConsent(host, state.directory);
      try {
        state.discovered = await discoverProjectSkills(host, {
          config: projectConfig.config,
          bankPath: state.bankPath,
          bankSkillIds: new Set(state.skills.map((s) => s.id)),
          directory: state.directory,
        });
        // Skills del banco ya presentes en el proyecto sin regla explícita: OpenCode las expone por defecto.
        for (const skill of state.discovered.matched) {
          if (skillEffect(projectConfig.config, skill.id) === null) state.active.add(skill.id);
        }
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

    const cats = new Set(state.skills.map((s) => s.category || "otros"));
    if (state.categoryFilter !== "all" && !cats.has(state.categoryFilter)) state.categoryFilter = "all";
    const ids = new Set(state.skills.map((s) => s.id));
    if (!state.selectedId || !ids.has(state.selectedId)) {
      const firstActive = state.skills.find((skill) => state.active.has(skill.id));
      state.selectedId = firstActive?.id || state.skills[0]?.id || null;
    }
    if (state.selectedId) void loadPreview(state.selectedId);
  } catch (error) {
    setError(app, errorText(error), {
      title: "No se pudo cargar el banco o la configuración",
      onRetry: () => void loadAll(),
    });
  } finally {
    state.loading = false;
    state.loadedOnce = true;
    renderAll(app);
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
    showToast(app, "Ruta del banco guardada.", "success");
    closePanels(app, false);
    await loadAll();
  } catch (error) {
    els.bankError.hidden = false;
    els.bankError.textContent = errorText(error);
    els.bankPath.focus();
  } finally {
    state.saving = false;
    renderAll(app);
  }
}

async function persistActive(nextActive, options = {}) {
  if (!state.directory) {
    setError(app, "Abre un proyecto para activar skills.", { title: "Sin proyecto abierto" });
    renderAll(app);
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
  renderAll(app);
  try {
    const persisted = await persistProjectConfig(host, state, nextActive, managed, options.removeRuleIds || []);
    state.configPath = persisted.path;
    state.configText = persisted.text;
    state.config = persisted.config;
    state.active = activeFromConfig(persisted.config);
    if (options.managedOverride) {
      state.managedExternal = new Set(managed);
      await saveConsent(host, state.directory, state.managedExternal);
    }
    state.undo = options.clearUndo
      ? null
      : { active: previous, managed: previousManaged, selectedId: state.selectedId };
    const count = activeEntries(state).length;
    if (!options.silent) {
      showToast(
        app,
        `Configuración aplicada: ${count} skill${count === 1 ? "" : "s"} activa${count === 1 ? "" : "s"}.`,
        "success",
        {
          actionLabel: state.undo ? "Deshacer" : undefined,
          onAction: state.undo ? () => undoActive() : undefined,
          duration: 7000,
        },
      );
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
    setError(app, errorText(error), {
      title: "No se pudo guardar la configuración del proyecto. No se aplicó ningún cambio.",
    });
    return false;
  } finally {
    state.saving = false;
    renderAll(app);
  }
}

async function toggleSkill(id, checked) {
  const next = new Set(state.active);
  if (checked) next.add(id);
  else next.delete(id);
  await persistActive(next);
}

async function setVisibleActive(active) {
  const visible = filteredSkills(state);
  const next = new Set(state.active);
  for (const skill of visible) {
    if (active) next.add(skill.id);
    else next.delete(skill.id);
  }
  const changed = visible.some((skill) => state.active.has(skill.id) !== active);
  if (!changed) {
    showToast(
      app,
      active ? "Todas las skills visibles ya están activas." : "Todas las skills visibles ya están inactivas.",
      "info",
    );
    return;
  }
  const ok = await persistActive(next, { silent: true });
  if (ok) {
    showToast(
      app,
      `${active ? "Activadas" : "Desactivadas"} ${visible.length} skill${visible.length === 1 ? "" : "s"} visibles.`,
      "success",
      { actionLabel: "Deshacer", onAction: () => undoActive(), duration: 7000 },
    );
  }
}

async function deactivateAll() {
  const active = activeEntries(state);
  if (!active.length) return;
  const okConfirm = await confirmAction(app, {
    title: "¿Desactivar todas las skills activas?",
    body: `Se desactivarán ${active.length} skill${active.length === 1 ? "" : "s"} (incluidas las externas gestionadas).\nCoste actual: ${formatTokens(activeTokensFor(active))} tok/sesión.`,
    confirmLabel: "Desactivar todas",
    danger: true,
  });
  if (!okConfirm) return;
  const ok = await persistActive(new Set(), { silent: true });
  if (ok) {
    showToast(app, "Todas las skills quedaron inactivas.", "success", {
      actionLabel: "Deshacer",
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
}

async function undoActive() {
  if (!state.undo) return;
  const snapshot = state.undo;
  const ok = await persistActive(new Set(snapshot.active), {
    clearUndo: true,
    managedOverride: new Set(snapshot.managed),
    silent: true,
  });
  if (ok) showToast(app, "Cambios deshechos.", "success");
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
      showToast(app, `El paquete «${name}» ya está activo completo.`, "info");
      return;
    }
    const externalActive = managedExternalSkills(state).filter((s) => state.active.has(s.id));
    const before = activeTokensFor([...currentBankActive, ...externalActive]);
    const after = activeTokensFor([...state.skills.filter((s) => targetSet.has(s.id)), ...externalActive]);
    const delta = after - before;
    const okConfirm = await confirmAction(app, {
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
    showToast(app, `Paquete «${name}» ${mode === "replace" ? "aplicado" : "sumado"}.`, "success", {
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
    showToast(app, `Gestión permitida para «${id}». Queda inactiva (0 tokens); actívala con el switch.`, "success", {
      actionLabel: "Deshacer",
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
}

async function revokeExternal(id) {
  const okConfirm = await confirmAction(app, {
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
  const ok = await persistActive(nextActive, {
    managedOverride: nextManaged,
    removeRuleIds: [id],
    silent: true,
  });
  if (ok) {
    showToast(app, `«${id}» ya no es gestionada por Skills Bank.`, "success", {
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
    renderDetail(app);
    return;
  }
  state.previewId = id;
  state.previewContent = "";
  state.previewLoading = true;
  state.previewError = "";
  renderDetail(app);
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
  if (state.selectedId === id) renderDetail(app);
}

function selectSkill(id) {
  state.selectedId = id;
  state.detailOpen = true;
  state.previewId = id;
  state.previewContent = "";
  state.previewLoading = true;
  state.previewError = "";
  if (state.layout === "compact") app.pendingFocusKey = "detail-close";
  saveUiState();
  renderAll(app);
  void loadPreview(id);
}

function closeDetail() {
  state.detailOpen = false;
  els.detailPane.classList.remove("open");
  if (state.layout === "compact" && state.selectedId) app.pendingFocusKey = `row:${state.selectedId}`;
  renderAll(app);
}

async function invokeSkill(skill) {
  if (state.invoking) return;
  state.invoking = true;
  state.error = "";
  state.errorTitle = "";
  state.errorRetry = null;
  renderDetail(app);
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
    showToast(app, `Invocación de «${skill.id}» colocada en el chat. Pulsa enviar para aplicarla.`, "success");
  } catch (error) {
    setError(app, errorText(error), { title: "No se pudo invocar la skill" });
  } finally {
    state.invoking = false;
    renderAll(app);
  }
}

async function copyId(skill) {
  try {
    await host.writeClipboard(skill.id);
    showToast(app, `ID copiado: ${skill.id}`, "success");
  } catch (error) {
    showToast(app, `No se pudo copiar: ${errorText(error)}`, "error");
  }
}

function openSkillFromUsage(id) {
  const exists = state.skills.some((skill) => skill.id === id);
  if (!exists) {
    showToast(app, `«${id}» ya no está en el banco actual.`, "info");
    return;
  }
  state.selectedId = id;
  state.detailOpen = true;
  if (state.layout === "compact") {
    state.compactTab = "skills";
    app.pendingFocusKey = "detail-close";
  } else {
    app.pendingFocusKey = `row:${id}`;
  }
  saveUiState();
  renderAll(app);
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
      `${index + 1}. ${item.id} — ${item.total} usos (${item.auto} auto, ${item.manual} manual) · ${formatTokens(item.estTokens)} tok est. · última ${formatLastUsedForReport(item.lastUsed)}`,
    );
  }
  if (agg.ranking.length > 30) lines.push(`… y ${agg.ranking.length - 30} skills más.`);
  try {
    await host.writeClipboard(lines.join("\n"));
    showToast(app, "Informe de uso copiado al portapapeles.", "success");
  } catch (error) {
    showToast(app, `No se pudo copiar el informe: ${errorText(error)}`, "error");
  }
}

function formatLastUsedForReport(ts) {
  if (!ts) return "nunca";
  const date = new Date(ts);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function openImportDialog(prefill = {}) {
  resetImportForm(app, prefill);
  if (typeof els.importDialog.showModal === "function") {
    if (!els.importDialog.open) els.importDialog.showModal();
  } else {
    els.importDialog.setAttribute("open", "");
  }
  if (prefill.sourcePath) void inspectImportPreview();
  else els.importSource.focus();
}

async function inspectImportPreview() {
  if (state.importBusy) return null;
  const sourcePath = els.importSource.value.trim();
  const id = els.importId.value.trim() || null;
  const mode = els.importMode.value;
  showImportError(app, "");
  if (!sourcePath) {
    showImportError(app, "Indica la ruta de la carpeta de la skill o de su SKILL.md.");
    els.importSource.focus();
    els.importConfirmBtn.disabled = true;
    return null;
  }
  const looksAbsolute = /^(?:[A-Za-z]:[\\/]|\\\\|\/|~[\\/])/.test(sourcePath);
  if (!state.directory && !looksAbsolute) {
    showImportError(app, "Sin proyecto abierto indica una ruta absoluta o que empiece por ~/ (no se pueden resolver rutas relativas).");
    els.importSource.focus();
    els.importConfirmBtn.disabled = true;
    return null;
  }
  state.importBusy = true;
  els.importInspectBtn.disabled = true;
  els.importConfirmBtn.disabled = true;
  els.importInspectBtn.textContent = "Revisando…";
  try {
    const preview = await inspectSkillViaService(host, {
      directory: state.directory,
      sourcePath,
      bankPath: state.bankPath,
      id,
    });
    state.importPreview = preview;
    renderImportPreview(app, preview);
    if (mode === "move" && !preview.canMove) {
      showImportError(app, preview.moveReason || "No se puede mover esta skill; usa Solo copiar.");
      return preview;
    }
    els.importConfirmBtn.disabled = false;
    return preview;
  } catch (error) {
    state.importPreview = null;
    els.importPreview.hidden = true;
    showImportError(app, errorText(error));
    return null;
  } finally {
    state.importBusy = false;
    els.importInspectBtn.disabled = false;
    els.importInspectBtn.textContent = "Revisar";
  }
}

async function importSkillFromBank() {
  if (state.importBusy) return;
  const sourcePath = els.importSource.value.trim();
  const mode = els.importMode.value === "move" ? "move" : "copy";
  const preview = await inspectImportPreview();
  if (!preview) return;
  if (mode === "move" && !preview.canMove) return;
  const wasActive = state.skills.some((skill) => skill.id === preview.id)
    ? state.active.has(preview.id)
    : state.discovered.external.some((skill) => skill.id === preview.id)
      ? state.managedExternal.has(preview.id)
        ? state.active.has(preview.id)
        : true
      : false;

  const actionLabel = preview.targetExists ? "Reemplazar" : mode === "move" ? "Mover al banco" : "Importar al banco";
  const lines = [
    `Origen: ${preview.sourceDir || sourcePath}`,
    `Destino: ${preview.targetPath}`,
    `Modo: ${mode === "move" ? "Mover y quitar el origen tras verificar la copia" : "Solo copiar (el origen se conserva)"}`,
    `Contenido: ${preview.filesCount} archivo${preview.filesCount === 1 ? "" : "s"} · ${formatBytes(preview.totalBytes)}`,
    `Licencia detectada: ${preview.license}${preview.licenseFiles.length ? ` (${preview.licenseFiles.join(", ")})` : ""}`,
  ];
  if (preview.targetExists) lines.push("Ya existe una skill con ese ID: se guardará un backup en .backups antes de reemplazarla.");
  if (mode === "move" && preview.outsideProject) lines.push("El origen está fuera del proyecto actual: la carpeta original se eliminará tras verificar la copia.");
  const okConfirm = await confirmAction(app, {
    title: preview.targetExists ? `¿Reemplazar «${preview.id}» en el banco?` : `¿Importar «${preview.id}» al banco?`,
    body: lines.join("\n"),
    confirmLabel: actionLabel,
    danger: mode === "move" || preview.targetExists,
  });
  if (!okConfirm) return;

  state.importBusy = true;
  els.importConfirmBtn.disabled = true;
  els.importConfirmBtn.textContent = "Importando…";
  try {
    let result = await importSkillViaService(host, {
      directory: state.directory,
      sourcePath,
      bankPath: state.bankPath,
      id: preview.id,
      mode,
      overwrite: false,
    });
    if (!result.ok && result.code === "conflict") {
      const overwrite = await confirmAction(app, {
        title: `¿Reemplazar «${preview.id}»?`,
        body: `Ya existe una skill «${preview.id}» en el banco.\nSe guardará una copia de seguridad en .backups antes de reemplazarla y no se puede deshacer desde el panel.`,
        confirmLabel: "Reemplazar",
        danger: true,
      });
      if (!overwrite) return;
      result = await importSkillViaService(host, {
        directory: state.directory,
        sourcePath,
        bankPath: state.bankPath,
        id: preview.id,
        mode,
        overwrite: true,
      });
    }
    if (!result.ok) throw new Error(result.error || "No se pudo importar la skill al banco.");
    try {
      await registerImportedSkill(host, state.bankPath, result);
    } catch (catalogError) {
      try {
        await rollbackImportedSkillViaService(host, {
          bankPath: state.bankPath,
          id: result.id,
          backupPath: result.backupPath || null,
        });
      } catch {
        /* rollback best-effort */
      }
      throw new Error(
        `No se pudo registrar la skill en catalog.json; se revirtió la copia en el banco: ${errorText(catalogError)}`,
      );
    }
    let moveWarning = "";
    if (mode === "move") {
      try {
        const removed = await finalizeSkillMoveViaService(host, {
          directory: state.directory,
          sourcePath,
          bankPath: state.bankPath,
          expectedChecksum: result.checksum,
        });
        if (!removed.ok) throw new Error(removed.error || "No se pudo quitar el origen.");
        result.removedSource = true;
      } catch (removeError) {
        moveWarning = ` La skill quedó en el banco, pero no se pudo quitar el origen: ${errorText(removeError)}`;
      }
    }
    els.importDialog.close();
    await loadAll();
    if (wasActive && state.directory && state.skills.some((skill) => skill.id === result.id) && !state.active.has(result.id)) {
      await persistActive(new Set(state.active).add(result.id), { silent: true });
    }
    state.selectedId = result.id;
    saveUiState();
    renderAll(app);
    showToast(
      app,
      moveWarning
        ? `Skill «${result.id}» copiada al banco.${moveWarning}`
        : `Skill «${result.id}» ${mode === "move" ? "movida" : "copiada"} al banco${result.backupPath ? " (con backup de la versión anterior)" : ""}.`,
      moveWarning ? "info" : "success",
      moveWarning ? { duration: 9000 } : undefined,
    );
  } catch (error) {
    showImportError(app, errorText(error));
  } finally {
    state.importBusy = false;
    els.importConfirmBtn.disabled = false;
    els.importConfirmBtn.textContent = "Importar al banco";
    renderAll(app);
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

const actions = {
  renderAll: () => renderAll(app),
  saveUiState,
  loadAll,
  loadUsageRaw,
  importHistory,
  clearUsageHistory,
  saveBankPath,
  persistActive,
  toggleSkill,
  setVisibleActive,
  deactivateAll,
  undoActive,
  applyPackage,
  permitExternal,
  revokeExternal,
  toggleExternal,
  loadPreview,
  selectSkill,
  closeDetail,
  invokeSkill,
  copyId,
  openSkillFromUsage,
  copyUsageReport,
  openImportDialog,
  openPanel: (name) => openPanel(app, name),
  clearFilters,
};
app.actions = actions;

function closePanelsAction(restoreFocus = true) {
  closePanels(app, restoreFocus);
}

function closeTransientAction() {
  return closeTransient(app);
}

els.saveBank.addEventListener("click", saveBankPath);
els.reloadBank.addEventListener("click", () => void loadAll());
els.refreshBtn.addEventListener("click", () => void loadAll());
els.bankBtn.addEventListener("click", () => openPanel(app, "bank"));
els.helpBtn.addEventListener("click", () => openPanel(app, "help"));
els.bankClose.addEventListener("click", () => closePanelsAction(true));
els.helpClose.addEventListener("click", () => closePanelsAction(true));
els.errorDismiss.addEventListener("click", () => {
  setError(app, "");
  renderAll(app);
});
els.errorRetry.addEventListener("click", () => {
  const retry = state.errorRetry;
  setError(app, "");
  if (retry) retry();
  else renderAll(app);
});
els.toastClose.addEventListener("click", () => hideToast(app));
els.toastAction.addEventListener("click", () => {
  const action = state.toastActionHandler;
  hideToast(app);
  if (action) action();
});
els.search.addEventListener("input", () => {
  state.query = els.search.value;
  saveUiState();
  renderAll(app);
});
els.categorySelect.addEventListener("change", () => {
  state.categoryFilter = els.categorySelect.value;
  saveUiState();
  renderAll(app);
});
els.sortSelect.addEventListener("change", () => {
  state.sort = els.sortSelect.value;
  saveUiState();
  renderAll(app);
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
els.importCancelBtn.addEventListener("click", () => els.importDialog.close());
els.importInspectBtn.addEventListener("click", () => void inspectImportPreview());
els.importConfirmBtn.addEventListener("click", () => void importSkillFromBank());
for (const el of [els.importSource, els.importId, els.importMode]) {
  const reset = () => {
    state.importPreview = null;
    els.importConfirmBtn.disabled = true;
    showImportError(app, "");
  };
  el.addEventListener("input", reset);
  el.addEventListener("change", reset);
}
els.importDialog.addEventListener("close", () => {
  state.importPreview = null;
  showImportError(app, "");
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (els.confirmDialog.open) return;
    if (closeTransientAction()) event.preventDefault();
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
  closePanelsAction(false);
});

for (const btn of els.compactTabs.querySelectorAll("[data-ctab]")) {
  btn.dataset.focusKey = `ctab:${btn.dataset.ctab}`;
  btn.addEventListener("click", () => {
    state.compactTab = btn.dataset.ctab;
    state.detailOpen = false;
    saveUiState();
    if (state.compactTab === "usage") void loadUsageRaw().then(() => renderAll(app));
    else renderAll(app);
  });
}
for (const btn of els.expandedTabs.querySelectorAll("[data-etab]")) {
  btn.dataset.focusKey = `etab:${btn.dataset.etab}`;
  btn.addEventListener("click", () => {
    state.expandedTab = btn.dataset.etab;
    saveUiState();
    if (state.expandedTab === "usage") void loadUsageRaw().then(() => renderAll(app));
    else renderAll(app);
  });
}
window.addEventListener("resize", () => {
  const changed = updateLayout(state.surface);
  if (changed) renderAll(app);
});

initStaticFocusKeys(app);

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
        if ([7, 30, 90, 180, 365].includes(Number(saved.usageRange))) state.usageRange = Number(saved.usageRange);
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
  els.project.title = ctx.directory || "";
  const changed = state.directory !== ctx.directory;
  state.directory = ctx.directory;
  if (ctx.directory) {
    const parts = ctx.directory.replace(/[\\/]+$/, "").split(/[\\/]/);
    els.project.textContent = parts[parts.length - 1] || ctx.directory;
  } else {
    els.project.textContent = "Sin proyecto abierto";
  }
  if (changed || !state.initialized) {
    state.initialized = true;
    state.detailOpen = false;
    state.usageSlot = null;
    state.usageDay = null;
    state.selectedId = state.selectedId || null;
    void init();
  } else {
    renderAll(app);
  }
});

setInterval(async () => {
  if (
    document.hidden ||
    els.usagePane.hidden ||
    state.usageLoading ||
    state.importing ||
    state.loading ||
    state.saving ||
    els.confirmDialog.open ||
    els.importDialog.open
  )
    return;
  const previousCount = state.usageEvents.length;
  const previousLast = state.usageEvents.length ? state.usageEvents[state.usageEvents.length - 1].ts : "";
  await loadUsageRaw();
  const last = state.usageEvents.length ? state.usageEvents[state.usageEvents.length - 1].ts : "";
  if (state.usageEvents.length !== previousCount || last !== previousLast) renderAll(app);
}, 15000);

updateLayout("page");
renderAll(app);
