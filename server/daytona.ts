// Daytona (daytona.io) REST API, mirroring the boat.ts surface the computer
// dispatch calls: management API https://app.daytona.io/api (OpenAPI
// https://www.daytona.io/docs/openapi.json) and the per-sandbox toolbox API
// https://proxy.app.daytona.io/toolbox/{sandboxId}
// (https://www.daytona.io/docs/toolbox-openapi.json). Probed against those
// schemas 2026-11: states are creating/starting/started/stopping/stopped/
// paused/archived/destroyed/error; exec is POST {toolbox}/process/execute
// {command, timeout?} answering {exitCode?, result}; the desktop is Xvfb +
// x11vnc + noVNC started through POST {toolbox}/computeruse/start, screenshotted
// through GET {toolbox}/computeruse/screenshot, and watched through a signed
// preview URL on port 6080.
import { createHash } from "node:crypto";

import { isolatedRemoteCommand } from "./boat.ts";
import { DATA_DIR, type AppConfig } from "./config.ts";
import { loadEnvironmentId } from "./environment.ts";
import type { ManagedBoatInventory, ManagedBoatInventoryInstance, ManagedBoatOwner } from "./boat.ts";

const DAYTONA_API = process.env.WHILO_DAYTONA_API?.trim() || "https://app.daytona.io/api";
const DAYTONA_TOOLBOX = process.env.WHILO_DAYTONA_TOOLBOX?.trim() || "https://proxy.app.daytona.io/toolbox";
/** noVNC inside the sandbox, started by the computer-use stack (mastra defaults to the same port). */
const NOVNC_PORT = 6080;
const DEFAULT_DAYTONA_SNAPSHOT = "daytona-small";
/** Snapshot per Cloud plan tier; Daytona's org ceiling is daytona-large (4 vCPU / 8 GiB / 10 GiB). */
const DAYTONA_SNAPSHOT_BY_TIER: Record<string, string> = {
  starter: "daytona-small",
  personal: "daytona-medium",
  pro: "daytona-large",
  max: "daytona-large",
  team: "daytona-large",
  business: "daytona-large",
};
export function daytonaSnapshotForTier(tier: string | undefined): string {
  return (tier && DAYTONA_SNAPSHOT_BY_TIER[tier]) || DEFAULT_DAYTONA_SNAPSHOT;
}
/** Wall-clock minutes a sandbox may live unused before Daytona stops it; 0 leaves stopping to Whilo's idle timer. */
const DAYTONA_AUTO_STOP_MINUTES = 0;

const READY = new Set(["started"]);
export const SLEEPING_DAYTONA_STATES = new Set(["stopped", "paused", "archived", "stopping"]);
/** Never usable again; a destroyed or errored sandbox is replaced, not woken. */
const TERMINAL = new Set(["destroyed", "destroying", "error", "build_failed"]);
const DAYTONA_STATES = new Set([
  "creating", "restoring", "destroyed", "destroying", "started", "stopped", "starting", "stopping", "error",
  "build_failed", "pending_build", "building_snapshot", "unknown", "pulling_snapshot", "archived", "archiving",
  "resizing", "snapshotting", "forking", "pausing", "paused", "resuming",
]);

let scopedDaytonaPrefixCache: string | null = null;

/** Call only after startup has migrated the data dir and taken its writer lease. */
function scopedDaytonaPrefix(): string {
  if (scopedDaytonaPrefixCache) return scopedDaytonaPrefixCache;
  const scope = createHash("sha256")
    .update(loadEnvironmentId(DATA_DIR))
    .digest("hex")
    .slice(0, 12);
  scopedDaytonaPrefixCache = `ogd-${scope}-`;
  return scopedDaytonaPrefixCache;
}

export type DaytonaTurnLifecycleAction = "attach" | "provision" | "wake";

export function daytonaTurnLifecycleAction(state: string | null): DaytonaTurnLifecycleAction {
  if (state && READY.has(state)) return "attach";
  return state ? "wake" : "provision";
}

function daytonaToken(cfg: AppConfig): string | undefined {
  const token = cfg.daytona?.token?.trim();
  return token || undefined;
}

export function daytonaConfigured(cfg: AppConfig): boolean {
  return Boolean(daytonaToken(cfg));
}

