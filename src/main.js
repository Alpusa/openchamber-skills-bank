import { createOpenChamberHost, applyHostReady } from "./infrastructure/openchamber-host.js";
import {
  normalizeBankPath,
  activeFromConfig,
  readProjectConfig,
  persistProjectConfig,
  loadConsent,
  saveConsent,
  loadPackageState,
  savePackageState,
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
import { planApplyPackage, planRemovePackage } from "./domain/packages.js";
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
import {
  importMoveReason,
  renderImportPreview,
  resetImportForm,
  showImportError,
  syncImportControls,
} from "./ui/import-dialog.js";
import { renderAll } from "./ui/render-all.js";
import { getElements } from "./ui/elements.js";
import { applyStaticTranslations, setLanguage, t } from "./ui/i18n.js";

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
  appliedPackages: {},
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
  importBusyAction: null,
  language: "auto",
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
        language: state.language,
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
      t("history.imported", {
        imported: data.imported,
        allowed: data.allowedSkills ?? t("history.allSkills"),
      }),
      "success",
    );
  } catch (error) {
    const code = error && typeof error === "object" ? error.code : "";
    if (code === "NO_SERVICE") {
      showToast(app, t("history.noService"), "error");
    } else {
      showToast(app, t("history.importFailed", { error: errorText(error) }), "error");
    }
  } finally {
    state.importing = false;
    renderAll(app);
  }
}

