import { aggregateUsage } from "../domain/usage.js";
import { activeEntries, activeTokensFor, allProjectSkills } from "../domain/skills.js";
import { formatLastUsed, formatTokens } from "./format.js";
import { confirmAction, showToast } from "./feedback.js";

const DAY_NAMES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export function renderUsage(app) {
  const { state, els } = app;
  els.usageContent.innerHTML = "";
  const compact = state.layout === "compact";
  const effectiveScope = state.directory ? state.usageScope : "all";
  const skillsById = Object.fromEntries(allProjectSkills(state).map((skill) => [skill.id, skill]));
  const now = Date.now();
  const baseAgg = aggregateUsage(state.usageEvents, {
    skillsById,
    project: state.directory,
    scope: effectiveScope,
    rangeDays: state.usageRange,
    now,
  });
  const hasSliceFilter = Boolean(state.usageSlot || state.usageDay);
  const filterLabel = state.usageSlot
    ? `${DAY_NAMES[state.usageSlot.day]} ${String(state.usageSlot.hour).padStart(2, "0")}:00`
    : state.usageDay
      ? `Día ${state.usageDay}`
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
  period.setAttribute("aria-label", "Periodo de uso");
  for (const days of [7, 30, 90, 180, 365]) {
    const opt = document.createElement("option");
    opt.value = String(days);
    opt.textContent = `Últimos ${days} días`;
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
  scope.setAttribute("aria-label", "Alcance de uso");
  const optProject = document.createElement("option");
  optProject.value = "project";
  optProject.textContent = "Proyecto actual";
  optProject.disabled = !state.directory;
  optProject.selected = effectiveScope === "project";
  const optAll = document.createElement("option");
  optAll.value = "all";
  optAll.textContent = "Todos los proyectos";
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
  importBtn.textContent = state.importing ? "Importando…" : "Importar historial";
  importBtn.title = "Lee la base local de OpenCode e importa las llamadas históricas a skills del banco";
  importBtn.disabled = state.importing || state.loading || state.usageLoading;
  importBtn.addEventListener("click", () => void app.actions.importHistory());
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn small danger-ghost";
  clearBtn.dataset.focusKey = "usage-clear";
  clearBtn.textContent = "Borrar historial";
  clearBtn.disabled = state.usageLoading || state.importing;
  clearBtn.title = "Elimina el historial local de uso (no afecta a las skills)";
  clearBtn.addEventListener("click", () => app.actions.clearUsageHistory());
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn small";
  copyBtn.dataset.focusKey = "usage-copy";
  copyBtn.textContent = "Copiar informe";
  copyBtn.title = "Copia un resumen en texto del uso del periodo y filtro actuales";
  copyBtn.disabled = state.usageLoading || state.importing;
  copyBtn.addEventListener("click", () =>
    void app.actions.copyUsageReport(agg, effectiveScope === "project" ? "Proyecto actual" : "Todos los proyectos", filterLabel),
  );
  actions.append(copyBtn, importBtn, clearBtn);
  toolbar.append(controls, actions);
  els.usageContent.appendChild(toolbar);

  if (hasSliceFilter) {
    const filterBar = document.createElement("div");
    filterBar.className = "usage-filter-bar";
    const pill = document.createElement("span");
    pill.className = "usage-filter-pill";
    pill.textContent = `Filtro activo: ${filterLabel}`;
    const clearFilter = document.createElement("button");
    clearFilter.type = "button";
    clearFilter.className = "btn small";
    clearFilter.dataset.focusKey = "usage-clear-filter";
    clearFilter.textContent = "Quitar filtro";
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
    warn.textContent = `No se pudo leer parte del historial local: ${state.usageErrors.join(" · ")}`;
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
    makeCard("Invocaciones", String(agg.totalLoads), `${agg.autoCount} auto · ${agg.manualCount} manual`),
    makeCard("Skill más usada", top ? top.id : "—", top ? `${top.total} usos · ${formatTokens(top.estTokens)} tok est.` : "sin registros en el periodo"),
    makeCard("Activas sin uso", String(unusedActive.length), unusedActive.length ? `ahorrarías ${formatTokens(unusedTokens)}/sesión` : "sin skills activas sin uso"),
  );
  els.usageContent.appendChild(cards);

  if (!agg.totalLoads) {
    const box = document.createElement("div");
    box.className = "usage-box";
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const strong = document.createElement("strong");
    if (hasSliceFilter) {
      strong.textContent = `Sin invocaciones en ${filterLabel}`;
      empty.appendChild(strong);
      const text = document.createElement("span");
      text.textContent = "Prueba con otra celda o día, o quita el filtro para ver todo el periodo.";
      empty.appendChild(text);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small";
      btn.textContent = "Quitar filtro";
      btn.addEventListener("click", () => {
        state.usageSlot = null;
        state.usageDay = null;
        app.pendingFocusKey = "usage-period";
        app.actions.renderAll();
      });
      empty.appendChild(btn);
    } else {
      strong.textContent = "Aún no hay invocaciones en este periodo";
      empty.appendChild(strong);
      const steps = [
        "Invoca una skill desde su detalle para registrarla siempre.",
        "Instala el plugin (permiso «Añadir un plugin a OpenCode») para registrar cargas automáticas.",
        "Importa el historial anterior si ya usabas skills.",
      ];
      for (const text of steps) {
        const p = document.createElement("span");
        p.textContent = text;
        empty.appendChild(p);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small primary";
      btn.textContent = state.importing ? "Importando…" : "Importar historial";
      btn.disabled = state.importing;
      btn.addEventListener("click", () => void app.actions.importHistory());
      empty.appendChild(btn);
    }
    box.appendChild(empty);
    els.usageContent.appendChild(box);
  } else {
    const unusedBankIds = unusedActive.filter((s) => state.skills.some((bank) => bank.id === s.id)).map((s) => s.id);
    const manualInactive = agg.ranking.filter((r) => r.manual > 0 && !state.active.has(r.id));

    if (unusedActive.length || manualInactive.length) {
      const box = document.createElement("div");
      box.className = "usage-box";
      const title = document.createElement("h3");
      title.textContent = "Sugerencias";
      box.appendChild(title);
      const list = document.createElement("div");
      list.className = "insight-list";
      if (unusedActive.length) {
        const item = document.createElement("div");
        item.className = "insight-item";
        const text = document.createElement("p");
        text.className = "insight";
        const b = document.createElement("b");
        b.textContent = `${unusedActive.length} skill${unusedActive.length === 1 ? "" : "s"} activa${unusedActive.length === 1 ? "" : "s"} sin uso en ${agg.rangeDays} días: `;
        text.append(b, document.createTextNode(`${unusedActive.slice(0, 5).map((s) => s.id).join(", ")}${unusedActive.length > 5 ? "…" : ""}. Podrías desactivarla${unusedActive.length === 1 ? "" : "s"} para ahorrar ~${unusedTokens} tokens/sesión.`));
        item.appendChild(text);
        if (unusedBankIds.length && state.directory) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn small";
          btn.textContent = "Desactivar sin uso";
          btn.dataset.focusKey = "insight-deactivate-unused";
          btn.disabled = state.saving;
          btn.addEventListener("click", async () => {
            const active = activeEntries(state);
            const target = new Set(unusedBankIds);
            const next = new Set([...state.active].filter((id) => !target.has(id)));
            const removed = active.filter((s) => target.has(s.id));
            const ok = await confirmAction(app, {
              title: "¿Desactivar las skills activas sin uso?",
              body: `Se desactivarán ${removed.length} skill${removed.length === 1 ? "" : "s"} del banco: ${removed.map((s) => s.id).join(", ")}.\nAhorro estimado: ${formatTokens(activeTokensFor(removed))} tok/sesión.`,
              confirmLabel: "Desactivar",
              danger: true,
            });
            if (!ok) return;
            const saved = await app.actions.persistActive(next, { silent: true });
            if (saved) {
              showToast(app, `Desactivadas ${removed.length} skill${removed.length === 1 ? "" : "s"} sin uso.`, "success", {
                actionLabel: "Deshacer",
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
        b.textContent = "Uso manual en skills inactivas: ";
        text.append(b, document.createTextNode(`${manualInactive.slice(0, 5).map((r) => r.id).join(", ")}. Podrías activarlas si las usas con frecuencia.`));
        item.appendChild(text);
        if (state.directory) {
          const ids = manualInactive.map((r) => r.id).filter((id) => state.skills.some((s) => s.id === id));
          if (ids.length) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn small";
            btn.textContent = "Activar estas";
            btn.dataset.focusKey = "insight-activate-manual";
            btn.disabled = state.saving;
            btn.addEventListener("click", async () => {
              const next = new Set([...state.active, ...ids]);
              const saved = await app.actions.persistActive(next, { silent: true });
              if (saved) {
                showToast(app, `Activadas ${ids.length} skill${ids.length === 1 ? "" : "s"} con uso manual.`, "success", {
                  actionLabel: "Deshacer",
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
    rankTitle.textContent = "Ranking de uso";
    rankBox.appendChild(rankTitle);
    const rankHint = document.createElement("div");
    rankHint.className = "hint";
    rankHint.style.marginBottom = "4px";
    rankHint.textContent = "Toca una skill para abrir su detalle.";
    rankBox.appendChild(rankHint);
    const maxCount = Math.max(1, ...agg.ranking.map((r) => r.total));
    const rankLimit = compact ? 8 : 15;
    for (const [index, item] of agg.ranking.slice(0, rankLimit).entries()) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "rank-row";
      row.dataset.focusKey = `rank:${item.id}`;
      row.title = `Abrir detalle de ${item.id}`;
      row.addEventListener("click", () => app.actions.openSkillFromUsage(item.id));
      const pos = document.createElement("span");
      pos.className = "rank-pos";
      pos.textContent = `#${index + 1}`;
      const name = document.createElement("span");
      name.className = "rank-name";
      name.textContent = item.id;
      const meta = document.createElement("span");
      meta.className = "rank-meta";
      meta.textContent = `${item.total} usos · ${formatTokens(item.estTokens)} tok · ${formatLastUsed(item.lastUsed)}`;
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
      more.textContent = `Mostrando ${rankLimit} de ${agg.ranking.length} skills usadas.`;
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
    heatTitle.textContent = "¿En qué momentos? (hora local)";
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
      ? `Mayor actividad: ${DAY_NAMES[peakHeat.day]} ${String(peakHeat.hour).padStart(2, "0")}:00 · ${peakHeat.value} uso${peakHeat.value === 1 ? "" : "s"}`
      : "Sin actividad en el periodo";
    const heatHint = document.createElement("div");
    heatHint.className = "hint";
    heatHint.style.marginBottom = "4px";
    heatHint.textContent = "Toca una celda para filtrar el uso por día y hora.";
    heatBox.appendChild(heatHint);
    const heatWrap = document.createElement("div");
    heatWrap.className = "heatmap-wrap";
    const heat = document.createElement("div");
    heat.className = "heatmap";
    heat.setAttribute("role", "group");
    heat.setAttribute("aria-label", `Mapa de calor de uso por día y hora. ${heatSummary}`);
    for (let d = 0; d < 7; d++) {
      const label = document.createElement("span");
      label.className = "heat-label";
      label.textContent = DAY_NAMES[d];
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
        const slotLabel = `${DAY_NAMES[d]} ${String(h).padStart(2, "0")}:00`;
        cell.dataset.focusKey = `heat:${d}:${h}`;
        cell.title = `${slotLabel} · ${value} uso${value === 1 ? "" : "s"}`;
        cell.setAttribute("aria-label", `${slotLabel}: ${value} uso${value === 1 ? "" : "s"}. Toca para filtrar.`);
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
    legend.textContent = "Menos ";
    for (const pct of [14, 40, 70, 100]) {
      const sw = document.createElement("i");
      sw.style.background = `color-mix(in srgb, var(--accent) ${pct}%, transparent)`;
      legend.appendChild(sw);
    }
    legend.append(document.createTextNode(" Más"));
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
        ? `Tendencia · últimos ${baseAgg.trend.length} días (del periodo de ${baseAgg.rangeDays})`
        : `Tendencia · últimos ${baseAgg.trend.length} días`;
    trendBox.appendChild(trendTitle);
    const trendHint = document.createElement("div");
    trendHint.className = "hint";
    trendHint.style.marginBottom = "4px";
    trendHint.textContent = "Toca un día para filtrar el uso por fecha.";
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
      col.title = `${point.day} · ${point.count} uso${point.count === 1 ? "" : "s"}`;
      col.setAttribute("aria-label", `${point.day}: ${point.count} uso${point.count === 1 ? "" : "s"}. Toca para filtrar por día.`);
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
      ? `Pico: ${peakTrend.day} (${peakTrend.count} uso${peakTrend.count === 1 ? "" : "s"}) · Total: ${trendTotal}`
      : "Sin uso en el periodo.";
    trendBox.appendChild(trendFoot);
    rightCol.appendChild(trendBox);


    grid.appendChild(rightCol);
    els.usageContent.appendChild(grid);
  }

  const privacy = document.createElement("details");
  privacy.className = "privacy-note";
  const summary = document.createElement("summary");
  summary.textContent = "Privacidad y retención";
  const p = document.createElement("p");
  p.textContent =
    "Historial local en ~/.opencode-skills-bank/usage: solo IDs de skill, hora, proyecto, sesión y origen; nunca prompts ni contenido. Retención: 90 días. El historial anterior se importa con «Importar historial».";
  privacy.append(summary, p);
  els.usageContent.appendChild(privacy);
}
