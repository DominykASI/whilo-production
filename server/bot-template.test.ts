import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ExportablePackageSkill } from "./package-export.ts";
import type { BotRecord } from "./store.ts";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const skillText = (name: string, body = "Do it well.") => `---\nname: ${name}\ndescription: ${name} steps.\n---\n\n# ${name}\n\n${body}\n`;
let home: string;

async function installation() {
  home = mkdtempSync(join(tmpdir(), "whilo-bot-template-"));
  vi.resetModules();
  vi.stubEnv("HOME", home);
  vi.stubEnv("USERPROFILE", home);
  const { Store } = await import("./store.ts");
  const { RoutineManager } = await import("./routines.ts");
  const skills = await import("./skills.ts");
  const workspace = await import("./workspace.ts");
  const sections = await import("./section-context.ts");
  const presets = await import("./presets.ts");
  const importer = await import("./package-import.ts");
  const exporter = await import("./package-export.ts");
  const { parsePackageDocument } = await import("../shared/package-format.ts");
  const store = new Store(() => ({ instanceId: "claude", model: "default-model" }));
  const routines = new RoutineManager({
    file: join(home, "routines.json"),
    botState: (id) => (store.bot(id) && !store.bot(id)!.hidden ? "ready" : "missing"),
    goalState: (groupId, botId) => (store.group(groupId ?? "")?.memberIds.includes(botId) ? "ready" : "missing"),
    createTask: () => null,
    startTurn: async () => {},
  });
  const presetStore = presets.createPresetStore(join(home, "presets.json"));
  const mcp = { servers: {} as Record<string, unknown> };
  const deps = {
    store,
    routines,
    skills: { install: skills.installSkill, setEnabled: skills.setSkillEnabled, installOrg: skills.installOrgSkill },
    memory: { writeIndex: workspace.writeMemoryFile, writeTopic: workspace.writeMemoryTopic },
    mcp: { servers: () => mcp.servers, refusal: () => undefined, persist: (next: Record<string, unknown>) => { mcp.servers = next; } },
    sections: { writeBrief: (section: string, text: string) => void sections.writeSectionContext(section, text) },
    images: { save: () => "/api/attachments/fixture.png" },
    defaultSelection: () => ({ instanceId: "claude", model: "default-model" }),
    presets: presetStore,
  };
  const applyDeps = { store, skills: deps.skills, memory: deps.memory };
  return { store, presets, importer, exporter, parsePackageDocument, deps, presetStore, applyDeps, workspace, skills };
}

afterEach(() => {
  vi.unstubAllEnvs();
  if (home) rmSync(home, { recursive: true, force: true });
});

const bot = (overrides: Partial<BotRecord> = {}): BotRecord => ({
  id: "b1",
  threadId: "t1",
  name: "Sky",
  title: "Support",
  description: "Answers customers.",
  soul: "Be kind.\n",
  color: "blue",
  mascotExpression: "happy",
  notifications: true,
  unread: false,
  messages: [],
  modelSelection: { instanceId: "claude", model: "opus" },
  computer: "local",
  cwd: "/Users/me/secret",
  approvalMode: "full",
  alwaysAllow: ["Bash(*)"],
  mcpServers: ["crm"],
  composio: true,
  avatarCrop: "rounded",
  playbooks: [{
    key: "Qualify Lead!",
    name: "Qualify a lead",
    summary: "Score and route inbound leads.",
    triggers: ["new lead"],
    instructions: "Ask three questions, then score.",
  }],
  ...overrides,
} as BotRecord);

const packageSkill = (name: string): ExportablePackageSkill => ({
  name,
  description: `${name} steps.`,
  source: "https://github.com/acme/skills",
  instructions: skillText(name),
  enabled: true,
});

