import { formatTokens } from "./format.js";
import { t, getLanguage } from "./i18n.js";

function translateReason(reason) {
  if (getLanguage() === "es") return reason;
  if (reason === "sin acceso o ruta no encontrada") return t("project.reasonUnreadable");
  return reason;
}

export function renderProject(app) {
  const { state, els } = app;
  els.projectContent.innerHTML = "";
  const toolbar = document.createElement("div");
  toolbar.className = "proj-toolbar";
  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "btn small primary";
  importBtn.textContent = t("project.importFromPath");
  importBtn.title = t("project.importFromPathTitle");
  importBtn.dataset.focusKey = "import-from-path";
  importBtn.disabled = state.importBusy;
  importBtn.addEventListener("click", () => app.actions.openImportDialog({}));
  toolbar.appendChild(importBtn);
  els.projectContent.appendChild(toolbar);
  if (!state.directory) {
    const empty = document.createElement("div");
    empty.className = "detail-empty";
    empty.textContent = t("project.noProject");
    els.projectContent.appendChild(empty);
    return;
  }
  if (state.loading && !state.loadedOnce) {
    for (let i = 0; i < 2; i++) {
      const sk = document.createElement("div");
      sk.className = "skeleton";
      sk.style.height = "72px";
      els.projectContent.appendChild(sk);
    }
    return;
  }
  const { external, matched, unreadable } = state.discovered;
  const unmanaged = external.filter((s) => !state.managedExternal.has(s.id));

  if (external.length) {
    const banner = document.createElement("div");
    banner.className = `proj-banner${unmanaged.length ? "" : " success"}`;
    const b = document.createElement("b");
    b.textContent = unmanaged.length ? t("project.externalBanner", { count: unmanaged.length }) : t("project.allAuthorized");
    const span = document.createElement("span");
    span.textContent = unmanaged.length ? t("project.externalManageBody") : t("project.externalManagedBody");
    banner.append(b, span);
    els.projectContent.appendChild(banner);
  } else if (matched.length) {
    const ok = document.createElement("div");
    ok.className = "proj-banner success";
    const b = document.createElement("b");
    b.textContent = t("project.matchedBanner", { count: matched.length });
    const span = document.createElement("span");
    span.textContent = t("project.matchedBody");
    ok.append(b, span);
    els.projectContent.appendChild(ok);
  } else {
    const ok = document.createElement("div");
    ok.className = "proj-banner neutral";
    const b = document.createElement("b");
    b.textContent = t("project.noneTitle");
    const span = document.createElement("span");
    span.textContent = t("project.noneBody");
    ok.append(b, span);
    els.projectContent.appendChild(ok);
  }

  if (external.length) {
    const label = document.createElement("div");
    label.className = "proj-section-title";
    label.textContent = t("project.externalSection", { count: external.length });
    els.projectContent.appendChild(label);
    const list = document.createElement("div");
    list.className = "proj-list";
    for (const skill of external) {
      const managed = state.managedExternal.has(skill.id);
      const active = state.active.has(skill.id);
      const card = document.createElement("div");
      card.className = "proj-item";

      const head = document.createElement("div");
      head.className = "proj-head";
      const idEl = document.createElement("span");
      idEl.className = "skill-id";
      idEl.textContent = skill.id;
      const badges = document.createElement("div");
      badges.className = "skill-top";
      const stateBadge = document.createElement("span");
      stateBadge.className = `badge ${managed ? "ok" : "warn"}`;
      stateBadge.textContent = managed ? t("project.managed") : t("project.unmanaged");
      const tokenBadge = document.createElement("span");
      tokenBadge.className = "badge";
      tokenBadge.textContent = t("project.tokenPerSession", { tokens: formatTokens(skill.descriptionTokens) });
      badges.append(stateBadge, tokenBadge);
      head.append(idEl, badges);

      const source = document.createElement("div");
      source.className = "proj-source";
      source.textContent = t("project.sourceMeta", { path: skill.path, tokens: formatTokens(skill.bodyTokens) });

      const desc = document.createElement("div");
      desc.className = "pkg-desc";
      desc.textContent = skill.description || t("list.noDescription");

      const row = document.createElement("div");
      row.className = "proj-row";
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn small";
      saveBtn.textContent = t("project.saveToBank");
      saveBtn.title = t("project.saveToBankTitle");
      saveBtn.dataset.focusKey = `ext-save:${skill.id}`;
      saveBtn.disabled = state.saving || state.importBusy;
      saveBtn.addEventListener("click", () =>
        app.actions.openImportDialog({ sourcePath: skill.path, id: skill.id, mode: "copy" }),
      );
      if (managed) {
        const tag = document.createElement("span");
        tag.className = `state-tag${active ? " on" : ""}`;
        tag.textContent = active ? t("common.active") : t("common.inactive");
        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = `switch${active ? " on" : ""}`;
        sw.setAttribute("role", "switch");
        sw.setAttribute("aria-checked", String(active));
        sw.setAttribute("aria-label", t(active ? "switch.deactivateAria" : "switch.activateAria", { id: skill.id }));
        sw.dataset.focusKey = `ext-switch:${skill.id}`;
        sw.disabled = state.saving;
        sw.addEventListener("click", () => app.actions.toggleExternal(skill.id, !active));
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "btn small danger-ghost";
        revoke.textContent = t("project.revoke");
        revoke.title = t("project.revokeTitle");
        revoke.dataset.focusKey = `ext-revoke:${skill.id}`;
        revoke.disabled = state.saving;
        revoke.addEventListener("click", () => app.actions.revokeExternal(skill.id));
        row.append(tag, sw, saveBtn, revoke);
      } else {
        const note = document.createElement("span");
        note.className = "proj-note";
        note.textContent = t("project.untouchedNote");
        const allow = document.createElement("button");
        allow.type = "button";
        allow.className = "btn small primary";
        allow.textContent = t("project.permit");
        allow.title = t("project.permitTitle", { id: skill.id });
        allow.dataset.focusKey = `ext-allow:${skill.id}`;
        allow.disabled = state.saving;
        allow.addEventListener("click", () => app.actions.permitExternal(skill.id));
        row.append(note, saveBtn, allow);
      }
      card.append(head, source, desc, row);
      list.appendChild(card);
    }
    els.projectContent.appendChild(list);
  }

  if (matched.length) {
    const details = document.createElement("details");
    details.className = "proj-collapse";
    details.open = matched.length <= 4;
    const summary = document.createElement("summary");
    summary.textContent = t("project.matchedSection", { count: matched.length });
    details.appendChild(summary);
    const note = document.createElement("div");
    note.className = "proj-note";
    note.style.marginBottom = "8px";
    note.textContent = t("project.matchedNote");
    details.appendChild(note);
    const list = document.createElement("div");
    list.className = "proj-list";
    for (const skill of matched) {
      const card = document.createElement("div");
      card.className = "proj-item";
      const head = document.createElement("div");
      head.className = "proj-head";
      const idEl = document.createElement("span");
      idEl.className = "skill-id";
      idEl.textContent = skill.id;
      const coverageBadge = document.createElement("span");
      coverageBadge.className = "badge ok";
      coverageBadge.textContent = t("project.inBank");
      const stateBadge = document.createElement("span");
      const isActive = state.active.has(skill.id);
      stateBadge.className = `badge ${isActive ? "ok" : ""}`;
      stateBadge.textContent = isActive ? t("common.active") : t("common.inactive");
      head.append(idEl, coverageBadge, stateBadge);
      const source = document.createElement("div");
      source.className = "proj-source";
      source.textContent = skill.path;
      card.append(head, source);
      list.appendChild(card);
    }
    details.appendChild(list);
    els.projectContent.appendChild(details);
  }

  if (unreadable.length) {
    const label = document.createElement("div");
    label.className = "proj-section-title";
    label.textContent = t("project.unreadableSection", { count: unreadable.length });
    els.projectContent.appendChild(label);
    const list = document.createElement("div");
    list.className = "proj-list";
    for (const item of unreadable) {
      const card = document.createElement("div");
      card.className = "proj-item";
      const source = document.createElement("div");
      source.className = "proj-source";
      source.textContent = item.source;
      const reason = document.createElement("div");
      reason.className = "proj-note";
      reason.textContent = translateReason(item.reason);
      card.append(source, reason);
      list.appendChild(card);
    }
    els.projectContent.appendChild(list);
  }
}
