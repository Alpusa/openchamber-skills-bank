import { parse as parseJsonc, modify, applyEdits } from "jsonc-parser";

async function postService(host, path, payload) {
  const response = await host.serviceRequest({
    method: "POST",
    path,
    body: JSON.stringify(payload),
  });
  let data = null;
  try {
    data = JSON.parse(response.body);
  } catch {
    data = null;
  }
  if (!data) throw new Error(`Respuesta inválida del servicio local (HTTP ${response.status})`);
  if (response.status >= 400 && data.ok !== false) {
    throw new Error(data.error || `Error del servicio local (HTTP ${response.status})`);
  }
  if (response.status >= 400 && data.ok === false && data.code !== "conflict") {
    throw new Error(data.error || `Error del servicio local (HTTP ${response.status})`);
  }
  return data;
}

export async function inspectSkillViaService(host, { directory, sourcePath, bankPath, id }) {
  return postService(host, "/inspect-skill", {
    directory: directory || null,
    sourcePath,
    bankPath,
    id: id || null,
  });
}

export async function importSkillViaService(
  host,
  { directory, sourcePath, bankPath, id, mode, overwrite = false },
) {
  return postService(host, "/import-skill", {
    directory: directory || null,
    sourcePath,
    bankPath,
    id: id || null,
    mode: mode === "move" ? "move" : "copy",
    overwrite: Boolean(overwrite),
  });
}

export async function finalizeSkillMoveViaService(host, { directory, sourcePath, bankPath, id, expectedChecksum }) {
  return postService(host, "/finalize-skill-move", {
    directory: directory || null,
    sourcePath,
    bankPath,
    id: id || null,
    expectedChecksum: expectedChecksum || null,
  });
}

export async function rollbackImportedSkillViaService(host, { bankPath, id, backupPath }) {
  return postService(host, "/rollback-skill-import", {
    bankPath,
    id,
    backupPath: backupPath || null,
  });
}

export async function registerImportedSkill(host, bankPath, result) {
  const catalogPath = `${bankPath}/catalog.json`;
  let text = '{\n  "skills": {}\n}\n';
  let existed = false;
  try {
    const { content } = await host.readFile(catalogPath);
    text = content;
    existed = true;
  } catch (error) {
    if (error?.code !== "NOT_FOUND") throw error;
  }
  const errors = [];
  const parsed = parseJsonc(text, errors, { allowTrailingComma: true, disallowComments: false });
  const valid = !errors.length && parsed && typeof parsed === "object" && !Array.isArray(parsed);
  if (existed && !valid) {
    throw new Error("catalog.json existe pero no es un JSONC válido; no se sobrescribió el catálogo.");
  }
  if (valid && parsed.skills !== undefined && (!parsed.skills || typeof parsed.skills !== "object" || Array.isArray(parsed.skills))) {
    throw new Error("catalog.json tiene un campo «skills» inválido; no se sobrescribió el catálogo.");
  }
  const baseText = valid ? text : '{\n  "skills": {}\n}\n';
  const existingSkills =
    valid && parsed.skills && typeof parsed.skills === "object" && !Array.isArray(parsed.skills) ? parsed.skills : {};
  const existing =
    existingSkills[result.id] && typeof existingSkills[result.id] === "object" ? existingSkills[result.id] : {};
  const now = new Date().toISOString();
  const license = result.license || existing.license || "unverified";
  const existingCredits =
    existing.credits && typeof existing.credits === "object" && !Array.isArray(existing.credits) ? existing.credits : {};
  const entry = {
    ...existing,
    category: existing.category || "imported",
    origin: "imported",
    license,
    credits: {
      ...existingCredits,
      source: result.sourceDir || result.sourceInput || existingCredits.source || "importada",
      note: `Copia de respaldo importada el ${now} (${result.mode === "move" ? "movida" : "copiada"}). Licencia detectada: ${license}. Verificar términos antes de redistribuir.`,
    },
    tip: existing.tip || "",
    importedFrom: result.sourceDir || result.sourceInput || "",
    importedAt: now,
    importMode: result.mode,
    checksum: result.checksum || "",
    licenseFiles: Array.isArray(result.licenseFiles) ? result.licenseFiles : [],
  };
  const options = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" } };
  let nextText = baseText;
  if (!valid || !parsed.skills || typeof parsed.skills !== "object" || Array.isArray(parsed.skills)) {
    nextText = applyEdits(nextText, modify(nextText, ["skills"], {}, options));
  }
  nextText = applyEdits(nextText, modify(nextText, ["skills", result.id], entry, options));
  await host.writeFile(catalogPath, nextText);
}
