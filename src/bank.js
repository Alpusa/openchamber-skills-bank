import { parse as parseJsonc } from "jsonc-parser";
import { parse as parseYaml } from "yaml";

export function tokens(text) {
  return Math.max(1, Math.round(String(text).length / 4));
}

export function splitFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { fm: {}, body: raw };
  let fm = {};
  try {
    const parsed = parseYaml(match[1]);
    if (parsed && typeof parsed === "object") fm = parsed;
  } catch {
    fm = {};
  }
  return { fm, body: raw.slice(match[0].length) };
}

export async function loadSkillContent(host, bankPath, id) {
  const { content } = await host.readFile(`${bankPath}/skills/${id}/SKILL.md`);
  return content;
}

export async function loadBank(host, bankPath) {
  const skillsDir = `${bankPath}/skills`;
  const { entries } = await host.listDir(skillsDir);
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
          const { fm, body } = splitFrontmatter(content);
          const description = typeof fm.description === "string" ? fm.description : "";
          const name = typeof fm.name === "string" ? fm.name : entry.name;
          return {
            id: entry.name,
            name,
            description,
            descriptionTokens: tokens(`${entry.name}\n${description}`),
            bodyTokens: tokens(body),
            category: typeof meta.category === "string" && meta.category ? meta.category : "otros",
            license: typeof meta.license === "string" ? meta.license : "",
            origin: typeof meta.origin === "string" ? meta.origin : "",
            tip: typeof meta.tip === "string" ? meta.tip : "",
            broken: description.length > 1024,
            missingDescription: !description,
          };
        } catch {
          return {
            id: entry.name,
            name: entry.name,
            description: "",
            descriptionTokens: 1,
            bodyTokens: 1,
            category: typeof meta.category === "string" && meta.category ? meta.category : "otros",
            license: typeof meta.license === "string" ? meta.license : "",
            origin: typeof meta.origin === "string" ? meta.origin : "",
            tip: typeof meta.tip === "string" ? meta.tip : "",
            broken: true,
            missingDescription: true,
          };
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
