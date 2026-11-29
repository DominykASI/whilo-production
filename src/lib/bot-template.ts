// One bot as a shareable template: the export request shape, the import-file read, and the
// suspicious-content scan a template file gets before anyone adds it.
import { t } from "./i18n";
import type { PackageDocument } from "../../shared/package-format";

export interface BotTemplateShareChoices {
  name?: string;
  description?: string;
  release?: string;
  notes?: string;
  includeNotes: boolean;
  includePicture?: boolean;
  picture?: string;
  dryRun?: boolean;
}

export function shareBotTemplateBody(botId: string, choices: BotTemplateShareChoices): Record<string, unknown> {
  const text = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);
  return {
    format: "package",
    version: 2,
    kind: "library",
    botId,
    name: text(choices.name),
    presetName: text(choices.name),
    presetDescription: text(choices.description),
    release: text(choices.release),
    notes: text(choices.notes),
    includeMemory: choices.includeNotes,
    ...(choices.includePicture !== false && choices.picture ? { presetAvatar: choices.picture } : {}),
    ...(choices.dryRun ? { dryRun: true } : {}),
  };
}

/** What the import preview card shows. Read tolerantly: the server re-validates on add. */
export interface TemplateFilePreview {
  name: string;
  tagline: string;
  summary: string;
  release: string;
  author: string;
  presetName?: string;
  presetDescription?: string;
  botName?: string;
  skills: string[];
  playbooks: string[];
  notes: number;
  hasPicture: boolean;
  agents: string[];
  presets: string[];
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function templateFilePreview(document: unknown): TemplateFilePreview | null {
  const root = asRecord(document);
  const pkg = asRecord(root?.package);
  if (!pkg) return null;
  const presets = Array.isArray(pkg.presets) ? pkg.presets.map(asRecord).filter((p): p is Record<string, unknown> => p !== null) : [];
  const agents = Array.isArray(pkg.agents) ? pkg.agents.map(asRecord).filter((a): a is Record<string, unknown> => a !== null) : [];
  if (!presets.length && !agents.length) return null;
  const preset = presets[0];
  const bot = preset ? asRecord(preset.bot) : undefined;
  const appearance = bot ? asRecord(bot.appearance) : undefined;
  const skills = asRecord(pkg.skills);
  const skillEntries = Array.isArray(skills?.entries) ? skills.entries : [];
  const skillNames = skillEntries.map((entry) => asText(asRecord(entry)?.name)).filter(Boolean);
  const presetSkills = Array.isArray(preset?.skills) ? preset.skills.map(asText).filter(Boolean) : [];
  const presetPlaybookKeys = Array.isArray(preset?.playbooks) ? preset.playbooks.map(asText).filter(Boolean) : [];
  const playbookDefs = Array.isArray(pkg.playbooks) ? pkg.playbooks.map(asRecord).filter((p): p is Record<string, unknown> => p !== null) : [];
  const playbookName = (key: string) => playbookDefs.find((entry) => asText(entry.key) === key);
  const playbooks = presetPlaybookKeys.length
    ? presetPlaybookKeys.map((key) => asText(playbookName(key)?.name) || key)
    : playbookDefs.map((entry) => asText(entry.name)).filter(Boolean);
  const seed = preset ? asRecord(preset.seed) : undefined;
  const memory = seed ? asRecord(seed.memory) : undefined;
  return {
    name: asText(pkg.name) || t("templateImport.untitled"),
    tagline: asText(pkg.tagline),
    summary: asText(pkg.summary),
    release: asText(pkg.release),
    author: asText(asRecord(pkg.author)?.name),
    ...(preset ? { presetName: asText(preset.name) || undefined } : {}),
    ...(preset && asText(preset.description) ? { presetDescription: asText(preset.description) } : {}),
    ...(bot && asText(bot.name) ? { botName: asText(bot.name) } : {}),
    skills: presetSkills.length ? presetSkills : skillNames,
    playbooks,
    notes: memory ? Object.keys(memory).length : 0,
    hasPicture: Boolean(appearance?.avatar),
    agents: agents.map((agent) => asText(agent.name)).filter(Boolean),
    presets: presets.map((entry) => asText(entry.name)).filter(Boolean),
  };
}

/** Reads a template file's text into a package document, or throws a readable reason. */
export function parseTemplateFile(raw: string): { document: PackageDocument; preview: TemplateFilePreview } {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(t("templateImport.notJson"));
  }
  const root = asRecord(value);
  if (asText(root?.format) !== "openmaus.package") throw new Error(t("templateImport.notPackage"));
  const preview = templateFilePreview(value);
  if (!preview) throw new Error(t("templateImport.empty"));
  // SAFETY: the server parses the document again on import; this cast only carries it through.
  return { document: value as PackageDocument, preview };
}

const SECRET_NAME = /api[_-]?key|secret|token|password|passwd|authorization|credential|private[_-]?key|access[_-]?key|client[_-]?secret/i;
const SECRET_VALUE = /\b(?:sk|pk|ghp|gho|ghu|ghs|ghr|xox[baprs]|AKIA|AIza|ya29|dop_v1|npm_|hf_)[-_][A-Za-z0-9_-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;

/** Field names in a template file that look like they carry a credential. Names only — never the values. */
export function templateSecretFindings(raw: string): string[] {
  const findings: string[] = [];
  const pair = /"([^"]{1,80})"\s*:\s*"((?:[^"\\]|\\.){0,4000})"/g;
  let match: RegExpExecArray | null;
  while ((match = pair.exec(raw)) !== null) {
    const [, key, value] = match;
    if (!key || value === undefined) continue;
    if (!SECRET_NAME.test(key) && !SECRET_VALUE.test(value)) continue;
    if (!findings.includes(key)) findings.push(key);
    if (findings.length >= 12) break;
  }
  return findings;
}
