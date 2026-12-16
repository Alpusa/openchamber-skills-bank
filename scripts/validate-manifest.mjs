#!/usr/bin/env node
/**
 * Valida el manifiesto OpenChamber de package.json con el SDK oficial
 * y comprueba que los archivos declarados existan en el repositorio.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseManifestJson } from "@openchamber/sdk/schemas";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packagePath = path.join(root, "package.json");
const raw = fs.readFileSync(packagePath, "utf8");
const result = parseManifestJson(raw, { hostVersion: "2.10.2" });
if (!result.ok) {
  console.error("Manifiesto OpenChamber inválido:", JSON.stringify(result, null, 2));
  process.exit(1);
}
const manifest = result.manifest;
const panel = manifest.contributes.panel;
const service = manifest.contributes.service;
const pluginDir = manifest.contributes.opencodePlugin;
const declaredFiles = [
  panel.icon,
  panel.entry,
  service && service.entry ? service.entry : null,
  typeof pluginDir === "string" ? path.join(pluginDir, "index.js") : null,
].filter(Boolean);
const missing = declaredFiles.filter((relative) => !fs.existsSync(path.join(root, relative)));
if (missing.length) {
  console.error(`Faltan archivos declarados en el manifiesto: ${missing.join(", ")}`);
  process.exit(1);
}
// Mismas comprobaciones que openchamber-guest-check: scripts construidos y servicio autónomo.
const panelHtml = fs.readFileSync(path.join(root, panel.entry), "utf8");
for (const match of panelHtml.matchAll(/<script[^>]*\ssrc=["']([^"']+)["']/g)) {
  const source = match[1];
  if (!source || /^[a-z]+:/i.test(source)) continue;
  if (source.endsWith(".ts")) {
    console.error(`${panel.entry} carga ${source}; debe cargar el .js empaquetado.`);
    process.exit(1);
  }
  if (!fs.existsSync(path.join(root, path.dirname(panel.entry), source))) {
    console.error(`${panel.entry} carga ${source}, que no existe.`);
    process.exit(1);
  }
}
if (service && service.entry) {
  const serviceCode = fs.readFileSync(path.join(root, service.entry), "utf8");
  if (/from\s+["']@openchamber\/sdk/.test(serviceCode)) {
    console.error(`${service.entry} todavía importa @openchamber/sdk; debe estar empaquetado.`);
    process.exit(1);
  }
  if (!serviceCode.includes("OPENCHAMBER_SERVICE_PORT")) {
    console.error(`${service.entry} no lee OPENCHAMBER_SERVICE_PORT; el host no podría arrancarlo.`);
    process.exit(1);
  }
}
console.log(
  `Manifest OK: ${panel.id} v${result.version || "?"} · engines.openchamber ${manifest.engines.openchamber} · archivos: ${declaredFiles.join(", ")}`,
);
