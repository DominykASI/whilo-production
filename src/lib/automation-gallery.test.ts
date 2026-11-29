import { describe, expect, it } from "vitest";

import { en } from "@/locales";
import {
  AUTOMATION_GALLERY_CATEGORIES,
  AUTOMATION_TEMPLATES,
  automationTemplates,
  searchTemplates,
  templateRoutineInput,
  templateSchedule,
} from "./automation-gallery";
import { plainWhen } from "./automations";

describe("automation gallery catalog", () => {
  it("has unique ids and only known categories", () => {
    const ids = AUTOMATION_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const template of AUTOMATION_TEMPLATES) {
      expect(AUTOMATION_GALLERY_CATEGORIES).toContain(template.category);
      expect(template.prompt.trim().length).toBeGreaterThan(20);
      expect(Object.hasOwn(en, template.nameKey)).toBe(true);
      expect(Object.hasOwn(en, template.descKey)).toBe(true);
    }
  });

  it("covers every category with at least one automation", () => {
    for (const category of AUTOMATION_GALLERY_CATEGORIES) {
      expect(automationTemplates(category).length).toBeGreaterThan(0);
    }
    expect(automationTemplates().length).toBe(AUTOMATION_TEMPLATES.length);
  });

  it("builds a RoutineInput the routines API accepts", () => {
    for (const template of AUTOMATION_TEMPLATES) {
      const input = templateRoutineInput(template, "bot-1", "Name");
      expect(input.botId).toBe("bot-1");
      expect(input.name).toBe("Name");
      expect(input.prompt).toBe(template.prompt);
      expect(input.enabled).toBe(true);
      if (input.schedule.type === "daily") {
        expect(input.schedule.weekdays.length).toBeGreaterThan(0);
        expect(input.schedule.weekdays.every((day) => day >= 0 && day <= 6)).toBe(true);
      } else if (input.schedule.type === "interval") {
        expect(input.schedule.everyMinutes).toBeGreaterThanOrEqual(5);
        expect(input.schedule.everyMinutes).toBeLessThanOrEqual(1440);
        expect(input.schedule.anchorAt).toBeGreaterThan(0);
      } else {
        throw new Error(`unexpected schedule ${input.schedule.type}`);
      }
    }
  });

  it("reads each schedule as a plain when-line", () => {
    for (const template of AUTOMATION_TEMPLATES) {
      expect(plainWhen(templateSchedule(template)).length).toBeGreaterThan(0);
    }
  });

  it("searches by connector and category, and filters by category", () => {
    expect(searchTemplates("instagram").map((template) => template.id)).toContain("social-daily");
    expect(searchTemplates("slack", "operations").every((template) => template.category === "operations")).toBe(true);
    expect(searchTemplates("nomatch-")).toEqual([]);
  });
});
