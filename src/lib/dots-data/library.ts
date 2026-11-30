// The library surfaces for dots: the skills library (GET/POST/PATCH /api/skills-library*),
// the organization's package library (/api/org-library*), the community team catalog
// (/api/team-library/catalog) and the Drive document library (/api/drive via src/lib/drive).
import type { SkillsLibrarySkillWire, WireDriveDoc } from "../../../shared/wire.ts";
import type { OrgLibraryListing, OfferedOrgSkill } from "@/lib/org-library";
import type { TeamCatalog } from "@/lib/team-catalog";
import { driveDocsApi } from "@/lib/drive";
import { dotsApi, invalidShape, toDotsDataError } from "./errors";

/* Skills library — 404 "not enabled" surfaces as DotsDataError kind "not-found"/"unavailable"
 * depending on the install; the UI decides whether to hide the section. */

interface SkillsAnswer {
  skills?: unknown;
}

export async function fetchSkillsLibrary(): Promise<SkillsLibrarySkillWire[]> {
  const answer = await dotsApi<SkillsAnswer>("/api/skills-library");
  if (!Array.isArray(answer?.skills)) throw invalidShape("skills library");
  return answer.skills as SkillsLibrarySkillWire[];
}

export async function fetchSkillText(name: string): Promise<string> {
  const answer = await dotsApi<{ text?: unknown }>(`/api/skills-library/${encodeURIComponent(name)}`);
  if (typeof answer?.text !== "string") throw invalidShape("skill text");
  return answer.text;
}

export interface LibrarySkillPatch {
  enabled?: boolean;
  everyBot?: boolean;
}

export async function patchLibrarySkill(name: string, patch: LibrarySkillPatch): Promise<unknown> {
  return dotsApi(`/api/skills-library/${encodeURIComponent(name)}`, { method: "PATCH", body: JSON.stringify(patch) });
}

/** Imports a SKILL.md body into the library. */
export async function importLibrarySkill(text: string): Promise<unknown> {
  return dotsApi("/api/skills-library", { method: "POST", body: JSON.stringify({ text }) });
}

/** Replaces a bot's whole library assignment list (idempotent PUT). */
export async function assignBotSkills(botId: string, skills: string[]): Promise<{ assignedSkills: string[] }> {
  const answer = await dotsApi<{ assignedSkills?: unknown }>(
    `/api/bots/${encodeURIComponent(botId)}/skills-library`,
    { method: "PUT", body: JSON.stringify({ skills }) },
  );
  if (!Array.isArray(answer?.assignedSkills)) throw invalidShape("bot skills");
  return { assignedSkills: answer.assignedSkills as string[] };
}

/* Organization library */

export async function fetchOrgLibrary(): Promise<OrgLibraryListing> {
  const answer = await dotsApi<OrgLibraryListing>("/api/org-library");
  if (!answer || !Array.isArray(answer.packages)) throw invalidShape("organization library");
  return answer;
}

export interface OrgLibrarySkillsAnswer {
  organization: OrgLibraryListing["organization"];
  skills: OfferedOrgSkill[];
}

export async function fetchOrgLibrarySkills(botId?: string): Promise<OrgLibrarySkillsAnswer> {
  const suffix = botId ? `?botId=${encodeURIComponent(botId)}` : "";
  const answer = await dotsApi<OrgLibrarySkillsAnswer>(`/api/org-library/skills${suffix}`);
  if (!answer || !Array.isArray(answer.skills)) throw invalidShape("organization skills");
  return answer;
}

/* Community team catalog */

export async function fetchTeamLibraryCatalog(): Promise<TeamCatalog> {
  const answer = await dotsApi<TeamCatalog>("/api/team-library/catalog");
  if (!answer || !Array.isArray(answer.teams)) throw invalidShape("team library catalog");
  return answer;
}

/* Drive documents — delegates to the existing client so draft rules stay in one place. */

export interface DriveDocsAnswer {
  docs: WireDriveDoc[];
}

export async function fetchDriveDocs(): Promise<WireDriveDoc[]> {
  try {
    const answer = await driveDocsApi.list();
    if (!Array.isArray(answer?.docs)) throw invalidShape("drive docs");
    return answer.docs;
  } catch (error) {
    throw toDotsDataError(error);
  }
}