/** Configured-or-not for Settings, never the token. */
export function describeDaytonaAccount(cfg: AppConfig): { configured: boolean } {
  return { configured: daytonaConfigured(cfg) };
}

export function daytonaFetch(cfg: AppConfig, path: string, opts: RequestInit = {}) {
  return fetch(`${DAYTONA_API}${path}`, {
    ...opts,
    headers: {
      authorization: `Bearer ${daytonaToken(cfg)}`,
      "content-type": "application/json",
      ...opts.headers,
    },
  });
}

async function daytonaJson(cfg: AppConfig, path: string, opts: RequestInit = {}) {
  const res = await daytonaFetch(cfg, path, opts);
  const body: any = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body };
}

/** The toolbox URL a sandbox reports, falling back to Daytona Cloud's proxy. */
function toolboxBase(sandbox: any): string {
  const reported = typeof sandbox?.toolboxProxyUrl === "string" ? sandbox.toolboxProxyUrl.trim() : "";
  return reported || DAYTONA_TOOLBOX;
}

export async function daytonaToolbox(
  cfg: AppConfig,
  sandbox: any,
  path: string,
  opts: RequestInit = {},
) {
  const id = typeof sandbox === "string" ? sandbox : sandbox?.id;
  if (typeof id !== "string" || !id) throw new Error("the Daytona sandbox has no id");
  const base = typeof sandbox === "string" ? DAYTONA_TOOLBOX : toolboxBase(sandbox);
  return fetch(`${base}/${id}${path}`, {
    ...opts,
    headers: {
      authorization: `Bearer ${daytonaToken(cfg)}`,
      "content-type": "application/json",
      ...opts.headers,
    },
  });
}

export async function daytonaToolboxJson(cfg: AppConfig, sandbox: any, path: string, opts: RequestInit = {}) {
  const res = await daytonaToolbox(cfg, sandbox, path, opts);
  const body: any = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body };
}

function daytonaBotNameParts(botId: string): { prefix: string; hash: string } {
  const prefix = botId.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, "") || "bot";
  const hash = createHash("sha256").update(botId).digest("hex").slice(0, 6);
  return { prefix, hash };
}

export async function daytonaNameFor(botId: string) {
  const { prefix, hash } = daytonaBotNameParts(botId);
  return `${scopedDaytonaPrefix()}${prefix}-${hash}`;
}

export async function daytonaNameMatchesBot(botId: string, name: string): Promise<boolean> {
  return name === await daytonaNameFor(botId);
}

function safeDaytonaState(value: unknown): string {
  if (typeof value !== "string") return "unknown";
  const state = value.toLowerCase();
  return DAYTONA_STATES.has(state) ? state : "unknown";
}

function daytonaErrorMessage(status: number, what: string, body?: any): string {
  const theirs = typeof body?.message === "string" ? body.message.trim() : "";
  if (status === 401 || status === 403) {
    return "daytona.io rejected the Daytona API key — paste a current one in Settings → API keys";
  }
  if (status === 429) {
    return theirs || "daytona.io is rate-limiting this account — wait a minute and try again";
  }
  return theirs ? `${what} failed: ${theirs}` : `${what} failed (${status})`;
}

export function daytonaRefusal(status: number, what: string, body?: any): Error & { daytonaStatus: number } {
  return Object.assign(new Error(daytonaErrorMessage(status, what, body)), { daytonaStatus: status });
}

/** A read that fails on the network or times out is sent once more; any answer, even an error status, is final. */
function daytonaRead(cfg: AppConfig, path: string) {
  const read = () => daytonaJson(cfg, path, { signal: AbortSignal.timeout(20_000) });
  return read().catch(async () => { await new Promise((resolve) => setTimeout(resolve, 1_000)); return read(); });
}

const sandboxIdCache = new Map<string, string>();

function forgetSandboxId(sandboxId: string): void {
  for (const [botId, cachedId] of sandboxIdCache) {
    if (cachedId === sandboxId) sandboxIdCache.delete(botId);
  }
}

