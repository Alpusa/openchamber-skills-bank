import { t } from "./i18n.js";

export function setError(app, message, options = {}) {
  const { state } = app;
  state.error = message || "";
  state.errorTitle = options.title || "";
  state.errorRetry = typeof options.onRetry === "function" ? options.onRetry : null;
}

export function hideToast(app) {
  const { els, state } = app;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = null;
  state.toastActionHandler = null;
  els.toast.hidden = true;
  els.toastAction.hidden = true;
}

export function showToast(app, message, kind = "info", options = {}) {
  const { els, state } = app;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  els.toastMsg.textContent = message;
  els.toast.dataset.kind = kind;
  els.toast.setAttribute("role", kind === "error" ? "alert" : "status");
  state.toastActionHandler = typeof options.onAction === "function" ? options.onAction : null;
  if (options.actionLabel && state.toastActionHandler) {
    els.toastAction.textContent = options.actionLabel;
    els.toastAction.hidden = false;
  } else {
    els.toastAction.hidden = true;
  }
  els.toast.hidden = false;
  const duration = options.duration || (kind === "error" ? 8000 : 5000);
  state.toastTimer = setTimeout(() => hideToast(app), duration);
}

export function confirmAction(app, { title, body, confirmLabel = t("common.confirm"), danger = false }) {
  const { els } = app;
  const dialog = els.confirmDialog;
  return new Promise((resolve) => {
    if (typeof dialog.showModal !== "function") {
      resolve(false);
      return;
    }
    if (dialog.open) dialog.close("cancel");
    els.confirmTitle.textContent = title;
    els.confirmBody.textContent = body;
    els.confirmOk.textContent = confirmLabel;
    els.confirmOk.className = `btn ${danger ? "danger-solid" : "primary"}`;
    dialog.returnValue = "cancel";
    let settled = false;

    const cleanup = () => {
      els.confirmOk.removeEventListener("click", onConfirm);
      els.confirmCancel.removeEventListener("click", onCancelClick);
      dialog.removeEventListener("cancel", onCancelEvent);
      dialog.removeEventListener("close", onClose);
    };
    const finish = (confirmed) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (dialog.open) dialog.close(confirmed ? "confirm" : "cancel");
      resolve(confirmed);
    };
    const onConfirm = () => finish(true);
    const onCancelClick = () => finish(false);
    const onCancelEvent = (event) => {
      // Escape dentro del iframe sandbox (sin allow-forms) debe cancelar y cerrar el diálogo.
      event.preventDefault();
      finish(false);
    };
    const onClose = () => finish(dialog.returnValue === "confirm");

    els.confirmOk.addEventListener("click", onConfirm);
    els.confirmCancel.addEventListener("click", onCancelClick);
    dialog.addEventListener("cancel", onCancelEvent);
    dialog.addEventListener("close", onClose);
    dialog.showModal();
  });
}

export function renderError(app) {
  const { els, state } = app;
  if (state.error) {
    els.error.hidden = false;
    els.errorTitle.textContent = state.errorTitle || t("error.defaultTitle");
    const match = /^([A-Z_]+):\s*(.*)$/.exec(state.error);
    if (match) {
      els.errorText.textContent = match[2];
      els.errorDetails.hidden = false;
      els.errorCode.textContent = match[1];
    } else {
      els.errorText.textContent = state.error;
      els.errorDetails.hidden = true;
      els.errorCode.textContent = "";
    }
    els.errorRetry.hidden = !state.errorRetry;
    els.errorRetry.onclick = state.errorRetry || null;
  } else {
    els.error.hidden = true;
    els.errorRetry.hidden = true;
    els.errorRetry.onclick = null;
  }
}

export function openPanel(app, name) {
  const { els } = app;
  const isBank = name === "bank";
  const open = isBank ? els.bankPanel.hidden : els.helpPanel.hidden;
  closePanels(app, false);
  if (!open) return;
  if (isBank) {
    els.bankPanel.hidden = false;
    els.bankBtn.setAttribute("aria-expanded", "true");
    els.bankError.hidden = true;
    els.bankPath.focus();
    els.bankPath.select();
  } else {
    els.helpPanel.hidden = false;
    els.helpBtn.setAttribute("aria-expanded", "true");
    els.helpClose.focus();
  }
}

export function closePanels(app, restoreFocus = true) {
  const { els } = app;
  const wasBank = !els.bankPanel.hidden;
  const wasHelp = !els.helpPanel.hidden;
  els.bankPanel.hidden = true;
  els.helpPanel.hidden = true;
  els.bankBtn.setAttribute("aria-expanded", "false");
  els.helpBtn.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    if (wasBank) els.bankBtn.focus();
    else if (wasHelp) els.helpBtn.focus();
  }
}

export function closeTransient(app) {
  const { state, els } = app;
  if (els.bulkMenu.open) {
    els.bulkMenu.open = false;
    return true;
  }
  if (!els.bankPanel.hidden || !els.helpPanel.hidden) {
    closePanels(app, true);
    return true;
  }
  if (state.layout === "compact" && state.detailOpen) {
    app.actions.closeDetail();
    return true;
  }
  if (!els.toast.hidden) {
    hideToast(app);
    return true;
  }
  return false;
}

export function initStaticFocusKeys(app) {
  const { els } = app;
  const pairs = [
    [els.search, "search"],
    [els.categorySelect, "category"],
    [els.sortSelect, "sort"],
    [els.bankPath, "bank-path"],
    [els.saveBank, "bank-save"],
    [els.reloadBank, "bank-reload"],
    [els.refreshBtn, "refresh"],
    [els.bankBtn, "bank-btn"],
    [els.helpBtn, "help-btn"],
    [els.bankClose, "bank-close"],
    [els.helpClose, "help-close"],
    [els.closeDetail, "close-detail"],
    [els.undoBtn, "undo"],
    [els.activateVisible, "bulk-activate"],
    [els.deactivateVisible, "bulk-deactivate"],
    [els.deactivateAll, "bulk-deactivate-all"],
    [els.importSource, "import-source"],
    [els.importId, "import-id"],
    [els.importMode, "import-mode"],
    [els.importCancelBtn, "import-cancel"],
    [els.importInspectBtn, "import-inspect"],
    [els.importConfirmBtn, "import-confirm"],
  ];
  for (const [el, key] of pairs) if (el) el.dataset.focusKey = key;
}
