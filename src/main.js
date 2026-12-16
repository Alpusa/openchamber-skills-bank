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
import { loadBank, loadSkillContent, splitFrontmatter, tokens } from "./bank.js";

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
  kpiActive: document.querySelector("#kpiActive"),
  kpiActiveSub: document.querySelector("#kpiActiveSub"),
  kpiTokensCard: document.querySelector("#kpiTokensCard"),
  kpiTokens: document.querySelector("#kpiTokens"),
  kpiTokensSub: document.querySelector("#kpiTokensSub"),
  kpiSavings: document.querySelector("#kpiSavings"),
  kpiSavingsSub: document.querySelector("#kpiSavingsSub"),
  kpiPackages: document.querySelector("#kpiPackages"),
  kpiPackagesSub: document.querySelector("#kpiPackagesSub"),
  mobileFiltersBtn: document.querySelector("#mobileFiltersBtn"),
  mobileDetailBtn: document.querySelector("#mobileDetailBtn"),
  sidebar: document.querySelector("#sidebar"),
  closeSidebar: document.querySelector("#closeSidebar"),
  search: document.querySelector("#search"),
  stateFilters: document.querySelector("#stateFilters"),
  categoryFilters: document.querySelector("#categoryFilters"),
  sortSelect: document.querySelector("#sortSelect"),
  packages: document.querySelector("#packages"),
  packageCount: document.querySelector("#packageCount"),
  resultCount: document.querySelector("#resultCount"),
  activateVisible: document.querySelector("#activateVisible"),
  deactivateVisible: document.querySelector("#deactivateVisible"),
  deactivateAll: document.querySelector("#deactivateAll"),
  undoBtn: document.querySelector("#undoBtn"),
  list: document.querySelector("#list"),
  detail: document.querySelector("#detail"),
  closeDetail: document.querySelector("#closeDetail"),
  detailBody: document.querySelector("#detailBody"),
  toast: document.querySelector("#toast"),
};

const state = {
  directory: null,
  bankPath: DEFAULT_BANK,
  initialized: false,
  uiLoaded: false,
  loading: false,
  saving: false,
  error: "",
  query: "",
  stateFilter: "all",
  categoryFilter: "all",
  sort: "name",
  selectedId: null,
  skills: [],
  packages: {},
  active: new Set(),
  configPath: ".opencode/opencode.json",
  configText: "",
  config: {},
  previewCache: new Map(),
  previewId: null,
  previewContent: "",
  previewLoading: false,
  previewError: "",
  undo: null,
  toastTimer: null,
};

let uiSaveTimer = null;

function formatTokens(n) {
  const value = Math.max(0, Number(n) || 0);
  if (value >= 1000) return `~${(value / 1000).toFixed(1)}k`;
  return `~${value}`;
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
  }, 3600);
}

