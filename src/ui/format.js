import { getLanguage, t } from "./i18n.js";

function locale() {
  return getLanguage() === "en" ? "en" : "es";
}

export function formatTokens(n) {
  const value = Math.max(0, Number(n) || 0);
  if (value >= 1000) return `~${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value / 1000)}k`;
  return `~${value}`;
}

export function formatLastUsed(ts) {
  if (!ts) return t("time.never");
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return t("time.justNow");
  if (minutes < 60) return t("time.minutesAgo", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("time.hoursAgo", { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t("time.daysAgo", { count: days });
  return date.toLocaleDateString(locale());
}

export function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value >= 1024 * 1024) {
    return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value / (1024 * 1024))} MB`;
  }
  if (value >= 1024) return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value / 1024)} KB`;
  return `${value} B`;
}

export function errorText(error) {
  if (error && typeof error === "object" && typeof error.code === "string" && typeof error.message === "string") {
    return `${error.code}: ${error.message}`;
  }
  return error?.message || String(error);
}
