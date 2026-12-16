import { packageCoverage } from "../domain/skills.js";
import { formatTokens } from "./format.js";

function buildPackageCard(app, name) {
  const { state } = app;
  const pkg = state.packages[name];
  const coverage = packageCoverage(state, name);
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
  replaceBtn.addEventListener("click", () => app.actions.applyPackage(name, "replace"));
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn";
  addBtn.textContent = "Añadir";
  addBtn.title = isComplete ? "Este paquete ya está activo completo" : "Suma las skills de este paquete a las activas";
  addBtn.dataset.focusKey = `pkg-add:${name}`;
  addBtn.disabled = state.saving || !state.directory || coverage.total === 0 || isComplete;
  addBtn.addEventListener("click", () => app.actions.applyPackage(name, "add"));
  actions.append(replaceBtn, addBtn);
  card.appendChild(actions);
  return card;
}

export function renderPackages(app) {
  const { state, els } = app;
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
    els.packages.appendChild(buildPackageCard(app, name));
    els.packagesCompact.appendChild(buildPackageCard(app, name));
  }
}