/** Sandboxes named for this bot that are not terminal, newest id first; LIST is eventually consistent, so callers re-GET before trusting absence. */
async function findNamedDaytona(cfg: AppConfig, botId: string): Promise<any | null> {
  const name = await daytonaNameFor(botId);
  const listed = await daytonaRead(cfg, `/sandbox?name=${encodeURIComponent(name)}&limit=10`);
  if (!listed.ok || !Array.isArray(listed.body?.items)) {
    throw Object.assign(
      new Error(daytonaErrorMessage(listed.status, "daytona list", listed.body)),
      { status: listed.status === 401 || listed.status === 403 ? 503 : listed.status, transient: listed.status >= 500 },
    );
  }
  const matches = listed.body.items.filter((candidate: any) => candidate?.name === name && !TERMINAL.has(candidate?.state));
  if (matches.length > 1) {
    throw Object.assign(new Error("daytona.io returned conflicting cloud computers for one bot — repair them in daytona.io before continuing"), { status: 503 });
  }
  const found = matches[0] ?? null;
  if (found && typeof found.id !== "string") {
    throw Object.assign(new Error("daytona.io returned an invalid cloud computer identity"), { status: 503 });
  }
  return found;
}

export async function findDaytona(cfg: AppConfig, botId: string) {
  if (!daytonaConfigured(cfg)) return null;
  const cachedId = sandboxIdCache.get(botId);
  if (cachedId) {
    let direct: Awaited<ReturnType<typeof daytonaJson>> | null = null;
    try {
      direct = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(cachedId)}`, { signal: AbortSignal.timeout(20_000) });
    } catch {
    }
    const directSandbox = direct?.body;
    if (direct?.ok && directSandbox?.id === cachedId && !TERMINAL.has(directSandbox.state)) return directSandbox;
    if (direct?.ok && directSandbox?.id !== cachedId) {
      throw Object.assign(new Error("daytona.io returned an invalid cloud computer identity"), { status: 503 });
    }
    sandboxIdCache.delete(botId);
  }
  const found = await findNamedDaytona(cfg, botId);
  if (found) sandboxIdCache.set(botId, found.id);
  return found;
}

async function waitReady(cfg: AppConfig, sandboxId: string, budgetMs = 90_000) {
  const deadline = Date.now() + budgetMs;
  const untilDeadline = () => AbortSignal.timeout(Math.max(1, deadline - Date.now()));
  const outOfTime = (error: unknown) => error instanceof Error && error.name === "TimeoutError";
  let resumeFailure: Error | null = null;
  try {
    while (Date.now() < deadline) {
      const { body } = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(sandboxId)}`, { signal: untilDeadline() });
      const state = typeof body?.state === "string" ? body.state : null;
      if (state && READY.has(state)) return body;
      if (state && TERMINAL.has(state)) return null;
      // A stopped Daytona sandbox resumes only through POST /start; transient states keep polling.
      if (state && SLEEPING_DAYTONA_STATES.has(state)) {
        const resumed = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(sandboxId)}/start`, { method: "POST", signal: untilDeadline() });
        if (resumed.ok) resumeFailure = null;
        else if (resumed.status !== 409) {
          const refusal = daytonaRefusal(resumed.status, "waking the cloud computer", resumed.body);
          if (resumed.status < 500) throw refusal;
          resumeFailure = refusal;
        }
      }
      await new Promise((r) => setTimeout(r, Math.min(2_500, Math.max(0, deadline - Date.now()))));
    }
  } catch (error) {
    if (!outOfTime(error)) throw error;
  }
  if (resumeFailure) throw resumeFailure;
  return null;
}

export async function readyDaytona(cfg: AppConfig, botId: string, budgetMs = 60_000) {
  const sandbox = await findDaytona(cfg, botId);
  if (!sandbox) return null;
  if (READY.has(sandbox.state)) return sandbox;
  if (TERMINAL.has(sandbox.state)) return null;
  return waitReady(cfg, sandbox.id, budgetMs);
}

/** The toolbox answers only for a running sandbox; a start that lands mid-create is retried by the caller's next call. */
async function ensureComputerUse(cfg: AppConfig, sandbox: any): Promise<void> {
  const started = await daytonaToolboxJson(cfg, sandbox, "/computeruse/start", { method: "POST" });
  if (!started.ok) {
    throw daytonaRefusal(started.status, "starting the cloud computer's desktop", started.body);
  }
}

const desktopStarted = new Set<string>();

/** Starts the sandbox's computer-use desktop once per sandbox id; sleep and delete clear the mark. A failed start is
 * not remembered, so the next desktop call tries again. */
export async function ensureDaytonaDesktop(cfg: AppConfig, sandboxId: string): Promise<void> {
  if (desktopStarted.has(sandboxId)) return;
  const started = await daytonaToolboxJson(cfg, sandboxId, "/computeruse/start", { method: "POST" });
  if (!started.ok) throw daytonaRefusal(started.status, "starting the cloud computer's desktop", started.body);
  desktopStarted.add(sandboxId);
}

function forgetDaytonaDesktop(sandboxId: string): void {
  desktopStarted.delete(sandboxId);
}

/** A signed preview URL carries its own credential, so it works in a plain browser iframe. */
async function mintDesktopUrl(cfg: AppConfig, sandbox: any): Promise<string | null> {
  try {
    const signed = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(sandbox.id)}/ports/${NOVNC_PORT}/signed-preview-url`);
    const url = typeof signed.body?.url === "string" ? signed.body.url : "";
    if (signed.ok && url) return url;
    const plain = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(sandbox.id)}/ports/${NOVNC_PORT}/preview-url`);
    const plainUrl = typeof plain.body?.url === "string" ? plain.body.url : "";
    const token = typeof plain.body?.token === "string" ? plain.body.token : "";
    if (plain.ok && plainUrl) return token ? `${plainUrl}${plainUrl.includes("?") ? "&" : "?"}daytona_token=${encodeURIComponent(token)}` : plainUrl;
  } catch {
  }
  return null;
}

/** The computer panel reads Boat's state vocabulary; Daytona's "started"/"paused" map onto it, everything else passes through. */
export function daytonaPanelState(state: string | null): string | null {
  if (state === "started") return "running";
  if (state === "paused") return "stopped";
  return state;
}

export async function daytonaStatus(cfg: AppConfig, botId: string) {
  if (!daytonaConfigured(cfg)) return { configured: false, box: null };
  const sandbox = await findDaytona(cfg, botId);
  return {
    configured: true,
    box: sandbox ? { boxId: sandbox.id, state: safeDaytonaState(sandbox.state), desktopAvailable: null } : null,
  };
}

export async function provisionDaytona(cfg: AppConfig, botId: string, _botName: string, snapshot: string = DEFAULT_DAYTONA_SNAPSHOT) {
  if (!daytonaConfigured(cfg)) {
    throw new Error("Daytona is not configured — add its API key in Settings → API keys");
  }
  const machineName = await daytonaNameFor(botId);
  let sandbox = await findDaytona(cfg, botId);
  let created = false;
  if (!sandbox) {
    const createRes = await daytonaJson(cfg, "/sandbox", {
      method: "POST",
      body: JSON.stringify({
        name: machineName,
        snapshot,
        labels: { whilo: "1", "whilo.bot": botId },
        autoStopInterval: DAYTONA_AUTO_STOP_MINUTES,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    sandbox = createRes.body;
    if (!createRes.ok || typeof sandbox?.id !== "string" || !sandbox.id) {
      throw daytonaRefusal(createRes.status, "daytona create", createRes.body);
    }
    created = true;
    sandboxIdCache.set(botId, sandbox.id);
  }
  const ready = await waitReady(cfg, sandbox.id);
  if (!ready) throw new Error("the cloud computer did not become ready within 90s — retry in a minute");
  try {
    await ensureComputerUse(cfg, ready);
  } catch {
    // The desktop can also be started lazily at join; a sandbox without it still works for exec.
  }
  const joinUrl = await mintDesktopUrl(cfg, ready);
  return { boxId: ready.id, machineName, reused: !created, state: ready.state ?? null, joinUrl };
}

export async function joinDaytona(cfg: AppConfig, botId: string) {
  const sandbox = await findDaytona(cfg, botId);
  if (!sandbox) throw new Error("no computer yet — provision it first");
  const ready = await waitReady(cfg, sandbox.id);
  if (!ready) throw new Error("the cloud computer did not wake in time — try again");
  await ensureComputerUse(cfg, ready).catch(() => null);
  return { joinUrl: await mintDesktopUrl(cfg, ready), state: ready.state ?? null };
}

/** The only join path allowed while a bot turn is active: no lifecycle change. */
export async function joinReadyDaytona(cfg: AppConfig, botId: string) {
  const sandbox = await findDaytona(cfg, botId);
  if (!sandbox) throw Object.assign(new Error("no computer yet — provision it first"), { status: 409 });
  if (!READY.has(sandbox.state)) {
    throw Object.assign(
      new Error("the cloud computer is sleeping or starting — interrupt the bot before waking it"),
      { status: 409 },
    );
  }
  await ensureComputerUse(cfg, sandbox).catch(() => null);
  return { joinUrl: await mintDesktopUrl(cfg, sandbox), state: sandbox.state ?? null };
}

export async function sleepDaytona(cfg: AppConfig, botId: string) {
  const sandbox = await findDaytona(cfg, botId);
  if (!sandbox) throw new Error("no computer for this bot");
  await daytonaToolbox(cfg, sandbox, "/computeruse/stop", { method: "POST" }).catch(() => null);
  const stopped = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(sandbox.id)}/stop`, { method: "POST" });
  if (!stopped.ok) {
    throw Object.assign(new Error(daytonaErrorMessage(stopped.status, "daytona sleep", stopped.body)), { status: stopped.status });
  }
  forgetSandboxId(sandbox.id);
  forgetDaytonaDesktop(sandbox.id);
  return { ok: true };
}

