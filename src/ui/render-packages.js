import { packageCoverage } from "../domain/skills.js";
import { t } from "./i18n.js";

function buildPackageCard(app, name) {
  const { state } = app;
  const pkg = state.packages[name];
  const coverage = packageCoverage(state, name);
  const isComplete = coverage.total > 0 && coverage.active === coverage.total;
  const isApplied = Boolean(state.appliedPackages && state.appliedPackages[name]);
  const isEmpty = coverage.total === 0;
  const canApply = Boolean(state.directory) && !isEmpty && !isComplete;
  const canRemove = Boolean(state.directory) && !isEmpty && (isApplied || isComplete);
  const card = document.createElement("article");
  card.className = `pkg-card${isComplete || isApplied ? " is-complete" : coverage.active > 0 ? " is-partial" : ""}${isEmpty ? " is-empty" : ""}`;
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
  if (isApplied || isComplete) {
    const done = document.createElement("span");
    done.className = "status-pill ok";
    done.textContent = t("pkg.appliedStatus");
    right.appendChild(done);
  } else if (isEmpty) {
    const empty = document.createElement("span");
    empty.className = "status-pill warn";
    empty.textContent = t("pkg.noValidStatus");
    right.appendChild(empty);
  }
  const pkgCount = document.createElement("span");
  pkgCount.className = "pkg-count";
  pkgCount.textContent = `${coverage.active}/${coverage.total}`;
  right.appendChild(pkgCount);
  top.append(pkgName, right);

  const desc = document.createElement("p");
  desc.className = "pkg-desc";
  desc.textContent = isEmpty ? t("pkg.noValidDesc") : pkg?.description || t("pkg.noDescription");
  card.append(top, desc);

  const bar = document.createElement("div");
  bar.className = "pkg-bar";
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", t("pkg.coverageAria", { name }));
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(coverage.total));
  bar.setAttribute("aria-valuenow", String(coverage.active));
  const fill = document.createElement("i");
  fill.style.width = `${coverage.total ? Math.round((coverage.active / coverage.total) * 100) : 0}%`;
  bar.appendChild(fill);
  card.appendChild(bar);

  if (coverage.total > 0) {
    const details = document.createElement("details");
    details.className = "pkg-skills";
    const summary = document.createElement("summary");
    summary.textContent = t("pkg.viewSkills", { count: coverage.total });
    const list = document.createElement("ul");
    list.className = "pkg-skill-list";
    for (const id of coverage.ids) {
      const active = state.active.has(id);
      const item = document.createElement("li");
      item.className = `pkg-skill-item${active ? " on" : " off"}`;
      const dot = document.createElement("i");
      dot.className = `pkg-skill-dot${active ? " on" : ""}`;
      dot.setAttribute("aria-hidden", "true");
      const code = document.createElement("span");
      code.className = "pkg-skill-id";
      code.textContent = id;
      code.title = `${id} · ${active ? t("common.active") : t("common.inactive")}`;
      item.append(dot, code);
      list.appendChild(item);
    }
    details.append(summary, list);
    card.appendChild(details);
  }

  if (canApply || canRemove) {
    const actions = document.createElement("div");
    actions.className = "pkg-actions";
    if (canApply) {
      const replaceBtn = document.createElement("button");
      replaceBtn.type = "button";
      replaceBtn.className = "btn primary";
      replaceBtn.textContent = t("pkg.replace");
      replaceBtn.title = t("pkg.replaceHint");
      replaceBtn.dataset.focusKey = `pkg-replace:${name}`;
      replaceBtn.disabled = state.saving;
      replaceBtn.addEventListener("click", () => app.actions.applyPackage(name, "replace"));
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn";
      addBtn.textContent = t("pkg.add");
      addBtn.title = t("pkg.addHint");
      addBtn.dataset.focusKey = `pkg-add:${name}`;
      addBtn.disabled = state.saving;
      addBtn.addEventListener("click", () => app.actions.applyPackage(name, "add"));
      actions.append(replaceBtn, addBtn);
    }
    if (canRemove) {
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn danger-ghost";
      removeBtn.textContent = t("pkg.remove");
      removeBtn.title = t("pkg.removeHint");
      removeBtn.dataset.focusKey = `pkg-remove:${name}`;
      removeBtn.disabled = state.saving;
      removeBtn.addEventListener("click", () => app.actions.removePackage(name));
      actions.appendChild(removeBtn);
    }
    card.appendChild(actions);
  }
  return card;
}

function packageIsActive(state, name) {
  if (state.appliedPackages && state.appliedPackages[name]) return true;
  const pkg = state.packages[name];
  if (!pkg || !Array.isArray(pkg.skills)) return false;
  const valid = new Set(state.skills.map((skill) => skill.id));
  const ids = pkg.skills.filter((id) => typeof id === "string" && valid.has(id));
  return ids.length > 0 && ids.every((id) => state.active.has(id));
}

export function renderPackages(app) {
  const { state, els } = app;
  const names = Object.keys(state.packages).sort((a, b) => {
    const activeDiff = Number(packageIsActive(state, b)) - Number(packageIsActive(state, a));
    return activeDiff || a.localeCompare(b);
  });
  els.packages.innerHTML = "";
  els.packagesCompact.innerHTML = "";
  els.packageCount.textContent = names.length ? `(${names.length})` : "";
  if (!names.length) {
    const span = document.createElement("span");
    span.className = "hint";
    span.textContent = t("pkg.none");
    els.packages.appendChild(span);
    els.packagesCompact.appendChild(span.cloneNode(true));
    return;
  }
  for (const name of names) {
    els.packages.appendChild(buildPackageCard(app, name));
    els.packagesCompact.appendChild(buildPackageCard(app, name));
  }
}
