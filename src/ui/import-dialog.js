import { formatBytes, formatTokens } from "./format.js";

export function resetImportForm(app, prefill = {}) {
  const { els, state } = app;
  state.importPreview = null;
  els.importSource.value = prefill.sourcePath || "";
  els.importId.value = prefill.id || "";
  els.importMode.value = prefill.mode === "move" ? "move" : "copy";
  els.importPreview.hidden = true;
  els.importPreview.innerHTML = "";
  els.importError.hidden = true;
  els.importError.textContent = "";
  els.importInspectBtn.disabled = false;
  els.importInspectBtn.textContent = "Revisar";
  els.importConfirmBtn.disabled = true;
  els.importConfirmBtn.textContent = "Importar al banco";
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
  addRow("ID destino", preview.id, true);
  addRow("Origen", preview.sourceDir || preview.sourceInput, true);
  addRow("Destino", preview.targetPath, true);
  addRow("Contenido", `${preview.filesCount} archivo${preview.filesCount === 1 ? "" : "s"} · ${formatBytes(preview.totalBytes)}`);
  addRow("Licencia", `${preview.license}${preview.licenseFiles.length ? ` · ${preview.licenseFiles.join(", ")}` : ""}`);
  if (preview.description) addRow("Descripción", preview.description);
  addRow("Coste estimado", `${formatTokens(preview.descriptionTokens)} tok/sesión`);
  if (preview.targetExists) addRow("Conflicto", "Ya existe una skill con ese ID; se pedirá confirmación para reemplazarla con backup.");
  if (preview.canMove) {
    addRow(
      "Mover y quitar",
      preview.outsideProject
        ? "Disponible: el origen está fuera del proyecto y se eliminará la carpeta original tras verificar la copia."
        : "Disponible: se copiará y se eliminará la carpeta original del proyecto tras verificar la copia.",
    );
  } else {
    addRow("Mover y quitar", `No disponible: ${preview.moveReason}`);
  }
  els.importPreview.appendChild(dl);
  if (preview.fileSample.length) {
    const sample = document.createElement("div");
    sample.className = "hint";
    sample.style.marginTop = "6px";
    sample.textContent = `Archivos: ${preview.fileSample.join(", ")}${preview.filesCount > preview.fileSample.length ? "…" : ""}`;
    els.importPreview.appendChild(sample);
  }
}
