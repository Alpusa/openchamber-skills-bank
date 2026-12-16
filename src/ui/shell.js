export function renderVisibility(app) {
  const { state, els } = app;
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
