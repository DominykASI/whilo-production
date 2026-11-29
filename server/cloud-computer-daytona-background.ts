// Daytona toolbox process sessions (toolbox-openapi.json): POST /process/session creates a shell, POST
// /process/session/{id}/exec {command, runAsync:true} answers a cmdId at once, GET .../command/{cmdId} answers the
// Command {id, command, exitCode?} and GET .../command/{cmdId}/logs answers separated stdout/stderr. A cmdId means
// something only inside its session on its sandbox, so the process_id names the computer it was started on, like Boat's.
import { createHash, randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { isolatedRemoteCommand } from "./boat.ts";
import { daytonaToolboxJson } from "./daytona.ts";
import type { CloudComputerResult } from "./cloud-computer-tools.ts";
import type { AppConfig } from "./config.ts";

const PROCESS_ID = /^bg-([1-9][0-9]{0,15})-([0-9a-f]{8})$/;
export const PROCESS_ID_PATTERN = PROCESS_ID.source;
export const STATUS_WAIT_MAX_SECONDS = 60;
export const STDOUT_TAIL_CHARS = 4_000;
export const STDERR_TAIL_CHARS = 2_000;
const POLL_MS = 2_000;
/** Bounds what a forgotten background server can cost: Daytona bills while a sandbox is on. */
export const BACKGROUND_KEEPS_AWAKE_MS = 2 * 60 * 60_000;
const MAX_TRACKED_PER_COMPUTER = 20;
const AWAKE_CHECK_MS = 20_000;

const CHECK_BEFORE_RERUN = "Check before starting it again, for example with exec `pgrep -af '<part of the command>'` or by looking at the files it writes";
export const EXEC_LATE = "The command did not finish within this call's time limit. It may still be running on the cloud computer, so do not run it "
  + `again blindly: a second copy can collide with the first, for example by reading its half-written files. ${CHECK_BEFORE_RERUN}. `
  + "Start a command that may run long (downloads, installs, builds, data jobs) with background: true, then follow it with exec_status.";
const START_LATE = `The cloud computer did not confirm the start in time. The command may have started. ${CHECK_BEFORE_RERUN}.`;
const STATUS_LATE = "The cloud computer did not answer in time. Nothing was changed; call exec_status again.";
const OTHER_COMPUTER = "That process_id is not from this cloud computer. Use the process_id that exec with background: true returned on this computer.";
const UNKNOWN_PROCESS = "This cloud computer has no background command with that process_id; it may have restarted since. "
  + "Look at the files the command writes to see how far it got.";
const LOST = "The cloud computer restarted or lost track of this command, so its exit code may be unknown. Look at the files it writes to see how far it got.";
const CUT = "Only the end of the output is shown. Write long output to a file and read the part you need with exec.";

const text = (value: string, isError = false): CloudComputerResult => ({ ...(isError ? { isError } : {}), content: [{ type: "text", text: value }] });

/** Security: a process_id names the computer it was started on, so one read through another computer is refused rather
 * than answered with whatever process holds that number there. */
const computerTag = (sandboxId: string) => createHash("sha256").update(sandboxId).digest("hex").slice(0, 8);
export const processIdOn = (sandboxId: string, processId: number) => `bg-${processId}-${computerTag(sandboxId)}`;

function processIdFrom(sandboxId: string, value: string): number | null {
  const match = PROCESS_ID.exec(value);
  const processId = Number(match?.[1]);
  return match && match[2] === computerTag(sandboxId) && Number.isSafeInteger(processId) ? processId : null;
}

/** Never starts on a lone low surrogate: half a character is an invalid string some providers reject. */
function tail(value: unknown, chars: number): { text: string; cut: boolean } {
  const whole = typeof value === "string" ? value : "";
  if (whole.length <= chars) return { text: whole, cut: false };
  const kept = whole.slice(-chars);
  const first = kept.charCodeAt(0);
  return { text: first >= 0xdc00 && first <= 0xdfff ? kept.slice(1) : kept, cut: true };
}

interface DaytonaJob {
  sandboxId: string;
  sessionId: string;
  cmdId: string;
  at: number;
}
/** processId (the numeric part) → job, per sandbox id. In-memory like Boat's tracker: a restart forgets them. */
const jobs = new Map<string, DaytonaJob>();
const jobsBySandbox = new Map<string, Set<string>>();
let nextProcessId = 1;

function track(sandboxId: string, job: DaytonaJob): number {
  const processId = nextProcessId++;
  jobs.set(String(processId), job);
  const mine = jobsBySandbox.get(sandboxId) ?? new Set<string>();
  mine.add(String(processId));
  while (mine.size > MAX_TRACKED_PER_COMPUTER) {
    const oldest = mine.values().next().value;
    if (oldest === undefined) break;
    mine.delete(oldest);
    jobs.delete(oldest);
  }
  jobsBySandbox.set(sandboxId, mine);
  return processId;
}

function untrack(sandboxId: string, processId: number): void {
  const key = String(processId);
  jobs.delete(key);
  jobsBySandbox.get(sandboxId)?.delete(key);
}

async function jobStatus(cfg: AppConfig, job: DaytonaJob): Promise<{ running: boolean; exitCode: number | null; lost: boolean } | null> {
  const out = await daytonaToolboxJson(cfg, job.sandboxId, `/process/session/${encodeURIComponent(job.sessionId)}/command/${encodeURIComponent(job.cmdId)}`, {
    signal: AbortSignal.timeout(AWAKE_CHECK_MS),
  });
  if (out.status === 404 || out.status === 410) return { running: false, exitCode: null, lost: true };
  if (!out.ok) return null;
  const body = out.body;
  const exitCode = Number.isInteger(body?.exitCode) ? body.exitCode : null;
  return { running: exitCode === null, exitCode, lost: false };
}

/** An answer that does not say it ended counts as running; BACKGROUND_KEEPS_AWAKE_MS still ends the wait. */
export async function daytonaBackgroundRunning(cfg: AppConfig, sandboxId: string): Promise<boolean> {
  const mine = [...(jobsBySandbox.get(sandboxId) ?? [])];
  for (const key of mine) {
    const job = jobs.get(key);
    if (!job || Date.now() - job.at >= BACKGROUND_KEEPS_AWAKE_MS) { untrack(sandboxId, Number(key)); continue; }
    const status = await jobStatus(cfg, job).catch(() => null);
    if (status === null || status.running) return true;
    untrack(sandboxId, Number(key));
  }
  return false;
}

async function sessionLogs(cfg: AppConfig, job: DaytonaJob): Promise<{ stdout: string; stderr: string }> {
  const out = await daytonaToolboxJson(cfg, job.sandboxId, `/process/session/${encodeURIComponent(job.sessionId)}/command/${encodeURIComponent(job.cmdId)}/logs`, {
    signal: AbortSignal.timeout(AWAKE_CHECK_MS),
  });
  const body = out.body;
  if (out.ok && body && typeof body === "object" && (typeof body.stdout === "string" || typeof body.stderr === "string")) {
    return { stdout: typeof body.stdout === "string" ? body.stdout : "", stderr: typeof body.stderr === "string" ? body.stderr : "" };
  }
  // Older daemons answer plain text; attribute it to stdout rather than dropping it.
  return { stdout: typeof body === "string" ? body : "", stderr: "" };
}

export async function startDaytonaInBackground(
  cfg: AppConfig,
  sandboxId: string,
  command: string,
  signal: AbortSignal,
): Promise<CloudComputerResult> {
  const sessionId = `whilo-${randomBytes(8).toString("hex")}`;
  const created = await daytonaToolboxJson(cfg, sandboxId, "/process/session", {
    method: "POST", body: JSON.stringify({ sessionId }), signal,
  });
  if (!created.ok) {
    return text(`The cloud computer refused the command session (${created.status}). The command was not started.`, true);
  }
  const launched = await daytonaToolboxJson(cfg, sandboxId, `/process/session/${encodeURIComponent(sessionId)}/exec`, {
    method: "POST",
    body: JSON.stringify({ command: isolatedRemoteCommand(command), runAsync: true }),
    signal,
  });
  const cmdId = typeof launched.body?.cmdId === "string" ? launched.body.cmdId : "";
  if (!launched.ok || !cmdId) {
    await daytonaToolboxJson(cfg, sandboxId, `/process/session/${encodeURIComponent(sessionId)}`, { method: "DELETE" }).catch(() => null);
    return text(`The cloud computer did not start the command (${launched.status}). The command was not started.`, true);
  }
  const processId = track(sandboxId, { sandboxId, sessionId, cmdId, at: Date.now() });
  return text(JSON.stringify({ processId: processIdOn(sandboxId, processId), status: "running", next: "It keeps running after this call. Follow it with exec_status." }));
}

function describeStatus(processId: string, status: { running: boolean; exitCode: number | null; lost: boolean }, logs: { stdout: string; stderr: string }): CloudComputerResult {
  const stdout = tail(logs.stdout, STDOUT_TAIL_CHARS), stderr = tail(logs.stderr, STDERR_TAIL_CHARS);
  const state = status.lost ? "lost" : status.running ? "running" : "finished";
  return text(JSON.stringify({
    processId, status: state, exitCode: status.running || status.lost ? null : status.exitCode,
    stdout: stdout.text, stderr: stderr.text,
    ...(stdout.cut || stderr.cut ? { outputCut: CUT } : {}),
    ...(state === "lost" ? { note: LOST } : {}),
  }));
}

export async function daytonaBackgroundStatus(
  cfg: AppConfig,
  sandboxId: string,
  args: { process_id: string; wait_seconds?: number },
  signal: AbortSignal,
): Promise<CloudComputerResult> {
  const processId = processIdFrom(sandboxId, args.process_id);
  if (processId === null) return text(OTHER_COMPUTER, true);
  const job = jobs.get(String(processId));
  if (!job || job.sandboxId !== sandboxId) return text(UNKNOWN_PROCESS, true);
  const until = Date.now() + Math.min(args.wait_seconds ?? 0, STATUS_WAIT_MAX_SECONDS) * 1_000;
  for (;;) {
    const status = await jobStatus(cfg, job).catch(() => null);
    if (status === null) return text(STATUS_LATE, true);
    if (!status.running || Date.now() + POLL_MS > until || status.lost) {
      if (!status.running) untrack(sandboxId, processId);
      const logs = status.running && !status.lost ? { stdout: "", stderr: "" } : await sessionLogs(cfg, job).catch(() => ({ stdout: "", stderr: "" }));
      return describeStatus(args.process_id, status, logs);
    }
    await delay(POLL_MS, undefined, { signal });
  }
}

export function daytonaCommandLateText(name: unknown, args: unknown): string | undefined {
  if (name === "exec_status") return STATUS_LATE;
  if (name !== "exec") return undefined;
  return (args as { background?: unknown }).background === true ? START_LATE : EXEC_LATE;
}
