function uniqueIds(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id) => typeof id === "string" && id))];
}

export function normalizePackageRecords(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const normalized = {};
  for (const [name, record] of Object.entries(raw)) {
    if (!record || typeof record !== "object" || Array.isArray(record)) continue;
    const ids = uniqueIds(record.ids);
    if (!ids.length) continue;
    normalized[name] = {
      mode: record.mode === "replace" ? "replace" : "add",
      ids,
      beforeActive: uniqueIds(record.beforeActive),
      appliedAt: typeof record.appliedAt === "string" ? record.appliedAt : "",
    };
  }
  return normalized;
}

export function planApplyPackage({ appliedPackages = {}, name, mode, ids, bankIds, activeIds, now = "" }) {
  const bankSet = new Set(bankIds.filter((id) => typeof id === "string" && id));
  const packageIds = uniqueIds(ids).filter((id) => bankSet.has(id));
  const active = new Set([...activeIds].filter((id) => typeof id === "string" && id));
  const beforeBankActive = [...active].filter((id) => bankSet.has(id));
  const previousRecord = appliedPackages && typeof appliedPackages === "object" ? appliedPackages[name] : null;
  const beforeActive = previousRecord ? uniqueIds(previousRecord.beforeActive) : beforeBankActive;
  const nextActive = new Set(active);
  if (mode === "replace") {
    for (const id of bankSet) nextActive.delete(id);
    for (const id of packageIds) nextActive.add(id);
  } else {
    for (const id of packageIds) nextActive.add(id);
  }
  const nextApplied = {
    ...(appliedPackages && typeof appliedPackages === "object" ? appliedPackages : {}),
    [name]: {
      mode: mode === "replace" ? "replace" : "add",
      ids: packageIds,
      beforeActive,
      appliedAt: now,
    },
  };
  return { nextActive, nextApplied, record: nextApplied[name] };
}

export function planRemovePackage({ name, appliedPackages = {}, activeIds, bankIds }) {
  const records = appliedPackages && typeof appliedPackages === "object" ? appliedPackages : {};
  const record = records[name];
  if (!record) {
    return {
      nextActive: new Set(activeIds),
      nextApplied: { ...records },
      deactivated: [],
      restored: [],
      preserved: [],
    };
  }
  const bankSet = new Set(bankIds.filter((id) => typeof id === "string" && id));
  const active = new Set([...activeIds].filter((id) => typeof id === "string" && id));
  const otherIds = new Set();
  for (const [otherName, otherRecord] of Object.entries(records)) {
    if (otherName === name || !otherRecord || typeof otherRecord !== "object") continue;
    for (const id of uniqueIds(otherRecord.ids)) otherIds.add(id);
  }

  const deactivated = [];
  const restored = [];
  if (record.mode === "replace") {
    for (const id of uniqueIds(record.ids)) {
      if (!bankSet.has(id) || otherIds.has(id)) continue;
      if (active.delete(id)) deactivated.push(id);
    }
    for (const id of uniqueIds(record.beforeActive)) {
      if (!bankSet.has(id) || active.has(id)) continue;
      active.add(id);
      restored.push(id);
    }
  } else {
    const before = new Set(uniqueIds(record.beforeActive));
    for (const id of uniqueIds(record.ids)) {
      if (!bankSet.has(id) || before.has(id) || otherIds.has(id)) continue;
      if (active.delete(id)) deactivated.push(id);
    }
  }

  const nextApplied = { ...records };
  delete nextApplied[name];
  const preserved = uniqueIds(record.beforeActive).filter((id) => active.has(id));
  return { nextActive: active, nextApplied, deactivated, restored, preserved };
}