/** Runs a shell command on the sandbox through the toolbox; `result` carries the command's combined output. */
export async function runDaytonaCommand(
  cfg: AppConfig,
  sandbox: any,
  command: string,
  { timeoutMs = 120_000, signal }: { timeoutMs?: number; signal?: AbortSignal } = {},
) {
  const timeoutSeconds = Math.max(1, Math.min(3_600, Math.ceil(timeoutMs / 1_000)));
  const out = await daytonaToolboxJson(cfg, sandbox, "/process/execute", {
    method: "POST",
    body: JSON.stringify({ command, timeout: timeoutSeconds }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs + 15_000)]) : AbortSignal.timeout(timeoutMs + 15_000),
  });
  const body = out.body;
  const exitCode = typeof body?.exitCode === "number" ? body.exitCode : out.ok ? 0 : null;
  const result = typeof body?.result === "string" ? body.result : "";
  return {
    ok: out.ok && exitCode === 0,
    exitCode,
    stdout: result,
    stderr: "",
    ...(out.status === 408 ? { timedOut: true as const } : {}),
  };
}

export const MAX_REMOTE_COMMAND_LENGTH = 4_000;

export async function execOnDaytona(cfg: AppConfig, botId: string, command: string) {
  if (command.length > MAX_REMOTE_COMMAND_LENGTH) {
    throw new RangeError(`command is too long (maximum ${MAX_REMOTE_COMMAND_LENGTH} characters)`);
  }
  const sandbox = await findDaytona(cfg, botId);
  if (!sandbox) throw new Error("no computer for this bot yet");
  const ready = await waitReady(cfg, sandbox.id, 60_000);
  if (!ready) throw new Error("the cloud computer did not wake");
  const out = await runDaytonaCommand(cfg, ready, isolatedRemoteCommand(command));
  return { exitCode: out.exitCode, stdout: out.stdout.slice(-4_000), stderr: out.stderr.slice(-2_000) };
}

