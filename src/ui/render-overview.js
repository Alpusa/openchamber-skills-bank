import {
  activeEntries,
  activeSkillList,
  activeTokensFor,
  allProjectSkills,
  budgetInfo,
  categories,
  filteredSkills,
  managedExternalSkills,
  packageCoverage,
} from "../domain/skills.js";
import { formatTokens } from "./format.js";

const BUDGET_WARN = 1000;
const BUDGET_BAD = 2000;

export function renderKpis(app) {
  const { state, els } = app;
  const loadingInitial = state.loading && !state.loadedOnce;
  const all = allProjectSkills(state);
  const total = all.length;
  const activeSkills = activeEntries(state);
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
  const externalActive = managedExternalSkills(state).filter((s) => state.active.has(s.id)).length;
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
  const inUse = packageNames.filter((name) => packageCoverage(state, name).active > 0).length;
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

export function renderStateFilters(app) {
  const { state, els } = app;
  const total = state.skills.length;
  const active = activeSkillList(state).length;
  const options = [
    { id: "all", label: `Todas ${total}` },
    { id: "active", label: `Activas ${active}` },
    { id: "inactive", label: `Inactivas ${Math.max(0, total - active)}` },
  ];
  els.stateFilters.innerHTML = "";
  for (const option of options) {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = state.stateFilter === option.id;
    btn.className = "chip-btn";
    btn.setAttribute("aria-pressed", String(isActive));
    btn.dataset.focusKey = `state:${option.id}`;
    btn.textContent = option.label;
    btn.addEventListener("click", () => {
      state.stateFilter = option.id;
      app.actions.saveUiState();
      app.actions.renderAll();
    });
    els.stateFilters.appendChild(btn);
  }
}

export function renderCategoryOptions(app) {
  const { state, els } = app;
  const list = categories(state.skills);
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

export function renderControls(app) {
  const { state, els } = app;
  const noProject = !state.directory;
  const busy = state.saving || state.loading;
  const visible = filteredSkills(state);
  const visibleAnyActive = visible.some((skill) => state.active.has(skill.id));
  const visibleAnyInactive = visible.some((skill) => !state.active.has(skill.id));
  const activeAll = activeEntries(state);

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
