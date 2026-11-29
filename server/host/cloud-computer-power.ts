// A cloud computer this installation runs is on only while something uses it: a turn or a person wakes it, and it goes to sleep once
// it has been idle for CLOUD_COMPUTER_IDLE_MS and no routine that uses it is due within ROUTINE_DUE_SOON_MS. Boat and Daytona bill
// while a computer is on; the VPS has its own lifecycle and never reaches this timer.
import * as boat from "../boat.ts";
import { boatCreateRecoverySnapshot } from "../boat-create-idempotency.ts";
import { BOAT_DELETING, BOAT_DELETION_FINISHED, hasPendingBoatDeletionForBot } from "../boat-delete-journal.ts";
import { backgroundCommandRunning } from "../cloud-computer-background.ts";
import { daytonaBackgroundRunning } from "../cloud-computer-daytona-background.ts";
import * as daytona from "../daytona.ts";
import { ComputerIdleTimer } from "../computer-idle.ts";
import type { AppConfig } from "../config.ts";
import { redactSecretsInText } from "../redact.ts";
import type { Routine } from "../routines.ts";
import type { BotRecord } from "../store.ts";
import type { TurnOwner } from "../turn-resources.ts";
import type { CloudQuota } from "../cloud-quota.ts";

export const CLOUD_COMPUTER_IDLE_MS = Math.max(1_000, Number(process.env.WHILO_CLOUD_COMPUTER_IDLE_MS) || 10 * 60_000);
/** A computer stays on while a routine that uses it is due this soon. Longer than the idle window, so a routine every 30
 * minutes or more often never waits on a wake: each wake spends one start from the Boat account's pool, shared by every customer. */
export const ROUTINE_DUE_SOON_MS = 30 * 60_000;
const MAX_LISTING_RETRY_MS = 60 * 60_000;
/** Above a slow first start; Boat's own ready wait is 90 seconds. */
export const CLOUD_COMPUTER_START_BUDGET_MS = Math.max(1_000, Number(process.env.WHILO_CLOUD_COMPUTER_START_BUDGET_MS) || 150_000);
export const CLOUD_COMPUTER_STARTING = "The cloud computer is still starting. This call was not performed. Take a fresh screenshot in a moment.";
export const CLOUD_COMPUTER_DID_NOT_START = "the cloud computer didn't start in time";
const REMOVAL_POLL_MS = 3_000;

type ScheduledRoutine = Pick<Routine, "botId" | "runOn" | "enabled" | "nextRunAt">;
export type CloudComputerBackend = "box" | "daytona";
export type CloudComputerOwner = boat.ManagedBoatOwner & { backend?: CloudComputerBackend };

export interface CloudComputerPowerDeps {
  cfg: AppConfig;
  /** Keyed by the computer's owner: a bot id, or a team computer's owner key. True while any turn, routine run, person's
   * control, lifecycle action or provider change still uses it. `backend` names the cloud provider the owner uses. */
  busy(owner: string): boolean;
  /** Takes the owner's lifecycle lane synchronously, so no turn starts on it until released; throws when it is taken or in use. */
  claim(owner: string): () => void;
  owners(): CloudComputerOwner[];
  routines(): readonly ScheduledRoutine[];
  /** The owner of the cloud computer this routine's turns use, or null when they use none. */
  routineComputer(routine: ScheduledRoutine): string | null;
  broadcast(payload: Record<string, unknown>): void;
  log(line: string): void;
  /** The workspace's cloud-computer plan quota (server/cloud-quota.ts): awake minutes are reported through it, and a
   * start over the plan's ceiling is refused. Absent on installs that are not metered (a desktop's own keys). */
  quota?: Pick<CloudQuota, "addMinutes" | "refusal">;
  /** Daytona snapshot for new sandboxes, derived from the workspace's cloud plan tier. */
  daytonaSnapshot?: () => string;
  /** Boat sandbox size for new computers, derived from the workspace's cloud plan tier. */
  boatType?: () => string | undefined;
  now?: () => number;
}