const daytonaSandboxCache = new Map<string, any>();

async function daytonaSandboxFor(cfg: AppConfig, botId: string, knownSandboxId?: string) {
  if (knownSandboxId) {
    const cached = daytonaSandboxCache.get(knownSandboxId);
    if (cached) return cached;
    const { body } = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(knownSandboxId)}`);
    if (body?.id) {
      daytonaSandboxCache.set(knownSandboxId, body);
      return body;
    }
  }
  const found = await findDaytona(cfg, botId);
  if (!found) throw new Error("no computer for this bot yet");
  if (!READY.has(found.state)) throw new Error(`the cloud computer is ${safeDaytonaState(found.state)}`);
  daytonaSandboxCache.set(found.id, found);
  return found;
}

/** The computer-use screenshot answers base64 PNG; `nativeSize` is accepted for signature parity (the API has no resize). */
export async function screenshotDaytona(
  cfg: AppConfig,
  botId: string,
  knownSandboxId?: string,
  options?: { signal?: AbortSignal; nativeSize?: boolean },
) {
  const sandbox = await daytonaSandboxFor(cfg, botId, knownSandboxId);
  await ensureDaytonaDesktop(cfg, sandbox.id).catch(() => null);
  const shot = await daytonaToolboxJson(cfg, sandbox, "/computeruse/screenshot", { signal: options?.signal });
  const data = typeof shot.body?.screenshot === "string" ? shot.body.screenshot : "";
  if (!shot.ok || !data) {
    throw Object.assign(
      new Error(daytonaErrorMessage(shot.status, "the cloud computer's screenshot", shot.body)),
      { status: shot.status },
    );
  }
  return { png: data, format: "png" };
}

/** The sandbox record `sandboxId` names, only while it can answer the toolbox; cached per id like `daytonaSandboxFor`. */
export async function daytonaRunningSandbox(cfg: AppConfig, sandboxId: string) {
  const cached = daytonaSandboxCache.get(sandboxId);
  if (cached && READY.has(cached.state)) return cached;
  const { body } = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(sandboxId)}`, { signal: AbortSignal.timeout(20_000) });
  if (!body?.id || body.id !== sandboxId) {
    throw Object.assign(new Error("daytona.io returned an invalid cloud computer identity"), { status: 503 });
  }
  if (TERMINAL.has(body.state)) {
    throw Object.assign(new Error("the cloud computer is gone — provision it again"), { status: 409 });
  }
  if (!READY.has(body.state)) {
    throw Object.assign(new Error(`the cloud computer is ${safeDaytonaState(body.state)} — it is not ready`), { status: 409 });
  }
  daytonaSandboxCache.set(sandboxId, body);
  return body;
}

