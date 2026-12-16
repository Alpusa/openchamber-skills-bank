import { formatTokens } from "./format.js";

export function renderProject(app) {
  const { state, els } = app;
  els.projectContent.innerHTML = "";
  const toolbar = document.createElement("div");
  toolbar.className = "proj-toolbar";
  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "btn small primary";
  importBtn.textContent = "Importar desde ruta…";
  importBtn.title = "Copia o mueve una skill al banco desde una carpeta o SKILL.md";
  importBtn.dataset.focusKey = "import-from-path";
  importBtn.disabled = state.importBusy;
  importBtn.addEventListener("click", () => app.actions.openImportDialog({}));
  toolbar.appendChild(importBtn);
  els.projectContent.appendChild(toolbar);
  if (!state.directory) {
    const empty = document.createElement("div");
    empty.className = "detail-empty";
    empty.textContent = "Abre un proyecto para detectar sus skills y cruzarlas con el banco.";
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
    b.textContent = unmanaged.length
      ? `${unmanaged.length} skill${unmanaged.length === 1 ? "" : "s"} del proyecto fuera de tu banco`
      : "Todas las skills externas detectadas están autorizadas";
    const span = document.createElement("span");
    span.textContent = unmanaged.length
      ? "Puedes autorizar a Skills Bank para gestionar su visibilidad y consumo. Al permitirlo quedan inactivas (0 tokens) hasta que las actives con su switch. Gestionar solo añade/quita reglas de permiso; no modifica archivos."
      : "Cada skill gestionada se controla con su switch; las no gestionadas no se tocan.";
    banner.append(b, span);
    els.projectContent.appendChild(banner);
  } else if (matched.length) {
    const ok = document.createElement("div");
    ok.className = "proj-banner success";
    const b = document.createElement("b");
    b.textContent = `${matched.length} skill${matched.length === 1 ? "" : "s"} del proyecto ya están en tu banco`;
    const span = document.createElement("span");
    span.textContent =
      "Se detectaron en las fuentes del proyecto y están cubiertas por Skills Bank. Su estado Activa/Inactiva se controla desde Skills o desde el detalle.";
    ok.append(b, span);
    els.projectContent.appendChild(ok);
  } else {
    const ok = document.createElement("div");
    ok.className = "proj-banner neutral";
    ok.innerHTML = "<b>Sin skills del proyecto detectadas</b><span>Se revisaron .opencode/skills, .claude/skills, .agents/skills y las rutas locales configuradas.</span>";
    els.projectContent.appendChild(ok);
  }

  if (external.length) {
    const label = document.createElement("div");
    label.className = "proj-section-title";
    label.textContent = `Skills del proyecto fuera del banco (${external.length})`;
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
      stateBadge.textContent = managed ? "Gestionada" : "Sin gestionar";
      const tokenBadge = document.createElement("span");
      tokenBadge.className = "badge";
      tokenBadge.textContent = `${formatTokens(skill.descriptionTokens)} tok/sesión`;
      badges.append(stateBadge, tokenBadge);
      head.append(idEl, badges);

      const source = document.createElement("div");
      source.className = "proj-source";
      source.textContent = `${skill.path} · ${formatTokens(skill.bodyTokens)} tok de cuerpo`;

      const desc = document.createElement("div");
      desc.className = "pkg-desc";
      desc.textContent = skill.description || "(sin descripción)";

      const row = document.createElement("div");
      row.className = "proj-row";
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn small";
      saveBtn.textContent = "Guardar en el banco";
      saveBtn.title = "Copia esta skill al banco personal y regístrala en catalog.json";
      saveBtn.dataset.focusKey = `ext-save:${skill.id}`;
      saveBtn.disabled = state.saving || state.importBusy;
      saveBtn.addEventListener("click", () =>
        app.actions.openImportDialog({ sourcePath: skill.path, id: skill.id, mode: "copy" }),
      );
      if (managed) {
        const tag = document.createElement("span");
        tag.className = `state-tag${active ? " on" : ""}`;
        tag.textContent = active ? "Activa" : "Inactiva";
        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = `switch${active ? " on" : ""}`;
        sw.setAttribute("role", "switch");
        sw.setAttribute("aria-checked", String(active));
        sw.setAttribute("aria-label", `${active ? "Desactivar" : "Activar"} ${skill.id}`);
        sw.dataset.focusKey = `ext-switch:${skill.id}`;
        sw.disabled = state.saving;
        sw.addEventListener("click", () => app.actions.toggleExternal(skill.id, !active));
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "btn small danger-ghost";
        revoke.textContent = "Dejar de gestionar";
        revoke.title = "Quita las reglas de permiso de esta skill y olvida el consentimiento";
        revoke.dataset.focusKey = `ext-revoke:${skill.id}`;
        revoke.disabled = state.saving;
        revoke.addEventListener("click", () => app.actions.revokeExternal(skill.id));
        row.append(tag, sw, saveBtn, revoke);
      } else {
        const note = document.createElement("span");
        note.className = "proj-note";
        note.textContent = "No se toca hasta que lo permitas. Quedará inactiva (0 tokens) al gestionarla.";
        const allow = document.createElement("button");
        allow.type = "button";
        allow.className = "btn small primary";
        allow.textContent = "Permitir gestión";
        allow.title = `Permite a Skills Bank gestionar ${skill.id}; no se activará automáticamente`;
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
    summary.textContent = `También en tu banco (${matched.length}) · ${matched.length <= 4 ? "toca para contraer" : "toca para ver"}`;
    details.appendChild(summary);
    const note = document.createElement("div");
    note.className = "proj-note";
    note.style.marginBottom = "8px";
    note.textContent =
      "Estas skills existen en el proyecto y en el banco; las reglas de Skills Bank controlan su ID desde el banco.";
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
      coverageBadge.textContent = "En banco";
      const stateBadge = document.createElement("span");
      const isActive = state.active.has(skill.id);
      stateBadge.className = `badge ${isActive ? "ok" : ""}`;
      stateBadge.textContent = isActive ? "Activa" : "Inactiva";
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
    label.textContent = `Fuentes no legibles (${unreadable.length})`;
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
      reason.textContent = item.reason;
      card.append(source, reason);
      list.appendChild(card);
    }
    els.projectContent.appendChild(list);
  }
}