async function clearUsageHistory() {
  const ok = await confirmAction(app, {
    title: t("usage.clearTitle"),
    body: t("usage.clearBody"),
    confirmLabel: t("usage.clearConfirm"),
    danger: true,
  });
  if (!ok) return;
  try {
    await clearUsageEvents(host);
    await loadUsageRaw();
    showToast(app, t("usage.cleared"), "info");
  } catch (error) {
    setError(app, errorText(error), { title: t("usage.clearErrorTitle") });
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
      state.managedExternal = await loadConsent(host, state.directory);
      state.appliedPackages = await loadPackageState(host, state.directory);
      try {
        state.discovered = await discoverProjectSkills(host, {
          config: projectConfig.config,
          bankPath: state.bankPath,
          bankSkillIds: new Set(state.skills.map((s) => s.id)),
          directory: state.directory,
        });
      } catch {
        state.discovered = { external: [], matched: [], unreadable: [] };
      }
      // Los IDs conocidos permiten evaluar también reglas wildcard (p. ej. flutter-*).
      state.active = activeFromConfig(projectConfig.config, [
        ...state.skills.map((s) => s.id),
        ...state.managedExternal,
      ]);
      // Skills del banco ya presentes en el proyecto sin regla explícita: OpenCode las expone por defecto.
      for (const skill of state.discovered.matched) {
        if (skillEffect(projectConfig.config, skill.id) === null) state.active.add(skill.id);
      }
      for (const id of state.managedExternal) {
        if (skillEffect(projectConfig.config, id) === null) state.active.delete(id);
      }
    } else {
      state.active = new Set();
      state.managedExternal = new Set();
      state.appliedPackages = {};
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
      title: t("error.loadTitle"),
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
    const info = await host.stat(`${next}/skills`).catch(() => null);
    if (!info || info.kind !== "directory") throw new Error(t("bank.missingSkills", { path: next }));
    await host.storage.set("bankPath", next);
    state.bankPath = next;
    showToast(app, t("bank.saved"), "success");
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
    setError(app, t("error.noProjectBody"), { title: t("error.noProjectTitle") });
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
  const previousApplied = state.appliedPackages;
  const hasAppliedChange = Object.prototype.hasOwnProperty.call(options, "appliedPackages");
  if (hasAppliedChange) state.appliedPackages = options.appliedPackages;
  const managed = options.managedOverride || state.managedExternal;
  renderAll(app);
  try {
    const persisted = await persistProjectConfig(host, state, nextActive, managed, options.removeRuleIds || []);
    state.configPath = persisted.path;
    state.configText = persisted.text;
    state.config = persisted.config;
    state.active = activeFromConfig(persisted.config, [
      ...state.skills.map((s) => s.id),
      ...managed,
    ]);
    if (options.managedOverride) {
      state.managedExternal = new Set(managed);
      await saveConsent(host, state.directory, state.managedExternal);
    }
    if (hasAppliedChange) await savePackageState(host, state.directory, state.appliedPackages);
    state.undo = options.clearUndo
      ? null
      : {
          active: previous,
          managed: previousManaged,
          appliedPackages: previousApplied,
          selectedId: state.selectedId,
        };
    const count = activeEntries(state).length;
    if (!options.silent) {
      showToast(
        app,
        t("settings.applied", { count }),
        "success",
        {
          actionLabel: state.undo ? t("common.undo") : undefined,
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
    state.appliedPackages = previousApplied;
    setError(app, errorText(error), {
      title: t("error.saveConfig"),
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
    showToast(app, active ? t("visible.alreadyActive") : t("visible.alreadyInactive"), "info");
    return;
  }
  const ok = await persistActive(next, { silent: true });
  if (ok) {
    showToast(
      app,
      t(active ? "visible.activated" : "visible.deactivated", { count: visible.length }),
      "success",
      { actionLabel: t("common.undo"), onAction: () => undoActive(), duration: 7000 },
    );
  }
}

async function deactivateAll() {
  const active = activeEntries(state);
  if (!active.length) return;
  const okConfirm = await confirmAction(app, {
    title: t("allDeactivate.title"),
    body: t("allDeactivate.body", { count: active.length, tokens: formatTokens(activeTokensFor(active)) }),
    confirmLabel: t("allDeactivate.confirm"),
    danger: true,
  });
  if (!okConfirm) return;
  const ok = await persistActive(new Set(), { silent: true });
  if (ok) {
    showToast(app, t("allDeactivate.success"), "success", {
      actionLabel: t("common.undo"),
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
    appliedPackages: snapshot.appliedPackages,
    silent: true,
  });
  if (ok) showToast(app, t("undo.success"), "success");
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
      showToast(app, t("pkg.alreadyComplete", { name }), "info");
      return;
    }
    const externalActive = managedExternalSkills(state).filter((s) => state.active.has(s.id));
    const before = activeTokensFor([...currentBankActive, ...externalActive]);
    const after = activeTokensFor([...state.skills.filter((s) => targetSet.has(s.id)), ...externalActive]);
    const delta = after - before;
    const okConfirm = await confirmAction(app, {
      title: t("pkg.replace.title", { name }),
      body: t("pkg.replace.body", {
        removed: removed.length,
        added: added.length,
        tokens: formatTokens(after),
        before: formatTokens(before),
        delta,
        absDelta: formatTokens(Math.abs(delta)),
      }),
      confirmLabel: t("pkg.replace.confirm"),
    });
    if (!okConfirm) return;
    next = new Set([...state.active].filter((id) => !bankIds.has(id)));
    for (const id of ids) next.add(id);
  } else {
    next = new Set([...state.active, ...ids]);
  }
  const plan = planApplyPackage({
    appliedPackages: state.appliedPackages,
    name,
    mode,
    ids,
    bankIds: [...bankIds],
    activeIds: state.active,
    now: new Date().toISOString(),
  });
  const ok = await persistActive(plan.nextActive, { silent: true, appliedPackages: plan.nextApplied });
  if (ok) {
    showToast(app, t(mode === "replace" ? "pkg.applied" : "pkg.added", { name }), "success", {
      actionLabel: t("common.undo"),
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
}

async function removePackage(name) {
  if (state.saving) return;
  const pkg = state.packages[name];
  if (!pkg || !Array.isArray(pkg.skills)) return;
  const validIds = new Set(state.skills.map((s) => s.id));
  const packageIds = pkg.skills.filter((id) => typeof id === "string" && validIds.has(id));
  if (!packageIds.length) return;
  const bankIds = state.skills.map((s) => s.id);
  let appliedPackages = state.appliedPackages || {};
  if (!appliedPackages[name]) {
    // Paquetes activos antes de existir el seguimiento: se conserva lo activo fuera del paquete.
    const packageSet = new Set(packageIds);
    const beforeActive = bankIds.filter((id) => state.active.has(id) && !packageSet.has(id));
    appliedPackages = {
      ...appliedPackages,
      [name]: { mode: "add", ids: packageIds, beforeActive, appliedAt: "" },
    };
  }
  const plan = planRemovePackage({
    name,
    appliedPackages,
    activeIds: state.active,
    bankIds,
  });
  const deactivatedLabel = plan.deactivated.length ? plan.deactivated.join(", ") : t("pkg.noneItems");
  const preservedLabel = plan.preserved.length ? plan.preserved.join(", ") : t("pkg.noneItems");
  const okConfirm = await confirmAction(app, {
    title: t("pkg.remove.title", { name }),
    body: t("pkg.remove.body", { deactivated: deactivatedLabel, preserved: preservedLabel }),
    confirmLabel: t("pkg.remove.confirm"),
    danger: true,
  });
  if (!okConfirm) return;
  const ok = await persistActive(plan.nextActive, { silent: true, appliedPackages: plan.nextApplied });
  if (ok) {
    showToast(app, t("pkg.removed", { name }), "success", {
      actionLabel: t("common.undo"),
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
    showToast(app, t("external.permitToast", { id }), "success", {
      actionLabel: t("common.undo"),
      onAction: () => undoActive(),
      duration: 7000,
    });
  }
}

async function revokeExternal(id) {
  const okConfirm = await confirmAction(app, {
    title: t("external.revoke.title", { id }),
    body: t("external.revoke.body"),
    confirmLabel: t("external.revoke.confirm"),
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
    showToast(app, t("external.revoke.success", { id }), "success", {
      actionLabel: t("common.undo"),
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
    if (!state.directory) throw new Error(t("invoke.noProject"));
    const content = await loadSkillContent(host, state.bankPath, skill.id);
    const { body } = splitFrontmatter(content);
    const header = t("invoke.header", { id: skill.id, dir: `${state.bankPath}/skills/${skill.id}` });
    let text = header + body.trim();
    if (text.length > 14000) {
      text =
        header +
        t("invoke.tooLong", {
          file: `${state.bankPath}/skills/${skill.id}/SKILL.md`,
          description: skill.description,
        });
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
    showToast(app, t("invoke.toast", { id: skill.id }), "success");
  } catch (error) {
    setError(app, errorText(error), { title: t("invoke.errorTitle") });
  } finally {
    state.invoking = false;
    renderAll(app);
  }
}

async function copyId(skill) {
  try {
    await host.writeClipboard(skill.id);
    showToast(app, t("copy.idSuccess", { id: skill.id }), "success");
  } catch (error) {
    showToast(app, t("copy.idError", { error: errorText(error) }), "error");
  }
}

function openSkillFromUsage(id) {
  const exists = state.skills.some((skill) => skill.id === id);
  if (!exists) {
    showToast(app, t("usage.skillMissing", { id }), "info");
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
    t("report.title"),
    t("report.period", { days: agg.rangeDays }),
    t("report.scope", { scope: scopeLabel }),
    t("report.filter", { filter: filterLabel || t("report.none") }),
    t("report.invocations", { total: agg.totalLoads, auto: agg.autoCount, manual: agg.manualCount }),
    t("report.tokens", {
      tokens: formatTokens(agg.ranking.reduce((sum, item) => sum + item.estTokens, 0)),
    }),
    "",
    t("report.ranking"),
  ];
  if (!agg.ranking.length) lines.push(t("report.empty"));
  for (const [index, item] of agg.ranking.slice(0, 30).entries()) {
    lines.push(
      t("report.line", {
        index: index + 1,
        id: item.id,
        total: item.total,
        auto: item.auto,
        manual: item.manual,
        tokens: formatTokens(item.estTokens),
        last: formatLastUsedForReport(item.lastUsed),
      }),
    );
  }
  if (agg.ranking.length > 30) lines.push(t("report.more", { count: agg.ranking.length - 30 }));
  try {
    await host.writeClipboard(lines.join("\n"));
    showToast(app, t("report.copied"), "success");
  } catch (error) {
    showToast(app, t("report.copyError", { error: errorText(error) }), "error");
  }
}

function formatLastUsedForReport(ts) {
  if (!ts) return t("time.never");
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
    showImportError(app, t("import.sourceRequired"));
    els.importSource.focus();
    state.importPreview = null;
    syncImportControls(app);
    return null;
  }
  const looksAbsolute = /^(?:[A-Za-z]:[\\/]|\\\\|\/|~[\\/])/.test(sourcePath);
  if (!state.directory && !looksAbsolute) {
    showImportError(app, t("import.relativeNeedsProject"));
    els.importSource.focus();
    state.importPreview = null;
    syncImportControls(app);
    return null;
  }
  state.importBusy = true;
  state.importBusyAction = "inspect";
  state.importPreview = null;
  syncImportControls(app);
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
      showImportError(app, importMoveReason(preview.moveReason) || t("import.moveUnavailable"));
    }
    return preview;
  } catch (error) {
    state.importPreview = null;
    els.importPreview.hidden = true;
    showImportError(app, errorText(error));
    return null;
  } finally {
    state.importBusy = false;
    state.importBusyAction = null;
    syncImportControls(app);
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

  const actionLabel = preview.targetExists
    ? t("import.actionReplace")
    : mode === "move"
      ? t("import.actionMove")
      : t("import.actionImport");
  const lines = [
    t("import.confirmOrigin", { value: preview.sourceDir || sourcePath }),
    t("import.confirmTarget", { value: preview.targetPath }),
    t("import.confirmMode", { value: mode === "move" ? t("import.modeMoveLong") : t("import.modeCopyLong") }),
    t("import.confirmContent", { count: preview.filesCount, size: formatBytes(preview.totalBytes) }),
    t("import.confirmLicense", {
      value: `${preview.license}${preview.licenseFiles.length ? ` (${preview.licenseFiles.join(", ")})` : ""}`,
    }),
  ];
  if (preview.targetExists) lines.push(t("import.existingBackup"));
  if (mode === "move" && preview.outsideProject) lines.push(t("import.outsideProject"));
  const okConfirm = await confirmAction(app, {
    title: preview.targetExists
      ? t("import.replaceTitle", { id: preview.id })
      : t("import.importTitle", { id: preview.id }),
    body: lines.join("\n"),
    confirmLabel: actionLabel,
    danger: mode === "move" || preview.targetExists,
  });
  if (!okConfirm) return;

  state.importBusy = true;
  state.importBusyAction = "import";
  syncImportControls(app);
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
        title: t("import.conflictTitle", { id: preview.id }),
        body: t("import.conflictBody", { id: preview.id }),
        confirmLabel: t("import.actionReplace"),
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
    if (!result.ok) throw new Error(result.error || t("import.failed"));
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
      throw new Error(t("import.catalogRollback", { error: errorText(catalogError) }));
    }
    let moveWarning = "";
    if (mode === "move") {
      try {
        const removed = await finalizeSkillMoveViaService(host, {
          directory: state.directory,
          sourcePath,
          bankPath: state.bankPath,
          id: result.id,
          expectedChecksum: result.checksum,
        });
        if (!removed.ok) throw new Error(removed.error || t("import.rollbackReason"));
        result.removedSource = true;
      } catch (removeError) {
        moveWarning = t("import.moveWarning", { error: errorText(removeError) });
      }
    }
    if (els.importDialog.open) els.importDialog.close();
    await loadAll();
    if (wasActive && state.directory && state.skills.some((skill) => skill.id === result.id) && !state.active.has(result.id)) {
      await persistActive(new Set(state.active).add(result.id), { silent: true });
    }
    state.selectedId = result.id;
    saveUiState();
    renderAll(app);
    const backupSuffix = result.backupPath ? t("import.backupSuffix") : "";
    showToast(
      app,
      moveWarning
        ? t("import.successWarning", { id: result.id, warning: moveWarning })
        : t(mode === "move" ? "import.successMoved" : "import.successCopied", {
            id: result.id,
            backup: backupSuffix,
          }),
      moveWarning ? "info" : "success",
      moveWarning ? { duration: 9000 } : undefined,
    );
  } catch (error) {
    showImportError(app, errorText(error));
  } finally {
    state.importBusy = false;
    state.importBusyAction = null;
    syncImportControls(app);
    renderAll(app);
  }
}

function refreshProjectLabel() {
  const directory = state.directory;
  els.project.title = directory || "";
  if (!directory) {
    els.project.textContent = t("project.none");
    return;
  }
  const parts = directory.replace(/[\\/]+$/, "").split(/[\\/]/);
  els.project.textContent = parts[parts.length - 1] || directory;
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
  removePackage,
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
els.langSelect.addEventListener("change", () => {
  state.language = ["auto", "es", "en"].includes(els.langSelect.value) ? els.langSelect.value : "auto";
  setLanguage(state.language);
  applyStaticTranslations();
  refreshProjectLabel();
  if (state.importPreview) renderImportPreview(app, state.importPreview);
  syncImportControls(app);
  saveUiState();
  renderAll(app);
});
els.importCancelBtn.addEventListener("click", () => {
  if (state.importBusy) return;
  els.importDialog.close();
});
els.importInspectBtn.addEventListener("click", () => void inspectImportPreview());
els.importConfirmBtn.addEventListener("click", () => void importSkillFromBank());
for (const el of [els.importSource, els.importId, els.importMode]) {
  const reset = () => {
    if (state.importBusy) return;
    state.importPreview = null;
    showImportError(app, "");
    syncImportControls(app);
  };
  el.addEventListener("input", reset);
  el.addEventListener("change", reset);
}
els.importDialog.addEventListener("cancel", (event) => {
  // Evita cerrar el diálogo con Escape mientras hay una inspección o importación en curso.
  if (state.importBusy) event.preventDefault();
});
els.importDialog.addEventListener("close", () => {
  state.importPreview = null;
  showImportError(app, "");
  syncImportControls(app);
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
        if (["auto", "es", "en"].includes(saved.language)) state.language = saved.language;
        els.search.value = state.query;
      }
    } catch {
      /* storage opcional */
    }
    setLanguage(state.language);
    els.langSelect.value = state.language;
    applyStaticTranslations();
    refreshProjectLabel();
  }
  await loadAll();
}

host.onReady((ctx) => {
  applyHostReady(ctx, document.documentElement);
  updateLayout(ctx.surface);
  const changed = state.directory !== ctx.directory;
  state.directory = ctx.directory;
  refreshProjectLabel();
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
setLanguage(state.language);
els.langSelect.value = state.language;
applyStaticTranslations();
renderAll(app);