/** One computer-use toolbox call on the sandbox `sandboxId` names; the desktop stack starts lazily on first use. */
export async function daytonaComputerUse(
  cfg: AppConfig,
  sandboxId: string,
  path: string,
  opts: RequestInit = {},
) {
  const sandbox = await daytonaRunningSandbox(cfg, sandboxId);
  await ensureDaytonaDesktop(cfg, sandbox.id).catch(() => null);
  return daytonaToolboxJson(cfg, sandbox, path, opts);
}

/** `runDaytonaCommand` for callers that know the sandbox id rather than the bot id; the command is isolated like every remote shell call. */
export async function runDaytonaCommandOn(
  cfg: AppConfig,
  sandboxId: string,
  command: string,
  opts: { timeoutMs?: number; signal?: AbortSignal } = {},
) {
  const sandbox = await daytonaRunningSandbox(cfg, sandboxId);
  return runDaytonaCommand(cfg, sandbox, isolatedRemoteCommand(command), opts);
}

/** Inventory shaped like boat's so Settings and the idle timer read one contract; only name/id/state/labels cross. */
export async function listManagedDaytonas(
  cfg: AppConfig,
  owners: ManagedBoatOwner[],
): Promise<ManagedBoatInventory> {
  if (!daytonaConfigured(cfg)) {
    return { configured: false, available: false, problem: null, instances: [] };
  }
  const listed = await daytonaRead(cfg, "/sandbox?limit=200");
  if (!listed.ok || !Array.isArray(listed.body?.items)) {
    const credentialRejected = listed.status === 401 || listed.status === 403;
    return {
      configured: true,
      available: false,
      credentialRejected,
      problem: daytonaErrorMessage(listed.status, "daytona list", listed.body),
      instances: [],
    };
  }
  const namedOwners = await Promise.all(owners.map(async (owner) => ({
    currentName: await daytonaNameFor(owner.botId),
    owner,
  })));
  const ownerByName = new Map(namedOwners.map(({ currentName, owner }) => [currentName, owner] as const));
  const scopedPrefix = scopedDaytonaPrefix();
  const instances: ManagedBoatInventoryInstance[] = [];
  const seenIds = new Set<string>();
  for (const candidate of listed.body.items) {
    if (!candidate || typeof candidate !== "object") continue;
    const sandboxId = typeof candidate.id === "string" ? candidate.id : "";
    const name = typeof candidate.name === "string" ? candidate.name : "";
    if (!name.startsWith(scopedPrefix)) continue;
    const owner = ownerByName.get(name) ?? null;
    if (seenIds.has(sandboxId)) {
      return { configured: true, available: false, problem: "daytona.io returned a conflicting cloud computer id — refresh or repair it in daytona.io", instances: [] };
    }
    seenIds.add(sandboxId);
    instances.push({
      boxId: sandboxId,
      name,
      state: safeDaytonaState(candidate.state),
      ownerBotId: owner?.botId ?? null,
      ownerName: owner?.name ?? null,
      orphaned: owner === null,
      inUse: owner?.inUse ?? false,
    });
  }
  instances.sort((a, b) => {
    if (a.orphaned !== b.orphaned) return a.orphaned ? 1 : -1;
    return (a.ownerName ?? a.name).localeCompare(b.ownerName ?? b.name);
  });
  return { configured: true, available: true, problem: null, instances };
}

