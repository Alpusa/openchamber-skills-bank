import test from "node:test";
import assert from "node:assert/strict";
import { MESSAGES, resolveLanguage, setLanguage, t } from "../src/ui/i18n.js";

test("Spanish and English dictionaries expose the same keys", () => {
  const esKeys = Object.keys(MESSAGES.es).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();
  assert.deepEqual(enKeys, esKeys);
  for (const key of esKeys) {
    const es = MESSAGES.es[key];
    const en = MESSAGES.en[key];
    assert.equal(typeof en, typeof es, `type mismatch for ${key}`);
    if (es && typeof es === "object") {
      assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort(), `plural keys mismatch for ${key}`);
    }
  }
});

test("t interpolates variables and selects plural forms per language", () => {
  setLanguage("es");
  assert.equal(t("settings.applied", { count: 1 }), "Configuración aplicada: 1 skill activa.");
  assert.equal(t("settings.applied", { count: 3 }), "Configuración aplicada: 3 skills activas.");
  assert.equal(t("filters.all", { count: 9 }), "Todas 9");

  setLanguage("en");
  assert.equal(t("settings.applied", { count: 1 }), "Settings applied: 1 active skill.");
  assert.equal(t("settings.applied", { count: 3 }), "Settings applied: 3 active skills.");
  assert.equal(t("filters.all", { count: 9 }), "All 9");
  assert.equal(t("import.confirmContent", { count: 2, size: "3 KB" }), "Content: 2 files · 3 KB");
});

test("resolveLanguage handles explicit preferences and navigator fallback", () => {
  assert.equal(resolveLanguage("es"), "es");
  assert.equal(resolveLanguage("en"), "en");
  const original = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, "navigator", { value: { language: "en-US" }, configurable: true });
    assert.equal(resolveLanguage("auto"), "en");
    Object.defineProperty(globalThis, "navigator", { value: { language: "es-MX" }, configurable: true });
    assert.equal(resolveLanguage("auto"), "es");
  } finally {
    if (original === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, "navigator", { value: original, configurable: true });
  }
});