interface CloudProvider {
  configured(): boolean;
  find(owner: string): Promise<any | null>;
  lifecycle(state: string | null): "attach" | "provision" | "wake";
  /** A state that needs no wake and no sleep: asleep, or gone for good. */
  settled(state: string): boolean;
  ready(owner: string, budgetMs: number): Promise<any | null>;
  provision(bot: BotRecord, deadline: number): Promise<void>;
  sleep(owner: string): Promise<unknown>;
  backgroundRunning(machineId: string): Promise<boolean>;
  list(owners: CloudComputerOwner[]): Promise<{ available: boolean; problem: string | null; instances: { ownerBotId: string | null; state: string }[] }>;
}

export function createCloudComputerPower(deps: CloudComputerPowerDeps) {
  const { cfg, broadcast } = deps;
  const now = deps.now ?? Date.now;
  const timers = new Map<string, ComputerIdleTimer>();
  /** When each owner's current awake stretch began; the stretch ends in `forget`, which reports its minutes. */
  const awakeSince = new Map<string, number>();
  const turnOwners = new Map<string, { generation: string; owner: string }>();
  /** A start can outlive the turn that asked for it; stopping a computer mid-create would make provisionBoat delete it. */
  const starting = new Map<string, number>();
  let listingRetry: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  /** A paused routine, or one whose next run cannot be worked out, has no next run and keeps nothing on. */
  const routineDueSoon = (owner: string) => deps.routines().some(routine => routine.enabled && routine.nextRunAt !== null &&
    routine.nextRunAt - Date.now() <= ROUTINE_DUE_SOON_MS && deps.routineComputer(routine) === owner);
  const busy = (owner: string) => (starting.get(owner) ?? 0) > 0 || deps.busy(owner) || routineDueSoon(owner);

  function forget(owner: string): void {
    const since = awakeSince.get(owner);
    if (since !== undefined) {
      awakeSince.delete(owner);
      deps.quota?.addMinutes(Math.max(0, now() - since) / 60_000);
    }
    timers.get(owner)?.cancel();
    timers.delete(owner);
  }

  /** A start that failed removes the computer it created, so the next one can meet that removal still under way. */
  async function provisionBoatOnceRemoved(bot: BotRecord, deadline: number): Promise<void> {
    for (;;) {
      try {
        await boat.provisionBoat(cfg, bot.id, bot.name, deps.boatType?.());
        return;
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if ((code !== BOAT_DELETING && code !== BOAT_DELETION_FINISHED) || closed || Date.now() + REMOVAL_POLL_MS >= deadline) throw error;
        if (code === BOAT_DELETING) await new Promise(resolve => setTimeout(resolve, REMOVAL_POLL_MS));
      }
    }
  }

  const providers: Record<CloudComputerBackend, CloudProvider> = {
    box: {
      configured: () => boat.boatConfigured(cfg),
      find: (owner) => boat.findBoat(cfg, owner),
      lifecycle: (state) => boat.boatTurnLifecycleAction(state),
      settled: (state) => boat.SLEEPING_BOAT_STATES.has(state) || state === "removing",
      ready: (owner, budgetMs) => boat.readyBoat(cfg, owner, budgetMs),
      provision: provisionBoatOnceRemoved,
      sleep: (owner) => boat.sleepBoat(cfg, owner),
      backgroundRunning: (machineId) => backgroundCommandRunning(cfg, machineId),
      list: (owners) => boat.listManagedBoats(cfg, owners, { adoptLegacy: false }),
    },
    daytona: {
      configured: () => daytona.daytonaConfigured(cfg),
      find: (owner) => daytona.findDaytona(cfg, owner),
      lifecycle: (state) => daytona.daytonaTurnLifecycleAction(state),
      settled: (state) => daytona.SLEEPING_DAYTONA_STATES.has(state) || ["destroyed", "destroying", "error", "build_failed"].includes(state),
      ready: (owner, budgetMs) => daytona.readyDaytona(cfg, owner, budgetMs),
      provision: async (bot) => { await daytona.provisionDaytona(cfg, bot.id, bot.name, deps.daytonaSnapshot?.()); },
      sleep: (owner) => daytona.sleepDaytona(cfg, owner),
      backgroundRunning: (machineId) => daytonaBackgroundRunning(cfg, machineId),
      list: (owners) => daytona.listManagedDaytonas(cfg, owners),
    },
  };

  const backendOf = (bot: BotRecord): CloudComputerBackend => bot.cloudBackend === "daytona" ? "daytona" : "box";
  const backendOfOwner = (owner: string): CloudComputerBackend =>
    deps.owners().find((entry) => entry.botId === owner)?.backend ?? "box";

  /** The claim is the last step before the stop, after every await: work that arrived meanwhile keeps the computer on. */
  async function sleepIfIdle(owner: string): Promise<void | "busy"> {
    const provider = providers[backendOfOwner(owner)];
    if (!provider.configured()) return forget(owner);
    if (backendOfOwner(owner) === "box" && (hasPendingBoatDeletionForBot(owner) ||
        boatCreateRecoverySnapshot().some((entry) => entry.botId === owner && !entry.resolved))) return "busy";
    const machine = await provider.find(owner);
    if (closed) return;
    const state = typeof machine?.state === "string" ? machine.state : null;
    if (!state || provider.settled(state)) return forget(owner);
    if (provider.lifecycle(state) !== "attach" || busy(owner)) return "busy";
    if (typeof machine?.id === "string" && await provider.backgroundRunning(machine.id)) return "busy";
    if (closed) return;
    let release: () => void;
    try {
      release = deps.claim(owner);
    } catch {
      return "busy";
    }
    try {
      await provider.sleep(owner);
    } finally {
      release();
    }
    forget(owner);
    deps.log(`cloud computer ${owner}: asleep after ${Math.round(CLOUD_COMPUTER_IDLE_MS / 1_000)}s idle`);
  }

  /** Starts, or restarts, this owner's idle window. */
  function used(owner: string): void {
    if (closed) return;
    const provider = providers[backendOfOwner(owner)];
    if (!provider.configured()) return;
    if (!awakeSince.has(owner)) awakeSince.set(owner, now());
    let timer = timers.get(owner);
    if (!timer) {
      timer = new ComputerIdleTimer(CLOUD_COMPUTER_IDLE_MS, () => busy(owner), () => sleepIfIdle(owner), (error, retryInMs) => {
        const reason = redactSecretsInText(error instanceof Error ? error.message : String(error));
        deps.log(`cloud computer ${owner}: could not go to sleep, retrying in ${Math.ceil(retryInMs / 60_000)} min: ${reason}`);
      });
      timers.set(owner, timer);
    }
    timer.touch();
  }

  /** Before the wake, so a start that fails or outlives its turn still leaves the computer timed. */
  function attached(turn: TurnOwner, owner: string): void {
    turnOwners.set(turn.threadId, { generation: turn.generation, owner });
    used(owner);
  }

  function released(turn: TurnOwner): void {
    const held = turnOwners.get(turn.threadId);
    if (held?.generation !== turn.generation) return;
    turnOwners.delete(turn.threadId);
    used(held.owner);
  }

  /** `existingOnly`: wake or attach the bot's computer, but never create one (null when it has none). Every wait inside
   * fits `budgetMs`. */
  async function start(bot: BotRecord, turn: TurnOwner, opts: { existingOnly?: boolean; budgetMs?: number } = {}) {
    // The plan's cloud-computer ceiling is checked before the wake, so a refused start never opens an idle window.
    const over = deps.quota?.refusal(timers.size, timers.has(bot.id));
    if (over) throw Object.assign(new Error(over.error), { status: 409, code: over.code });
    attached(turn, bot.id);
    starting.set(bot.id, (starting.get(bot.id) ?? 0) + 1);
    try {
      return await startBotComputer(backendOf(bot), bot, opts.existingOnly === true, Date.now() + (opts.budgetMs ?? CLOUD_COMPUTER_START_BUDGET_MS));
    } finally {
      const left = (starting.get(bot.id) ?? 1) - 1;
      if (left > 0) starting.set(bot.id, left);
      else starting.delete(bot.id);
    }
  }

  async function startBotComputer(backend: CloudComputerBackend, bot: BotRecord, existingOnly: boolean, deadline: number) {
    const provider = providers[backend];
    let machine = await provider.find(bot.id);
    const lifecycleOf = () => provider.lifecycle(typeof machine?.state === "string" ? machine.state : null);
    let lifecycle = lifecycleOf();
    if (lifecycle === "provision" && existingOnly) return null;
    if (lifecycle === "provision") {
      broadcast({ kind: "computer", botId: bot.id, state: "provisioning", place: "cloud" });
      await provider.provision(bot, deadline);
      machine = await provider.find(bot.id);
      lifecycle = lifecycleOf();
    }
    // A sleeping Boat or Daytona answers every action with an error until it resumes: wake it once here.
    if (lifecycle === "wake") {
      broadcast({ kind: "computer", botId: bot.id, state: "waking", place: "cloud" });
      machine = (await provider.ready(bot.id, Math.max(1_000, deadline - Date.now()))) ?? machine;
      lifecycle = lifecycleOf();
    }
    return machine && lifecycle === "attach" ? machine : null;
  }

  /** At startup: what a previous run left on gets the same window. Orphans (no owner left) stay for Settings → Computers. */
  async function armRunning(retryInMs = CLOUD_COMPUTER_IDLE_MS): Promise<void> {
    if (closed) return;
    const owners = deps.owners();
    // Both providers are considered even with no owners: a computer left on by a deleted bot still needs its window,
    // and each provider's own configured() gates whether listing it costs a call.
    const backends = [...new Set<CloudComputerBackend>(["box", "daytona", ...owners.map((owner) => owner.backend ?? "box")])];
    const inventories = await Promise.all(backends.map(async (backend) => {
      if (!providers[backend].configured()) return { backend, inventory: null, problem: null as string | null };
      try {
        const inventory = await providers[backend].list(owners.filter((owner) => (owner.backend ?? "box") === backend));
        return { backend, inventory, problem: inventory.available ? null : (inventory.problem ?? `${backend} computer listing failed`) };
      } catch {
        return { backend, inventory: null, problem: "listing failed" };
      }
    }));
    if (closed) return;
    let failed: string | null = null;
    for (const { backend, inventory, problem } of inventories) {
      if (problem) {
        failed ??= problem;
        continue;
      }
      if (!inventory) continue;
      for (const instance of inventory.instances) {
        if (instance.ownerBotId && !providers[backend].settled(instance.state)) used(instance.ownerBotId);
      }
    }
    if (failed) {
      deps.log(`cloud computers: could not list them to time the ones left on, retrying in ${Math.ceil(retryInMs / 60_000)} min: ${failed}`);
      listingRetry = setTimeout(() => void armRunning(Math.min(retryInMs * 2, MAX_LISTING_RETRY_MS)), retryInMs);
      listingRetry.unref?.();
    }
  }

  return {
    start,
    attached,
    released,
    used,
    /** A computer is on (its idle window runs here) or starting: a Cloud home on a plan that sleeps stays awake for it,
     * since its idle timer lives in this process. */
    awake: () => timers.size > 0 || starting.size > 0,
    /** The owners with an idle window open now — the computers the plan's concurrent ceiling counts. */
    awakeOwners: () => [...timers.keys()],
    /** For activity that only matters to a computer already on, such as a person handing back control. */
    renew: (owner: string) => timers.get(owner)?.touch(),
    armRunning,
    close(): void {
      closed = true;
      if (listingRetry) clearTimeout(listingRetry);
      for (const timer of timers.values()) timer.cancel();
      timers.clear();
      for (const [owner, since] of awakeSince) deps.quota?.addMinutes(Math.max(0, now() - since) / 60_000);
      awakeSince.clear();
    },
  };
}
