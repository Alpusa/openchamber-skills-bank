import { renderVisibility } from "./shell.js";
import { renderError } from "./feedback.js";
import { renderCategoryOptions, renderControls, renderKpis, renderStateFilters } from "./render-overview.js";
import { renderPackages } from "./render-packages.js";
import { renderDetail, renderList } from "./render-skills.js";
import { renderProject } from "./render-project.js";
import { renderUsage } from "./render-usage.js";

function captureUiState(app) {
  const { els } = app;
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

function restoreUiState(app, snap) {
  const { els } = app;
  els.list.scrollTop = snap.list;
  els.sidebar.scrollTop = snap.sidebar;
  els.detailBody.scrollTop = snap.detail;
  els.usageContent.scrollTop = snap.usage;
  els.projectContent.scrollTop = snap.project;
  const key = app.pendingFocusKey || snap.focusKey;
  app.pendingFocusKey = null;
  if (!key) return;
  if (key === "detail-close") {
    els.closeDetail.focus({ preventScroll: true });
    return;
  }
  const selector = `[data-focus-key="${String(key).replace(/"/g, '\\"')}"]`;
  const target = document.querySelector(selector);
  if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
}

export function renderAll(app) {
  const snap = captureUiState(app);
  renderVisibility(app);
  renderError(app);
  renderKpis(app);
  renderStateFilters(app);
  renderCategoryOptions(app);
  renderPackages(app);
  renderList(app);
  renderDetail(app);
  renderProject(app);
  if (!app.els.usagePane.hidden) renderUsage(app);
  renderControls(app);
  restoreUiState(app, snap);
}
