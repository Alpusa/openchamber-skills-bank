import { parse as parseJsonc } from "jsonc-parser";
import { skillFromContent } from "../domain/skills.js";

export async function loadSkillContent(host, bankPath, id) {
  const { content } = await host.readFile(`${bankPath}/skills/${id}/SKILL.md`);
  return content;
}

export async function loadBank(host, bankPath) {
  const skillsDir = `${bankPath}/skills`;
  let entries = [];
  try {
    ({ entries } = await host.listDir(skillsDir));
  } catch (error) {
    // Un banco aún sin crear no debe romper el panel: se muestra el estado vacío y la ruta configurable.
    if (error?.code === "NOT_FOUND") {
      return { skills: [], packages: {}, missingSkillsDir: true };
    }
    throw error;
  }
  const dirs = entries.filter((entry) => entry.kind === "directory").sort((a, b) => a.name.localeCompare(b.name));

  let catalog = {};
  try {
    const { content } = await host.readFile(`${bankPath}/catalog.json`);
    const parsed = parseJsonc(content, [], { allowTrailingComma: true });
    if (parsed && typeof parsed === "object" && parsed.skills && typeof parsed.skills === "object") {
      catalog = parsed.skills;
    }
  } catch {
    catalog = {};
  }

  const skills = [];
  const batchSize = 12;
  for (let i = 0; i < dirs.length; i += batchSize) {
    const batch = dirs.slice(i, i + batchSize);
    const loaded = await Promise.all(
      batch.map(async (entry) => {
        const meta = catalog[entry.name] && typeof catalog[entry.name] === "object" ? catalog[entry.name] : {};
        try {
          const { content } = await host.readFile(`${skillsDir}/${entry.name}/SKILL.md`);
          return skillFromContent(content, entry.name, meta);
        } catch {
          return skillFromContent("", entry.name, meta);
        }
      }),
    );
    skills.push(...loaded);
  }

  let packages = {};
  try {
    const { content } = await host.readFile(`${bankPath}/packages.json`);
    const parsed = parseJsonc(content, [], { allowTrailingComma: true });
    if (parsed && typeof parsed === "object" && parsed.packages && typeof parsed.packages === "object") {
      packages = parsed.packages;
    }
  } catch {
    packages = {};
  }

  return { skills, packages };
}
