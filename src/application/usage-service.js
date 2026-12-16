import {
  parseEventLines,
  trimEvents,
  dedupeEvents,
} from "../domain/usage.js";

export const USAGE_DIR = "~/.opencode-skills-bank/usage";
export const PLUGIN_EVENTS_PATH = `${USAGE_DIR}/events-plugin.jsonl`;
export const EXT_EVENTS_PATH = `${USAGE_DIR}/events-extension.jsonl`;
export const BACKFILL_EVENTS_PATH = `${USAGE_DIR}/events-backfill.jsonl`;

export async function readUsageEvents(host) {
  const events = [];
  const errors = [];
  for (const path of [EXT_EVENTS_PATH, BACKFILL_EVENTS_PATH, PLUGIN_EVENTS_PATH]) {
    try {
      const { content } = await host.readFile(path);
      events.push(...parseEventLines(content));
    } catch (error) {
      if (error?.code !== "NOT_FOUND") errors.push(`${path}: ${error?.code || error?.message || error}`);
    }
  }
  return { events: dedupeEvents(events), errors };
}

export async function appendExtensionEvent(host, event) {
  let existing = [];
  try {
    const { content } = await host.readFile(EXT_EVENTS_PATH);
    existing = parseEventLines(content);
  } catch (error) {
    if (error?.code !== "NOT_FOUND") throw error;
  }
  const kept = trimEvents([...existing, event]);
  const text = kept.map((item) => JSON.stringify(item)).join("\n") + (kept.length ? "\n" : "");
  await host.writeFile(EXT_EVENTS_PATH, text);
}

export async function clearUsageEvents(host) {
  await host.writeFile(EXT_EVENTS_PATH, "");
  await host.writeFile(BACKFILL_EVENTS_PATH, "");
  await host.writeFile(PLUGIN_EVENTS_PATH, "");
}

export async function requestHistoryImport(host, bankPath) {
  return host.serviceRequest({
    method: "POST",
    path: "/backfill",
    body: JSON.stringify({ bankPath }),
  });
}