describe("presetFromBot", () => {
  it("keeps the persona allowlist and drops runtime state", async () => {
    const app = await installation();
    const built = app.presets.presetFromBot({
      bot: bot(),
      includeNotes: true,
      memory: [{ path: "MEMORY.md", text: "- Customers first.\n" }, { path: "memory/tone.md", text: "Warm.\n" }],
      skills: [packageSkill("follow-up")],
      playbooks: bot().playbooks,
      avatar: { mime: "image/png", data: PNG },
    });
    expect(built.skipped).toEqual([]);
    const preset = built.value!.preset;
    expect(preset.name).toBe("Sky");
    expect(preset.bot).toMatchObject({
      name: "Sky", title: "Support", description: "Answers customers.", soul: "Be kind.\n",
      appearance: { color: "blue", mascotExpression: "happy", avatar: { mime: "image/png", data: PNG, crop: "rounded" } },
    });
    expect(preset.skills).toEqual(["follow-up"]);
    expect(preset.seed?.memory).toEqual({ "MEMORY.md": "- Customers first.\n", "memory/tone.md": "Warm.\n" });
    expect(preset.playbooks).toHaveLength(1);
    expect(JSON.stringify(built.value)).not.toMatch(/opus|secret|full|Bash|crm|approvalMode|mcpServers/);
  }, 30000);

  it("skips playbooks that cannot travel and keys the rest safely", async () => {
    const app = await installation();
    const built = app.presets.presetFromBot({
      bot: bot({ name: "Sky & Co" }),
      includeNotes: false,
      memory: [],
      skills: [],
      playbooks: [
        { key: "Bad Key!", name: "Bad", summary: "", triggers: [], instructions: "" },
        { key: "ok", name: "Weekly report", summary: "Summarize.", triggers: ["monday"], instructions: "Write it." },
      ],
    });
    const preset = built.value!.preset;
    expect(preset.key).toBe("sky-co");
    expect(preset.playbooks).toHaveLength(1);
    expect(built.value!.playbooks).toEqual([expect.objectContaining({ key: "weekly-report", name: "Weekly report", triggers: ["monday"] })]);
    expect(built.skipped).toEqual([{ part: "presets[sky-co].playbooks[Bad]", reason: "files_not_shared" }]);
  }, 30000);
});

describe("bot template export → import round trip", () => {
  it("exports a library package whose preset installs skills, playbooks and notes", async () => {
    const app = await installation();
    const built = app.presets.presetFromBot({
      bot: bot({ soul: "Use password=Hunter2-Secret-99 for the portal.\n" }),
      includeNotes: true,
      memory: [{ path: "MEMORY.md", text: "- Customers first.\n" }],
      skills: [packageSkill("follow-up")],
      playbooks: bot().playbooks,
    });
    const exported = app.exporter.createLibraryPackageExport({ published: null, preset: built.value, authorName: "Mira" });
    expect(exported.redacted).toContain("presets[sky].bot.soul");
    expect(JSON.stringify(exported.document)).not.toContain("Hunter2-Secret-99");
    expect(exported.document.package.playbooks).toEqual([expect.objectContaining({ name: "Qualify a lead" })]);
    const pkg = exported.document.package;
    expect(pkg.presets![0]).toMatchObject({ key: "sky", name: "Sky", skills: ["follow-up"], playbooks: [expect.any(String)] });
    expect(() => app.parsePackageDocument(exported.document)).not.toThrow();

    const imported = app.importer.importPackageDocument(
      app.parsePackageDocument(JSON.parse(JSON.stringify(exported.document))),
      { trust: "file", mode: "add" },
      app.deps,
    );
    if (imported.alreadyAdded) throw new Error("unexpected");
    expect(imported.presets).toEqual([expect.objectContaining({ key: "sky", name: "Sky" })]);

    const created = app.store.createBot({ name: "Sky", modelSelection: { instanceId: "claude", model: "default-model" } });
    const resolved = app.presetStore.resolve(imported.presets![0]!.id)!;
    app.presets.applyPresetToBot(created.id, resolved, app.applyDeps);
    expect(app.skills.listSkills(created.id)).toEqual([expect.objectContaining({ name: "follow-up", enabled: false })]);
    expect(app.store.bot(created.id)!.playbooks).toEqual([expect.objectContaining({ name: "Qualify a lead" })]);
    expect(app.workspace.readMemoryFile(created.id).text).toBe("- Customers first.\n");
  }, 30000);
});