async function revalidateManagedDaytona(
  cfg: AppConfig,
  owners: ManagedBoatOwner[],
  sandboxId: string,
): Promise<ManagedBoatInventoryInstance> {
  const inventory = await listManagedDaytonas(cfg, owners);
  if (!inventory.available) {
    const error = new Error(inventory.problem ?? "Daytona computer inventory is unavailable") as Error & { status: number };
    error.status = inventory.configured ? 503 : 409;
    throw error;
  }
  const instance = inventory.instances.find((candidate) => candidate.boxId === sandboxId);
  if (!instance) {
    throw Object.assign(new Error("that Daytona-managed cloud computer no longer exists"), { status: 404 });
  }
  return instance;
}

export async function sleepManagedDaytona(
  cfg: AppConfig,
  owners: ManagedBoatOwner[],
  sandboxId: string,
) {
  const instance = await revalidateManagedDaytona(cfg, owners, sandboxId);
  if (instance.inUse) {
    throw Object.assign(new Error("this cloud computer is in use — stop its bot's work first"), { status: 409 });
  }
  if (!SLEEPING_DAYTONA_STATES.has(instance.state) && !READY.has(instance.state)) {
    throw Object.assign(new Error(`this cloud computer cannot sleep while it is ${instance.state}`), { status: 409 });
  }
  if (!SLEEPING_DAYTONA_STATES.has(instance.state)) {
    const { body } = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(instance.boxId)}`, {});
    if (body?.id) await daytonaToolbox(cfg, body, "/computeruse/stop", { method: "POST" }).catch(() => null);
    const stopped = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(instance.boxId)}/stop`, { method: "POST" });
    if (!stopped.ok) {
      throw Object.assign(new Error(daytonaErrorMessage(stopped.status, "daytona sleep", stopped.body)), { status: stopped.status });
    }
  }
  forgetSandboxId(instance.boxId);
  forgetDaytonaDesktop(instance.boxId);
  return { ok: true };
}

/** The caller must echo the freshly listed name as well as the id. */
export async function deleteManagedDaytona(
  cfg: AppConfig,
  owners: ManagedBoatOwner[],
  sandboxId: string,
  confirmName: string,
) {
  const instance = await revalidateManagedDaytona(cfg, owners, sandboxId);
  if (instance.inUse) {
    throw Object.assign(new Error("this cloud computer is in use — stop its bot's work first"), { status: 409 });
  }
  if (confirmName !== instance.name) {
    throw Object.assign(new Error("cloud computer confirmation no longer matches — refresh and try again"), { status: 409 });
  }
  const removed = await daytonaJson(cfg, `/sandbox/${encodeURIComponent(instance.boxId)}`, { method: "DELETE" });
  if (!removed.ok && removed.status !== 404) {
    throw Object.assign(new Error(daytonaErrorMessage(removed.status, "daytona delete", removed.body)), { status: removed.status });
  }
  forgetSandboxId(instance.boxId);
  forgetDaytonaDesktop(instance.boxId);
  sandboxIdCache.forEach((id, botId) => { if (id === instance.boxId) sandboxIdCache.delete(botId); });
  return { ok: true };
}

export async function verifyDaytonaToken(token: string): Promise<{ ok: true } | { ok: false; message: string; rejected?: true }> {
  try {
    const res = await fetch(`${DAYTONA_API}/sandbox?limit=1`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return { ok: true };
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false, rejected: true,
        message: "daytona.io rejected that key — it may have been revoked or expired. Copy a fresh one from your daytona.io account (an org or session token won't work here).",
      };
    }
    return { ok: false, message: `daytona.io returned ${res.status} for that token — try again in a moment.` };
  } catch {
    return { ok: false, message: "Couldn't reach daytona.io to check that token — check your connection and retry." };
  }
}