function saveUiState() {
  if (uiSaveTimer) clearTimeout(uiSaveTimer);
  uiSaveTimer = setTimeout(() => {
    host.storage
      .set("uiState", {
        query: state.query,
        stateFilter: state.stateFilter,
        categoryFilter: state.categoryFilter,
        sort: state.sort,
        selectedId: state.selectedId,
      })
      .catch(() => {});
  }, 250);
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
  if (!pkg || !Array.isArray(pkg.skills)) return { active: 0, total: 0 };
  const valid = new Set(state.skills.map((s) => s.id));
  const ids = pkg.skills.filter((id) => typeof id === "string" && valid.has(id));
  return { active: ids.filter((id) => state.active.has(id)).length, total: ids.length };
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
    } else {
      state.active = new Set();
      state.configPath = ".opencode/opencode.json";
      state.configText = "";
      state.config = {};
    }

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
    return;
  }
  if (state.saving) return;
  state.saving = true;
  state.error = "";
  const previous = new Set(state.active);
  try {
    const projectConfig = await readProjectConfig();
    const nextConfig = buildNextConfig(projectConfig.config, state.bankPath, [...nextActive]);
    const nextText = applyConfigEdits(projectConfig.text, nextConfig);
    await host.writeFile(projectConfig.path, nextText);
    state.configPath = projectConfig.path;
    state.configText = nextText;
    state.config = parseConfigText(nextText);
    state.active = activeFromConfig(state.config);
    if (options.clearUndo) state.undo = null;
    else state.undo = previous;
    const count = activeSkillList().length;
    showToast(`Configuración aplicada: ${count} skill${count === 1 ? "" : "s"} activa${count === 1 ? "" : "s"} en ${state.configPath}.`, "success");
  } catch (error) {
    state.error = errorText(error);
    showToast(`No se pudo guardar la configuración: ${errorText(error)}`, "error");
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
  const next = mode === "replace" ? new Set(ids) : new Set([...state.active, ...ids]);
  await persistActive(next);
  showToast(`Paquete "${name}" ${mode === "replace" ? "aplicado" : "sumado"}.`, "success");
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

function selectSkill(id, openMobile = false) {
  state.selectedId = id;
  saveUiState();
  renderList();
  state.previewId = null;
  state.previewContent = "";
  state.previewError = "";
  renderDetail();
  void loadPreview(id);
  if (openMobile) els.detail.classList.add("open");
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
    showToast(`Invocación de "${skill.id}" colocada en el chat. Pulsa enviar para aplicarla.`, "success");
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
  if (activeTokens > BUDGET_BAD) els.kpiTokensCard.classList.add("budget-bad");
  else if (activeTokens > BUDGET_WARN) els.kpiTokensCard.classList.add("budget-warn");
  else els.kpiTokensCard.classList.add("budget-ok");

  els.kpiSavings.textContent = formatTokens(savings);
  els.kpiSavingsSub.textContent = `${hiddenCount} skill${hiddenCount === 1 ? "" : "s"} oculta${hiddenCount === 1 ? "" : "s"} (0 tokens)`;

  const packageNames = Object.keys(state.packages);
  const inUse = packageNames.filter((name) => packageCoverage(name).active > 0).length;
  els.kpiPackages.textContent = String(packageNames.length);
  els.kpiPackagesSub.textContent = `${inUse} con skills activas`;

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

function renderCategoryFilters() {
  const list = categories();
  els.categoryFilters.innerHTML = "";
  const all = document.createElement("button");
  all.type = "button";
  all.className = `chip-btn${state.categoryFilter === "all" ? " active" : ""}`;
  all.textContent = `Todas ${state.skills.length}`;
  all.addEventListener("click", () => {
    state.categoryFilter = "all";
    saveUiState();
    renderAll();
  });
  els.categoryFilters.appendChild(all);
  for (const [cat, count] of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip-btn${state.categoryFilter === cat ? " active" : ""}`;
    btn.textContent = `${cat} ${count}`;
    btn.title = cat;
    btn.addEventListener("click", () => {
      state.categoryFilter = cat;
      saveUiState();
      renderAll();
    });
    els.categoryFilters.appendChild(btn);
  }
}

function renderPackages() {
  const names = Object.keys(state.packages).sort((a, b) => a.localeCompare(b));
  els.packages.innerHTML = "";
  els.packageCount.textContent = names.length ? `(${names.length})` : "";
  if (!names.length) {
    const span = document.createElement("span");
    span.className = "hint";
    span.textContent = "Sin packages.json en el banco.";
    els.packages.appendChild(span);
    return;
  }
  for (const name of names) {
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
    pkgCount.textContent = `${coverage.active}/${coverage.total}`;
    top.append(pkgName, pkgCount);

    const actions = document.createElement("div");
    actions.className = "pkg-actions";
    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "btn";
    applyBtn.textContent = "Aplicar";
    applyBtn.title = "Reemplaza las skills activas por las de este paquete";
    applyBtn.disabled = state.saving || !state.directory || coverage.total === 0;
    applyBtn.addEventListener("click", () => applyPackage(name, "replace"));
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn";
    addBtn.textContent = "+";
    addBtn.title = "Suma las skills de este paquete a las activas";
    addBtn.disabled = state.saving || !state.directory || coverage.total === 0;
    addBtn.addEventListener("click", () => applyPackage(name, "add"));
    actions.append(applyBtn, addBtn);

    card.append(top, actions);
    els.packages.appendChild(card);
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
      const mobile = window.matchMedia("(max-width: 920px)").matches;
      selectSkill(skill.id, mobile);
    });
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        if (event.target.closest(".switch-wrap")) return;
        event.preventDefault();
        const mobile = window.matchMedia("(max-width: 920px)").matches;
        selectSkill(skill.id, mobile);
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
    catBadge.title = "Categoría";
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
    tag.textContent = active ? "Activa" : "Oculta";

    row.append(switchWrap, main, tag);
    frag.appendChild(row);
  }
  els.list.appendChild(frag);
  els.list.scrollTop = prevScroll;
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

  const dl = document.createElement("dl");
  dl.className = "meta-grid";
  const rows = [
    ["Estado", active ? "Activa (visible al modelo)" : "Inactiva (oculta, 0 tokens)"],
    ["Tokens", `${formatTokens(skill.descriptionTokens)} por sesión · cuerpo ${formatTokens(skill.bodyTokens)}`],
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
  previewLabel.style.margin = "2px 0 0";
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
  els.bankBtn.disabled = false;
  els.sortSelect.value = state.sort;
  if (document.activeElement !== els.search) els.search.value = state.query;
}

function renderAll() {
  renderError();
  renderKpis();
  renderStateFilters();
  renderCategoryFilters();
  renderPackages();
  renderList();
  renderDetail();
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
els.mobileFiltersBtn.addEventListener("click", () => els.sidebar.classList.add("open"));
els.mobileDetailBtn.addEventListener("click", () => els.detail.classList.add("open"));
els.closeSidebar.addEventListener("click", () => els.sidebar.classList.remove("open"));
els.closeDetail.addEventListener("click", () => {
  els.detail.classList.remove("open");
  state.selectedId = null;
  saveUiState();
  renderList();
  renderDetail();
});

async function init() {
  if (!state.uiLoaded) {
    state.uiLoaded = true;
    try {
      const saved = await host.storage.get("uiState");
      if (saved && typeof saved === "object") {
        if (typeof saved.query === "string") state.query = saved.query;
        if (["all", "active", "inactive"].includes(saved.stateFilter)) state.stateFilter = saved.stateFilter;
        if (typeof saved.categoryFilter === "string") state.categoryFilter = saved.categoryFilter;
        if (["name", "tokens", "active"].includes(saved.sort)) state.sort = saved.sort;
        if (typeof saved.selectedId === "string" || saved.selectedId === null) state.selectedId = saved.selectedId;
        els.search.value = state.query;
      }
    } catch {
      /* storage is optional */
    }
  }
  await loadAll();
}

host.onReady((ctx) => {
  applyHostReady(ctx, document.documentElement);
  els.project.textContent = ctx.directory || "Sin proyecto abierto";
  const changed = state.directory !== ctx.directory;
  state.directory = ctx.directory;
  if (changed || !state.initialized) {
    state.initialized = true;
    void init();
  } else {
    renderAll();
  }
});

renderAll();
