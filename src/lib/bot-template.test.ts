import { describe, expect, it } from "vitest";

import { parseTemplateFile, shareBotTemplateBody, templateSecretFindings } from "./bot-template";

const document = {
  format: "openmaus.package",
  version: 2,
  package: {
    id: "sky",
    release: "1.0.0",
    name: "Sky template",
    tagline: "A support bot.",
    summary: "Shared from Whilo.",
    category: "Community",
    author: { name: "Mira" },
    license: "Unspecified",
    outcomes: ["Answer customers."],
    setupMinutes: 2,
    requirements: { apps: [], capabilities: [] },
    agents: [],
    presets: [{
      key: "sky",
      name: "Sky",
      description: "Kind support.",
      bot: { name: "Sky", title: "Support", appearance: { color: "blue", avatar: { mime: "image/png", data: "aGk=", crop: "circle" } } },
      skills: ["follow-up"],
      playbooks: ["qualify"],
      seed: { memory: { "MEMORY.md": "- Customers first.\n" } },
    }],
    playbooks: [{ key: "qualify", name: "Qualify a lead", summary: "Score leads.", triggers: ["new lead"], instructions: "Ask." }],
    skills: { version: 1, entries: [{ name: "follow-up", description: "follow-up steps.", instructions: "---\nname: follow-up\n---\n" }] },
  },
};

describe("shareBotTemplateBody", () => {
  it("asks for a library package of one bot", () => {
    expect(shareBotTemplateBody("b1", { name: " Sky ", includeNotes: true, picture: "data:image/png;base64,AA==" })).toEqual({
      format: "package", version: 2, kind: "library", botId: "b1",
      name: "Sky", presetName: "Sky", presetDescription: undefined, release: undefined, notes: undefined,
      includeMemory: true, presetAvatar: "data:image/png;base64,AA==",
    });
    expect(shareBotTemplateBody("b1", { includeNotes: false, dryRun: true, includePicture: false, picture: "data:x" })).not.toHaveProperty("presetAvatar");
    expect(shareBotTemplateBody("b1", { includeNotes: false, dryRun: true })).toHaveProperty("dryRun", true);
  });
});

describe("parseTemplateFile", () => {
  it("reads a preset template and previews what it carries", () => {
    const { document: parsed, preview } = parseTemplateFile(JSON.stringify(document));
    expect(parsed).toEqual(document);
    expect(preview).toMatchObject({
      name: "Sky template", release: "1.0.0", author: "Mira",
      presetName: "Sky", botName: "Sky", skills: ["follow-up"], playbooks: ["Qualify a lead"],
      notes: 1, hasPicture: true, agents: [], presets: ["Sky"],
    });
  });

  it("refuses files that are not Whilo packages", () => {
    expect(() => parseTemplateFile("not json")).toThrow();
    expect(() => parseTemplateFile(JSON.stringify({ format: "openmaus.team", version: 1 }))).toThrow();
    expect(() => parseTemplateFile(JSON.stringify({ format: "openmaus.package", version: 2, package: { agents: [], presets: [] } }))).toThrow();
  });
});

describe("templateSecretFindings", () => {
  it("names credential-looking fields without returning their values", () => {
    const raw = JSON.stringify({
      package: {
        presets: [{ bot: { description: "key is sk-abcdef1234567890 here" } }],
        skills: { entries: [{ name: "x", apiKey: "abc", nested: { client_secret: "zzz" } }] },
      },
    });
    const findings = templateSecretFindings(raw);
    expect(findings).toEqual(expect.arrayContaining(["apiKey", "client_secret"]));
    expect(findings.join(" ")).not.toContain("sk-abcdef");
    expect(findings.join(" ")).not.toContain("zzz");
  });

  it("ignores ordinary template text", () => {
    expect(templateSecretFindings(JSON.stringify(document))).toEqual([]);
  });
});
