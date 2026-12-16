import { aggregateUsage } from "../domain/usage.js";
import { activeEntries, activeTokensFor, allProjectSkills } from "../domain/skills.js";
import { formatLastUsed, formatTokens } from "./format.js";
import { confirmAction, showToast } from "./feedback.js";
import { t } from "./i18n.js";

function dayNames() {
  return [0, 1, 2, 3, 4, 5, 6].map((index) => t(`day.${index}`));
}

export function renderUsage(app) {
  const { state, els } = app;
  els.usageContent.innerHTML = "";
  const compact = state.layout === "compact";
  const effectiveScope = state.directory ? state.usageScope : "all";
  const skillsById = Object.fromEntries(allProjectSkills(state).map((skill) => [skill.id, skill]));
  const now = Date.now();
  const names = dayNames();
  const baseAgg = aggregateUsage(state.usageEvents, {
    skillsById,
    project: state.directory,
    scope: effectiveScope,
    rangeDays: state.usageRange,
    now,
  });
  const hasSliceFilter = Boolean(state.usageSlot || state.usageDay);
  const filterLabel = state.usageSlot
    ? `${names[state.usageSlot.day]} ${String(state.usageSlot.hour).padStart(2, "0")}:00`
    : state.usageDay
      ? t("usage.dayFilter", { day: state.usageDay })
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
  period.setAttribute("aria-label", t("usage.periodAria"));
  for (const days of [7, 30, 90, 180, 365]) {
    const opt = document.createElement("option");
    opt.value = String(days);
    opt.textContent = t("usage.lastDays", { days });
    opt.selected = state.usageRange === days;
    period.appendChild(opt);
  }
  period.addEventListener("change", () => {
    state.usageRange = Number(period.value);
    state.usageSlot = null;
    state.usageDay = null;
    app.actions.saveUiState();
    app.actions.renderAll();
  });
  const scope = document.createElement("select");
  scope.id = "usageScope";
  scope.className = "text-input";
  scope.dataset.focusKey = "usage-scope";
  scope.setAttribute("aria-label", t("usage.scopeAria"));
  const optProject = document.createElement("option");
  optProject.value = "project";
  optProject.textContent = t("scope.project");
  optProject.disabled = !state.directory;
  optProject.selected = effectiveScope === "project";
  const optAll = document.createElement("option");
  optAll.value = "all";
  optAll.textContent = t("scope.all");
  optAll.selected = effectiveScope === "all";
  scope.append(optProject, optAll);
  scope.addEventListener("change", () => {
    state.usageScope = scope.value;
    state.usageSlot = null;
    state.usageDay = null;
    app.actions.saveUiState();
    app.actions.renderAll();
  });
  controls.append(period, scope);

  const actions = document.createElement("div");
  actions.className = "usage-actions";
  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "btn small";
  importBtn.dataset.focusKey = "usage-import";
  importBtn.textContent = state.importing ? t("import.importing") : t("usage.import");
  importBtn.title = t("usage.importTitle");
  importBtn.disabled = state.importing || state.loading || state.usageLoading;
  importBtn.addEventListener("click", () => void app.actions.importHistory());
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn small danger-ghost";
  clearBtn.dataset.focusKey = "usage-clear";
  clearBtn.textContent = t("usage.clear");
  clearBtn.disabled = state.usageLoading || state.importing;
  clearBtn.title = t("usage.clearTitleAttr");
  clearBtn.addEventListener("click", () => app.actions.clearUsageHistory());
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn small";
  copyBtn.dataset.focusKey = "usage-copy";
  copyBtn.textContent = t("usage.copy");
  copyBtn.title = t("usage.copyTitle");
  copyBtn.disabled = state.usageLoading || state.importing;
  copyBtn.addEventListener("click", () =>
    void app.actions.copyUsageReport(
      agg,
      effectiveScope === "project" ? t("scope.project") : t("scope.all"),
      filterLabel,
    ),
  );
  actions.append(copyBtn, importBtn, clearBtn);
  toolbar.append(controls, actions);
  els.usageContent.appendChild(toolbar);

  if (hasSliceFilter) {
    const filterBar = document.createElement("div");
    filterBar.className = "usage-filter-bar";
    const pill = document.createElement("span");
    pill.className = "usage-filter-pill";
    pill.textContent = t("usage.filterActive", { label: filterLabel });
    const clearFilter = document.createElement("button");
    clearFilter.type = "button";
    clearFilter.className = "btn small";
    clearFilter.dataset.focusKey = "usage-clear-filter";
    clearFilter.textContent = t("usage.removeFilter");
    clearFilter.addEventListener("click", () => {
      state.usageSlot = null;
      state.usageDay = null;
      app.pendingFocusKey = "usage-period";
      app.actions.renderAll();
    });
    filterBar.append(pill, clearFilter);
    els.usageContent.appendChild(filterBar);
  }

  if (state.usageErrors.length) {
    const warn = document.createElement("div");
    warn.className = "banner error";
    warn.textContent = t("usage.errors", { errors: state.usageErrors.join(" · ") });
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

  const activeSkills = activeEntries(state);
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
    makeCard(t("usage.cardInvocations"), String(agg.totalLoads), `${agg.autoCount} auto · ${agg.manualCount} manual`),
    makeCard(
      t("usage.cardTopSkill"),
      top ? top.id : "—",
      top
        ? t("usage.cardTopSub", { count: top.total, tokens: formatTokens(top.estTokens) })
        : t("usage.cardNoRecords"),
    ),
    makeCard(
      t("usage.cardUnused"),
      String(unusedActive.length),
      unusedActive.length
        ? t("usage.cardUnusedSave", { tokens: formatTokens(unusedTokens) })
        : t("usage.cardUnusedNone"),
    ),
  );
  els.usageContent.appendChild(cards);

  if (!agg.totalLoads) {
    const box = document.createElement("div");
    box.className = "usage-box";
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const strong = document.createElement("strong");
    if (hasSliceFilter) {
      strong.textContent = t("usage.noLoadsFiltered", { label: filterLabel });
      empty.appendChild(strong);
      const text = document.createElement("span");
      text.textContent = t("usage.noLoadsFilteredHint");
      empty.appendChild(text);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small";
      btn.textContent = t("usage.removeFilter");
      btn.addEventListener("click", () => {
        state.usageSlot = null;
        state.usageDay = null;
        app.pendingFocusKey = "usage-period";
        app.actions.renderAll();
      });
      empty.appendChild(btn);
    } else {
      strong.textContent = t("usage.noLoadsTitle");
      empty.appendChild(strong);
      const steps = [t("usage.step1"), t("usage.step2"), t("usage.step3")];
      for (const text of steps) {
        const p = document.createElement("span");
        p.textContent = text;
        empty.appendChild(p);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small primary";
      btn.textContent = state.importing ? t("import.importing") : t("usage.import");
      btn.disabled = state.importing;
      btn.addEventListener("click", () => void app.actions.importHistory());
      empty.appendChild(btn);
    }
    box.appendChild(empty);
    els.usageContent.appendChild(box);
  } else {
    const manualInactive = agg.ranking.filter((r) => r.manual > 0 && !state.active.has(r.id));

    if (unusedActive.length || manualInactive.length) {
      const box = document.createElement("div");
      box.className = "usage-box";
      const title = document.createElement("h3");
      title.textContent = t("usage.suggestions");
      box.appendChild(title);
      const list = document.createElement("div");
      list.className = "insight-list";
      if (unusedActive.length) {
        const item = document.createElement("div");
        item.className = "insight-item";
        const text = document.createElement("p");
        text.className = "insight";
        const b = document.createElement("b");
        b.textContent = t("usage.unusedInsightTitle", { count: unusedActive.length, days: agg.rangeDays });
        text.append(
          b,
          document.createTextNode(
            `${unusedActive.slice(0, 5).map((s) => s.id).join(", ")}${unusedActive.length > 5 ? "…" : ""}. ${t(
              "usage.unusedInsightBody",
              { count: unusedActive.length, tokens: unusedTokens },
            )}`,
          ),
        );
        item.appendChild(text);
        if (state.directory) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn small";
          btn.textContent = t("usage.deactivateUnused");
          btn.dataset.focusKey = "insight-deactivate-unused";
          btn.disabled = state.saving;
          btn.addEventListener("click", async () => {
            const active = activeEntries(state);
            const target = new Set(unusedActive.map((s) => s.id));
            const next = new Set([...state.active].filter((id) => !target.has(id)));
            const removed = active.filter((s) => target.has(s.id));
            if (!removed.length) return;
            const ok = await confirmAction(app, {
              title: t("usage.deactivateUnusedTitle"),
              body: t("usage.deactivateUnusedBody", {
                count: removed.length,
                ids: removed.map((s) => s.id).join(", "),
                tokens: formatTokens(activeTokensFor(removed)),
              }),
              confirmLabel: t("usage.deactivateUnusedConfirm"),
              danger: true,
            });
            if (!ok) return;
            const saved = await app.actions.persistActive(next, { silent: true });
            if (saved) {
              showToast(app, t("usage.deactivatedUnused", { count: removed.length }), "success", {
                actionLabel: t("common.undo"),
                onAction: () => app.actions.undoActive(),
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
        b.textContent = t("usage.manualInsightTitle");
        text.append(
          b,
          document.createTextNode(
            `${manualInactive.slice(0, 5).map((r) => r.id).join(", ")}. ${t("usage.manualInsightBody")}`,
          ),
        );
        item.appendChild(text);
        if (state.directory) {
          const ids = manualInactive.map((r) => r.id).filter((id) => state.skills.some((s) => s.id === id));
          if (ids.length) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn small";
            btn.textContent = t("usage.activateThese");
            btn.dataset.focusKey = "insight-activate-manual";
            btn.disabled = state.saving;
            btn.addEventListener("click", async () => {
              const next = new Set([...state.active, ...ids]);
              const saved = await app.actions.persistActive(next, { silent: true });
              if (saved) {
                showToast(app, t("usage.activatedManual", { count: ids.length }), "success", {
                  actionLabel: t("common.undo"),
                  onAction: () => app.actions.undoActive(),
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
    rankTitle.textContent = t("usage.rankingTitle");
    rankBox.appendChild(rankTitle);
    const rankHint = document.createElement("div");
    rankHint.className = "hint";
    rankHint.style.marginBottom = "4px";
    rankHint.textContent = t("usage.rankingHint");
    rankBox.appendChild(rankHint);
    const maxCount = Math.max(1, ...agg.ranking.map((r) => r.total));
    const rankLimit = compact ? 8 : 15;
    for (const [index, item] of agg.ranking.slice(0, rankLimit).entries()) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "rank-row";
      row.dataset.focusKey = `rank:${item.id}`;
      row.title = t("usage.openDetailTitle", { id: item.id });
      row.addEventListener("click", () => app.actions.openSkillFromUsage(item.id));
      const pos = document.createElement("span");
      pos.className = "rank-pos";
      pos.textContent = `#${index + 1}`;
      const name = document.createElement("span");
      name.className = "rank-name";
      name.textContent = item.id;
      const meta = document.createElement("span");
      meta.className = "rank-meta";
      meta.textContent = t("usage.rankMeta", {
        count: item.total,
        tokens: formatTokens(item.estTokens),
        last: formatLastUsed(item.lastUsed),
      });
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
      more.textContent = t("usage.moreRanking", { shown: rankLimit, total: agg.ranking.length });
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
    heatTitle.textContent = t("usage.heatTitle");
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
      ? t("usage.heatSummary", {
          day: names[peakHeat.day],
          hour: String(peakHeat.hour).padStart(2, "0"),
          count: peakHeat.value,
        })
      : t("usage.noActivity");
    const heatHint = document.createElement("div");
    heatHint.className = "hint";
    heatHint.style.marginBottom = "4px";
    heatHint.textContent = t("usage.heatHint");
    heatBox.appendChild(heatHint);
    const heatWrap = document.createElement("div");
    heatWrap.className = "heatmap-wrap";
    const heat = document.createElement("div");
    heat.className = "heatmap";
    heat.setAttribute("role", "group");
    heat.setAttribute("aria-label", t("usage.heatAria", { summary: heatSummary }));
    for (let d = 0; d < 7; d++) {
      const label = document.createElement("span");
      label.className = "heat-label";
      label.textContent = names[d];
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
        const slotLabel = `${names[d]} ${String(h).padStart(2, "0")}:00`;
        cell.dataset.focusKey = `heat:${d}:${h}`;
        cell.title = t("usage.cellTitle", { slot: slotLabel, count: value });
        cell.setAttribute("aria-label", t("usage.cellAria", { slot: slotLabel, count: value }));
        cell.setAttribute("aria-pressed", String(Boolean(selected)));
        if (value) {
          cell.addEventListener("click", () => {
            const same = state.usageSlot && state.usageSlot.day === d && state.usageSlot.hour === h;
            state.usageSlot = same ? null : { day: d, hour: h };
            state.usageDay = null;
            app.actions.renderAll();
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
    legend.textContent = t("usage.less");
    for (const pct of [14, 40, 70, 100]) {
      const sw = document.createElement("i");
      sw.style.background = `color-mix(in srgb, var(--accent) ${pct}%, transparent)`;
      legend.appendChild(sw);
    }
    legend.append(document.createTextNode(t("usage.more")));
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
        ? t("usage.trendTitleLong", { shown: baseAgg.trend.length, days: baseAgg.rangeDays })
        : t("usage.trendTitle", { days: baseAgg.trend.length });
    trendBox.appendChild(trendTitle);
    const trendHint = document.createElement("div");
    trendHint.className = "hint";
    trendHint.style.marginBottom = "4px";
    trendHint.textContent = t("usage.trendHint");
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
      col.title = t("usage.trendColTitle", { day: point.day, count: point.count });
      col.setAttribute("aria-label", t("usage.trendColAria", { day: point.day, count: point.count }));
      col.setAttribute("aria-pressed", String(selected));
      if (point.count > 0) {
        col.addEventListener("click", () => {
          const same = state.usageDay === point.day;
          state.usageDay = same ? null : point.day;
          state.usageSlot = null;
          app.actions.renderAll();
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
      ? t("usage.trendPeak", { day: peakTrend.day, count: peakTrend.count, total: trendTotal })
      : t("usage.trendNone");
    trendBox.appendChild(trendFoot);
    rightCol.appendChild(trendBox);

    grid.appendChild(rightCol);
    els.usageContent.appendChild(grid);
  }

  const privacy = document.createElement("details");
  privacy.className = "privacy-note";
  const summary = document.createElement("summary");
  summary.textContent = t("usage.privacyTitle");
  const p = document.createElement("p");
  p.textContent = t("usage.privacyBody");
  privacy.append(summary, p);
  els.usageContent.appendChild(privacy);
}
