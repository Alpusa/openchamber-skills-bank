import { formatBytes, formatTokens } from "./format.js";
import { t } from "./i18n.js";

const MOVE_REASON_KEYS = new Map([
  ["El origen es o pasa por un enlace/junction; solo se permite copiar.", "import.moveReasonLink"],
  ["No se puede mover una raíz de disco.", "import.moveReasonRoot"],
  ["No se pudo verificar la ruta real del origen; usa Solo copiar.", "import.moveReasonUnverified"],
]);

export function importMoveReason(reason) {
  return MOVE_REASON_KEYS.get(reason) ? t(MOVE_REASON_KEYS.get(reason)) : reason;
}

export function syncImportControls(app) {
  const { els, state } = app;
  const busy = Boolean(state.importBusy);
  const phase = state.importBusyAction || "";
  const preview = state.importPreview;
  const moveBlocked = Boolean(preview && els.importMode.value === "move" && !preview.canMove);
  els.importCancelBtn.disabled = busy;
  els.importSource.disabled = busy;
  els.importId.disabled = busy;
  els.importMode.disabled = busy;
  els.importInspectBtn.disabled = busy;
  els.importInspectBtn.textContent = busy && phase === "inspect" ? t("import.reviewing") : t("import.review");
  els.importConfirmBtn.disabled = busy || !preview || moveBlocked;
  els.importConfirmBtn.textContent = busy && phase === "import" ? t("import.importing") : t("import.confirm");
}

export function resetImportForm(app, prefill = {}) {
  const { els, state } = app;
  state.importPreview = null;
  state.importBusy = false;
  state.importBusyAction = null;
  els.importSource.value = prefill.sourcePath || "";
  els.importId.value = prefill.id || "";
  els.importMode.value = prefill.mode === "move" ? "move" : "copy";
  els.importPreview.hidden = true;
  els.importPreview.innerHTML = "";
  els.importError.hidden = true;
  els.importError.textContent = "";
  syncImportControls(app);
}

export function showImportError(app, message) {
  const { els } = app;
  els.importError.hidden = !message;
  els.importError.textContent = message || "";
}

export function renderImportPreview(app, preview) {
  const { els } = app;
  els.importPreview.innerHTML = "";
  els.importPreview.hidden = false;
  const dl = document.createElement("dl");
  const addRow = (label, value, mono = false) => {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    if (mono) dd.className = "mono";
    dd.textContent = value;
    dl.append(dt, dd);
  };
  addRow(t("import.previewId"), preview.id, true);
  addRow(t("import.previewOrigin"), preview.sourceDir || preview.sourceInput, true);
  addRow(t("import.previewTarget"), preview.targetPath, true);
  addRow(
    t("import.previewContent"),
    t("import.filesCount", { count: preview.filesCount, size: formatBytes(preview.totalBytes) }),
  );
  addRow(
    t("import.previewLicense"),
    `${preview.license}${preview.licenseFiles.length ? ` · ${preview.licenseFiles.join(", ")}` : ""}`,
  );
  if (preview.description) addRow(t("import.previewDescription"), preview.description);
  addRow(t("import.previewCost"), t("project.tokenPerSession", { tokens: formatTokens(preview.descriptionTokens) }));
  if (preview.targetExists) addRow(t("import.previewConflict"), t("import.previewConflictText"));
  if (preview.canMove) {
    addRow(
      t("import.previewMove"),
      preview.outsideProject ? t("import.previewMoveOutside") : t("import.previewMoveInside"),
    );
  } else {
    addRow(t("import.previewMove"), t("import.previewMoveUnavailable", { reason: importMoveReason(preview.moveReason) }));
  }
  els.importPreview.appendChild(dl);
  if (preview.fileSample.length) {
    const sample = document.createElement("div");
    sample.className = "hint";
    sample.style.marginTop = "6px";
    sample.textContent = t("import.previewFiles", {
      files: preview.fileSample.join(", "),
      more: preview.filesCount > preview.fileSample.length ? "…" : "",
    });
    els.importPreview.appendChild(sample);
  }
}
