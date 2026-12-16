import { filteredSkills, selectedSkill, skillUsageAllTime } from "../domain/skills.js";
import { formatLastUsed, formatTokens } from "./format.js";
import { t } from "./i18n.js";
import { categoryLabel } from "./render-overview.js";

export function renderList(app) {
  const { state, els } = app;
  const filtered = filteredSkills(state);
  const total = state.skills.length;
  els.resultCount.textContent =
    filtered.length === total
      ? t("list.countSame", { total })
      : t("list.countFiltered", { filtered: filtered.length, total });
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
      strong.textContent = t("list.noResults");
      const q = state.query.trim() ? t("list.noResultsFor", { query: state.query.trim() }) : "";
      text.textContent = t("list.noMatches", { forQuery: q });
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "btn small";
      clear.textContent = t("list.clearFilters");
      clear.addEventListener("click", () => app.actions.clearFilters());
      empty.append(strong, text, clear);
    } else {
      strong.textContent = t("list.emptyTitle");
      text.textContent = t("list.emptyText");
      const review = document.createElement("button");
      review.type = "button";
      review.className = "btn small";
      review.textContent = t("list.reviewBank");
      review.addEventListener("click", () => app.actions.openPanel("bank"));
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
    main.addEventListener("click", () => app.actions.selectSkill(skill.id));

    const top = document.createElement("span");
    top.className = "skill-top";
    const idEl = document.createElement("span");
    idEl.className = "skill-id";
    idEl.textContent = skill.id;
    const catBadge = document.createElement("span");
    catBadge.className = "badge cat";
    catBadge.textContent = categoryLabel(skill.category);
    const tokenBadge = document.createElement("span");
    tokenBadge.className = "badge tok";
    tokenBadge.textContent = formatTokens(skill.descriptionTokens);
    tokenBadge.title = t("detail.costTitle");
    top.append(idEl, catBadge, tokenBadge);
    if (skill.broken) {
      const warn = document.createElement("span");
      warn.className = "badge warn";
      warn.textContent = skill.missingDescription ? t("badge.noDescription") : ">1024";
      warn.title = t("badge.checkFrontmatter");
      top.appendChild(warn);
    }
    const desc = document.createElement("span");
    desc.className = "skill-desc";
    desc.textContent = skill.description || t("list.noDescription");
    main.append(top, desc);

    const side = document.createElement("div");
    side.className = "skill-side";
    const switchBtn = document.createElement("button");
    switchBtn.type = "button";
    switchBtn.className = `switch${active ? " on" : ""}`;
    switchBtn.setAttribute("role", "switch");
    switchBtn.setAttribute("aria-checked", String(active));
    switchBtn.setAttribute("aria-label", t(active ? "switch.deactivateAria" : "switch.activateAria", { id: skill.id }));
    switchBtn.title = active ? t("switch.activeTitle") : t("switch.inactiveTitle");
    switchBtn.dataset.focusKey = `switch:${skill.id}`;
    switchBtn.disabled = state.saving || !state.directory;
    switchBtn.addEventListener("click", () => app.actions.toggleSkill(skill.id, !active));
    const tag = document.createElement("span");
    tag.className = `state-tag${active ? " on" : ""}`;
    tag.textContent = active ? t("common.active") : t("common.inactive");
    side.append(switchBtn, tag);

    row.append(main, side);
    frag.appendChild(row);
  }
  els.list.appendChild(frag);
}

export function renderDetail(app) {
  const { state, els } = app;
  els.detailBody.innerHTML = "";
  const skill = selectedSkill(state);
  if (!skill) {
    const empty = document.createElement("div");
    empty.className = "detail-empty";
    empty.textContent = t("detail.select");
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
  statePill.textContent = active ? t("common.active") : t("common.inactive");
  const cost = document.createElement("span");
  cost.className = "detail-cost";
  cost.textContent = t("detail.cost", {
    desc: formatTokens(skill.descriptionTokens),
    body: formatTokens(skill.bodyTokens),
  });
  cost.title = t("detail.costTitle");
  const sw = document.createElement("button");
  sw.type = "button";
  sw.id = "detailSwitch";
  sw.className = `switch${active ? " on" : ""}`;
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-checked", String(active));
  sw.setAttribute("aria-label", t(active ? "switch.deactivateAria" : "switch.activateAria", { id: skill.id }));
  sw.dataset.focusKey = "detail-switch";
  sw.disabled = state.saving || !state.directory;
  sw.addEventListener("click", () => app.actions.toggleSkill(skill.id, !active));
  stateRow.append(statePill, cost, sw);
  hero.append(title, stateRow);
  els.detailBody.appendChild(hero);

  const desc = document.createElement("p");
  desc.className = "detail-desc";
  desc.textContent = skill.description || t("list.noDescription");
  els.detailBody.appendChild(desc);

  if (skill.broken) {
    const warn = document.createElement("div");
    warn.className = "banner error";
    warn.textContent = skill.missingDescription ? t("detail.missingDescription") : t("detail.longDescription");
    els.detailBody.appendChild(warn);
  }

  const usage = skillUsageAllTime(state.usageEvents, skill.id);
  const dl = document.createElement("dl");
  dl.className = "meta-grid";
  const rows = [
    [
      t("tabs.usage"),
      usage.count
        ? t("detail.usage", { count: usage.count, last: formatLastUsed(usage.last) })
        : t("detail.noUsage"),
    ],
    [t("detail.category"), categoryLabel(skill.category)],
    [t("detail.license"), skill.license || "—"],
    [t("detail.origin"), skill.origin || "—"],
  ];
  if (skill.tip) rows.push([t("detail.tip"), skill.tip]);
  rows.push([t("detail.path"), `${state.bankPath}/skills/${skill.id}`]);
  for (const [label, value] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    if (label === t("detail.path")) dd.className = "mono";
    dd.textContent = value;
    dl.append(dt, dd);
  }
  els.detailBody.appendChild(dl);

  const actions = document.createElement("div");
  actions.className = "detail-actions";
  const invokeBtn = document.createElement("button");
  invokeBtn.type = "button";
  invokeBtn.className = "btn primary";
  invokeBtn.textContent = state.invoking ? t("detail.invoking") : t("detail.invoke");
  invokeBtn.disabled = !state.directory || state.invoking;
  invokeBtn.title = t("detail.invokeTitle");
  invokeBtn.addEventListener("click", () => app.actions.invokeSkill(skill));
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn";
  copyBtn.textContent = t("detail.copyId");
  copyBtn.addEventListener("click", () => app.actions.copyId(skill));
  actions.append(invokeBtn, copyBtn);
  els.detailBody.appendChild(actions);

  const hint = document.createElement("p");
  hint.className = "detail-hint";
  hint.textContent = active
    ? t("detail.hintActive", { tokens: Math.max(0, skill.descriptionTokens) })
    : t("detail.hintInactive");
  els.detailBody.appendChild(hint);

  const previewBlock = document.createElement("details");
  previewBlock.className = "preview-block";
  previewBlock.open = true;
  const summary = document.createElement("summary");
  summary.className = "section-label";
  summary.textContent = t("detail.preview");
  previewBlock.appendChild(summary);

  if (state.previewLoading && state.previewId === skill.id) {
    const loading = document.createElement("div");
    loading.className = "hint";
    loading.textContent = t("detail.loadingPreview");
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
