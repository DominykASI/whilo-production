import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  AlertTriangle, ArrowUpRight, Bot, Cloud, CloudOff, Cpu, Loader2, Plus, RefreshCw, Server, Sparkles, Wallet,
} from "lucide-react";

import { useCaptionChrome } from "@/components/DesktopCapabilities";
import { cn } from "@/lib/cn";
import { cloudPlanLabel } from "@/lib/cloud-plan";
import { activeLocale } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import { useStore } from "@/state/store";
import type { CloudAccountState } from "../../../electron/cloud-account.mjs";
import type { CloudListEntry, CloudListStatus } from "../../../electron/cloud-list.mjs";
import type { CloudOffer } from "../../../electron/cloud-home.mjs";

import { scLabel } from "./copy";
import "./server-cloud.css";

const ACTIVE: ReadonlySet<CloudListStatus> = new Set(["ready"]);

/** One place the person may open, as this page shows it: their Clouds and teams' Clouds, from the verified session. */
interface ShownCloud {
  id: string;
  name: string;
  tier: string | null;
  status: CloudListStatus;
  primary: boolean;
  teamId: string | null;
  setupProgress: number | null;
  lastSeenAt: number | null;
  version?: string;
  latestVersion?: string;
  asleep: boolean;
  waking: boolean;
  removable: boolean;
  deleteAfter?: number;
}

function setupProgress(cloud: CloudListEntry): number | null {
  if (cloud.status !== "setting_up") return null;
  if (typeof cloud.setup?.progress === "number") return Math.max(0, Math.min(1, cloud.setup.progress));
  const step = cloud.setup?.step;
  const order = { reserving: 0.15, storage: 0.4, starting: 0.65, checking: 0.9 } as const;
  return step && step in order ? order[step as keyof typeof order] : 0.1;
}

function shown(cloud: CloudListEntry, latestVersion: string | undefined): ShownCloud {
  return {
    id: cloud.id,
    name: cloud.name,
    tier: cloud.tier,
    status: cloud.status,
    primary: cloud.primary,
    teamId: cloud.teamId,
    setupProgress: setupProgress(cloud),
    lastSeenAt: cloud.lastSeenAt ?? null,
    version: cloud.version,
    latestVersion,
    asleep: cloud.power?.state === "asleep",
    waking: cloud.power?.state === "waking",
    removable: cloud.removable === true,
    deleteAfter: cloud.deleteAfter,
  };
}

function statusLabel(cloud: ShownCloud): string {
  if (cloud.status === "ready") return scLabel(cloud.asleep ? "serverCloud.cloudStatus.asleep" : cloud.waking ? "serverCloud.cloudStatus.waking" : "serverCloud.cloudStatus.ready");
  return scLabel(`serverCloud.cloudStatus.${cloud.status}` as const);
}

function statusTone(cloud: ShownCloud): { pill: string; dot: string; turn?: boolean } {
  if (cloud.status === "ready" && !cloud.asleep) return { pill: "bg-success/12 text-success", dot: "bg-success" };
  if (cloud.status === "ready") return { pill: "bg-control text-ink-secondary", dot: "bg-ink-secondary/70" };
  if (["setting_up", "checkout"].includes(cloud.status)) return { pill: "bg-accent/12 text-accent", dot: "bg-accent", turn: true };
  if (cloud.status === "payment_problem") return { pill: "bg-danger/12 text-danger", dot: "bg-danger" };
  if (cloud.status === "ended") return { pill: "bg-control text-ink-tertiary", dot: "bg-ink-tertiary" };
  return { pill: "bg-warning/12 text-warning", dot: "bg-warning" };
}

function isActive(cloud: ShownCloud): boolean {
  return ACTIVE.has(cloud.status) && !cloud.asleep;
}

function planPrice(offer: CloudOffer | null, tier: string | null): number | null {
  if (!offer || !tier) return null;
  const plan = offer.plans.find((entry) => entry.tier === tier);
  return plan && Number.isFinite(plan.amount) ? plan.amount : null;
}

function cheapestPrice(offer: CloudOffer | null): number | null {
  if (!offer?.plans.length) return null;
  return [...offer.plans].sort((a, b) => a.amount - b.amount)[0]?.amount ?? null;
}

export function ServerCloudPage() {
  const { dispatch } = useStore();
  const { dragProps } = useCaptionChrome();
  const bridge = window.ogb?.remoteClient?.active ? undefined : window.ogb?.cloudAccount;
  const planBridge = window.ogb?.remoteClient?.active ? undefined : window.ogb?.cloudPlan;
  const [account, setAccount] = useState<CloudAccountState | null>(null);
  const [offer, setOffer] = useState<CloudOffer | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const read = useCallback(() => {
    if (!bridge) return;
    void bridge.state().then((next) => setAccount(next), () => {});
    if (bridge.offer) void bridge.offer().then((next) => setOffer(next), () => {});
  }, [bridge]);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    const stop = bridge.onState((next) => { if (active) setAccount(next); });
    read();
    return () => { active = false; stop?.(); };
  }, [bridge, read]);

  const refresh = useCallback(() => {
    if (!bridge) return;
    setRefreshing(true);
    void bridge.refresh().then((next) => setAccount(next), () => {}).finally(() => setRefreshing(false));
    if (bridge.offer) void bridge.offer().then((next) => setOffer(next), () => {});
  }, [bridge]);

  const runAction = useCallback((key: string, run: () => Promise<unknown> | void) => {
    setNote(null);
    setBusy(key);
    Promise.resolve(run()).catch(() => setNote("failed")).finally(() => setBusy(null));
  }, []);

  const connected = account?.status === "connected";
  const clouds = useMemo<ShownCloud[]>(() => (connected && Array.isArray(account?.clouds) ? account!.clouds!.map((cloud) => shown(cloud, account?.latestVersion)) : []), [connected, account]);

  const totals = useMemo(() => {
    const active = clouds.filter(isActive).length;
    const monthly = clouds.reduce<number | null>((sum, cloud) => {
      const price = planPrice(offer, cloud.tier);
      if (price === null) return sum;
      return (sum ?? 0) + price;
    }, null);
    return { active, monthly };
  }, [clouds, offer]);

  const planLabel = account?.entitlement?.plan === "pro" ? cloudPlanLabel(account.entitlement.tier) : null;
  const signedOut = !account || account.status === "signed-out" || account.status === "reauth-required";
  const loading = bridge !== undefined && account === null;
  const noCloud = connected && clouds.length === 0;
  const startPrice = cheapestPrice(offer);

  const openCloud = (cloud: ShownCloud) => {
    if (!bridge?.connectHome || !cloud.primary) return;
    runAction(`open:${cloud.id}`, () => bridge.connectHome!());
  };
  const managePlan = () => {
    if (!planBridge?.manage) return;
    runAction("manage", () => planBridge.manage!());
  };
  const buy = () => dispatch({ type: "openCloudAdd", source: "app_pages" });
  const signIn = () => dispatch({ type: "openCloudAdd", source: "app_pages", signIn: true });

  return (
    <main data-server-cloud-page className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink animate-workspace-in" aria-label={scLabel("serverCloud.title")}>
      <Aurora />

      <header {...dragProps} className="relative z-[1] flex shrink-0 flex-wrap items-start gap-x-4 gap-y-3 px-6 pb-5 pt-5 max-md:pl-12 sm:px-8 sm:pt-7">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-xl border border-hairline/50 bg-card/80 text-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]">
              <Cloud size={17} />
            </span>
            <h1 className="min-w-0 truncate text-[22px] font-semibold leading-7 tracking-[-0.02em] sm:text-[26px] sm:leading-8">
              {scLabel("serverCloud.title")}
            </h1>
          </div>
          <p className="mt-1.5 max-w-[56ch] text-[13px] leading-[18px] text-ink-secondary [text-wrap:pretty]">{scLabel("serverCloud.subtitle")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-1">
          <button type="button" onClick={refresh} disabled={refreshing || loading || !bridge}
            aria-label={scLabel("serverCloud.refresh")} title={scLabel("serverCloud.refresh")} className="ui-button ui-button-md gap-1.5">
            <RefreshCw size={13} className={cn(refreshing && "animate-spin motion-reduce:animate-none")} />
            <span className="max-sm:hidden">{scLabel(refreshing ? "serverCloud.refreshing" : "serverCloud.refresh")}</span>
          </button>
          {connected && planLabel && (
            <button type="button" disabled={busy === "manage" || !planBridge?.manage} onClick={managePlan} className="ui-button ui-button-md gap-1.5">
              {busy === "manage" ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" /> : <Wallet size={13} />}
              <span className="max-sm:hidden">{scLabel("serverCloud.managePlan")}</span>
            </button>
          )}
          <button type="button" onClick={signedOut ? signIn : buy} className="ui-button ui-button-primary ui-button-md gap-1.5">
            <Plus size={14} />
            {signedOut ? scLabel("serverCloud.signIn") : scLabel("serverCloud.newServer")}
          </button>
        </div>
      </header>

      <div className="relative z-[1] min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-8 sm:px-8">
        <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-6">
          {note === "failed" && (
            <p role="alert" className="flex items-center gap-2.5 rounded-2xl border border-danger/25 bg-danger/10 px-4 py-3 text-[13px] leading-[18px] text-danger">
              <AlertTriangle size={15} aria-hidden className="shrink-0" />
              {scLabel("serverCloud.error.title")}
            </p>
          )}

          {loading ? (
            <SkeletonGrid />
          ) : signedOut ? (
            <WhiloCloudHero
              price={startPrice}
              headline={account?.status === "reauth-required" ? scLabel("serverCloud.hero.reauthTitle") : scLabel("serverCloud.hero.signedOutTitle")}
              body={account?.status === "reauth-required" ? scLabel("serverCloud.hero.reauthBody") : scLabel("serverCloud.hero.signedOutBody")}
              action={scLabel("serverCloud.signIn")}
              onAction={signIn}
            />
          ) : noCloud ? (
            <WhiloCloudHero
              price={startPrice}
              headline={scLabel("serverCloud.hero.firstTitle")}
              body={scLabel("serverCloud.hero.firstBody")}
              action={scLabel("serverCloud.empty.action")}
              onAction={buy}
            />
          ) : (
            <>
              <section aria-label={scLabel("serverCloud.kpi.active")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi index={0} icon={<Server size={15} />} label="serverCloud.kpi.clouds" value={String(clouds.length)} hint={{ key: "serverCloud.kpi.activeHint", params: { count: Math.max(0, clouds.length - totals.active) } }} />
                <Kpi index={1} icon={<Bot size={15} />} label="serverCloud.kpi.active" value={String(totals.active)} hint={totals.active === clouds.length ? "serverCloud.kpi.activeAllUp" : "serverCloud.kpi.activeSomeOff"} />
                <Kpi index={2} icon={<Sparkles size={15} />} label="serverCloud.kpi.plan" value={planLabel ?? scLabel("serverCloud.kpi.noPlan")} hint={account?.trial ? "serverCloud.kpi.trial" : "serverCloud.kpi.planHint"} />
                <Kpi index={3} icon={<Wallet size={15} />} label="serverCloud.kpi.cost" value={totals.monthly === null ? "—" : `$${(totals.monthly / 100).toFixed(totals.monthly % 100 === 0 ? 0 : 2)}`} hint={totals.monthly === null ? "serverCloud.kpi.costUnknown" : "serverCloud.kpi.costHint"} />
              </section>

              <section aria-labelledby="server-cloud-list" className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 id="server-cloud-list" className="text-[15px] font-semibold leading-5 text-ink">{scLabel("serverCloud.sectionTitle")}</h2>
                  <p className="text-[12px] tabular-nums text-ink-secondary">
                    {clouds.length === 1 ? scLabel("serverCloud.sectionCountOne") : scLabel("serverCloud.sectionCount", { count: clouds.length })}
                  </p>
                </div>
                <ul data-server-grid className="grid list-none grid-cols-1 items-start gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                  {clouds.map((cloud, index) => (
                    <CloudCard key={cloud.id} cloud={cloud} index={index} offer={offer}
                      busy={busy === `open:${cloud.id}`} onOpen={() => openCloud(cloud)} onManage={managePlan} />
                  ))}
                </ul>
              </section>

              {account?.addCloud?.canAdd !== false && (
                <WhiloCloudHero
                  price={startPrice}
                  headline={scLabel("serverCloud.hero.moreTitle")}
                  body={scLabel("serverCloud.hero.moreBody")}
                  action={scLabel("serverCloud.newServer")}
                  onAction={buy}
                  compact
                />
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

type Hint = Parameters<typeof scLabel>[0] | { key: Parameters<typeof scLabel>[0]; params: Record<string, string | number> };
function hintText(hint: Hint): string {
  return typeof hint === "string" ? scLabel(hint) : scLabel(hint.key, hint.params);
}

function Aurora() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[340px] overflow-hidden">
      <div className="absolute -left-24 -top-40 size-[420px] rounded-full bg-accent/[0.12] blur-[110px]" />
      <div className="absolute left-1/3 -top-56 size-[380px] rounded-full bg-[color-mix(in_srgb,var(--color-accent)_40%,#a78bfa)]/[0.10] blur-[120px]" />
      <div className="absolute -right-20 -top-32 size-[320px] rounded-full bg-[color-mix(in_srgb,var(--color-accent)_35%,teal)]/[0.09] blur-[100px]" />
      <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--color-accent)_45%,transparent),transparent)]" />
    </div>
  );
}

function Kpi({ icon, label, value, hint, index }: { icon: ReactNode; label: Parameters<typeof scLabel>[0]; value: string; hint: Hint; index: number }) {
  return (
    <div data-server-kpi style={{ "--i": index } as CSSProperties}
      className="sc-rise group relative flex min-w-0 flex-col gap-1 overflow-hidden rounded-2xl border border-hairline/45 bg-card/85 px-4 py-3.5 transition-[border-color] duration-200 ease-out hover:border-hairline/70 motion-reduce:transition-none">
      <span aria-hidden className="pointer-events-none absolute inset-x-4 top-0 h-px bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--color-accent)_55%,transparent),transparent)] opacity-60 transition-opacity duration-200 group-hover:opacity-100" />
      <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.09em] text-ink-secondary">
        <span aria-hidden className="shrink-0 text-accent">{icon}</span>
        <span className="truncate">{scLabel(label)}</span>
      </span>
      <span data-server-kpi-value className="truncate text-[22px] font-semibold leading-8 tracking-[-0.02em] tabular-nums text-ink">{value}</span>
      <span className="truncate text-[12px] leading-4 text-ink-tertiary">{hintText(hint)}</span>
    </div>
  );
}

const POINTS: ReadonlyArray<{ icon: ReactNode; title: Parameters<typeof scLabel>[0]; body: Parameters<typeof scLabel>[0] }> = [
  { icon: <Server size={16} />, title: "serverCloud.empty.alwaysOn", body: "serverCloud.empty.alwaysOnBody" },
  { icon: <Cpu size={16} />, title: "serverCloud.empty.private", body: "serverCloud.empty.privateBody" },
  { icon: <Sparkles size={16} />, title: "serverCloud.empty.anywhere", body: "serverCloud.empty.anywhereBody" },
];

/** The step that starts Whilo Cloud: its price, what it gives, and one button that opens the real checkout. */
function WhiloCloudHero({ price, headline, body, action, onAction, compact = false }: {
  price: number | null; headline: string; body: string; action: string; onAction: () => void; compact?: boolean;
}) {
  return (
    <section data-cloud-hero className={cn("sc-rise relative overflow-hidden rounded-3xl border border-hairline/45 bg-card/70 text-center", compact ? "px-6 py-8" : "px-6 py-12 sm:px-12 sm:py-14")}>
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 size-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/[0.16] blur-[90px]" />
      <div className="relative mx-auto flex max-w-[620px] flex-col items-center gap-4">
        <span aria-hidden className="grid size-16 place-items-center rounded-2xl border border-hairline/50 bg-inset text-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]">
          <Cloud size={26} />
        </span>
        <h2 className="text-[19px] font-semibold leading-6 tracking-[-0.015em] text-ink sm:text-[22px] sm:leading-7">{headline}</h2>
        <p className="max-w-[48ch] text-[13px] leading-[19px] text-ink-secondary [text-wrap:pretty]">{body}</p>
        {price !== null && (
          <p data-cloud-price className="text-[13px] font-medium text-ink">
            {scLabel("serverCloud.hero.from", { price: `$${(price / 100).toFixed(price % 100 === 0 ? 0 : 2)}` })}
          </p>
        )}
        <button type="button" onClick={onAction} className="ui-button ui-button-primary ui-button-lg mt-1 gap-2">
          <Cloud size={15} />
          {action}
          <ArrowUpRight size={14} aria-hidden />
        </button>
        {!compact && (
          <ul className="mt-5 grid w-full list-none grid-cols-1 gap-x-6 gap-y-5 text-left sm:grid-cols-3">
            {POINTS.map((point) => (
              <li key={point.title} className="flex min-w-0 flex-col gap-1.5">
                <span aria-hidden className="grid size-8 place-items-center rounded-lg border border-hairline/40 bg-inset text-ink-secondary">{point.icon}</span>
                <span className="text-[13px] font-medium leading-[18px] text-ink">{scLabel(point.title)}</span>
                <span className="text-[12px] leading-4 text-ink-secondary [text-wrap:pretty]">{scLabel(point.body)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function CloudCard({ cloud, index, offer, busy, onOpen, onManage }: {
  cloud: ShownCloud; index: number; offer: CloudOffer | null; busy: boolean; onOpen: () => void; onManage: () => void;
}) {
  const tone = statusTone(cloud);
  const price = planPrice(offer, cloud.tier);
  const active = isActive(cloud);
  const canOpen = cloud.primary && cloud.status === "ready" && !cloud.asleep;
  const update = cloud.version && cloud.latestVersion && cloud.version !== cloud.latestVersion ? cloud.latestVersion : null;
  return (
    <li data-cloud-card={cloud.id} data-status={cloud.status} style={{ "--i": index } as CSSProperties}
      className={cn("sc-rise group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-hairline/45 bg-card",
        "transition-[transform,box-shadow,border-color] duration-200 ease-out motion-reduce:transition-none",
        "hover:-translate-y-0.5 hover:border-hairline/70 hover:shadow-xl hover:shadow-black/25 motion-reduce:hover:translate-y-0")}>
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,var(--color-accent),transparent)] transition-opacity duration-200", active ? "opacity-90" : "opacity-25 group-hover:opacity-60")} />
      <div className="flex min-w-0 flex-col gap-4 p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-hairline/40 bg-inset text-ink"
            style={{ background: "linear-gradient(160deg, color-mix(in srgb, var(--color-accent) 22%, transparent), transparent 70%)" }}>
            <ServerRack running={active} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold leading-5 text-ink">{cloud.name}</h3>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-ink-secondary">
              <Cloud size={12} aria-hidden className="shrink-0 text-ink-tertiary" />
              <span className="truncate">{cloud.primary ? scLabel("serverCloud.card.myCloud") : cloud.teamId ? scLabel("serverCloud.card.teamCloud") : scLabel("serverCloud.card.anotherCloud")}</span>
            </p>
          </div>
          <span data-cloud-status={cloud.status} className={cn("inline-flex min-h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium leading-4", tone.pill)}>
            {tone.turn
              ? <span aria-hidden className="sc-spin size-2.5 rounded-full border-[1.5px] border-accent/30 border-t-accent" />
              : <span aria-hidden className={cn("size-2 shrink-0 rounded-full", tone.dot, active && "sc-pulse")} />}
            {statusLabel(cloud)}
          </span>
        </div>

        <p className="text-[12px] leading-4 text-ink-secondary">
          <span className="font-medium text-ink">{cloud.tier ? cloudPlanLabel(cloud.tier) : scLabel("serverCloud.card.planUnknown")}</span>
          {price !== null && <><span aria-hidden className="mx-1.5 text-ink-tertiary">·</span>{`$${(price / 100).toFixed(price % 100 === 0 ? 0 : 2)}${scLabel("serverCloud.card.perMonth")}`}</>}
        </p>

        {cloud.setupProgress !== null && (
          <div data-cloud-setup className="flex flex-col gap-1.5">
            <div role="progressbar" aria-label={scLabel("serverCloud.card.settingUp")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cloud.setupProgress * 100)}
              className="relative h-1.5 w-full overflow-hidden rounded-full bg-inset">
              <div className="h-full rounded-full bg-accent transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(4, Math.round(cloud.setupProgress * 100))}%` }} />
            </div>
            <span className="text-[11px] text-ink-tertiary">{scLabel("serverCloud.card.settingUp")}</span>
          </div>
        )}

        {cloud.lastSeenAt !== null && cloud.status !== "ready" && (
          <p className="text-[11px] leading-4 text-ink-tertiary">{scLabel("serverCloud.card.lastSeen", { when: localizedRelativeTime(cloud.lastSeenAt, activeLocale(), Date.now()) })}</p>
        )}
        {cloud.deleteAfter !== undefined && (
          <p className="text-[11px] leading-4 text-warning">{scLabel("serverCloud.card.deleteAfter", { when: localizedRelativeTime(cloud.deleteAfter, activeLocale(), Date.now()) })}</p>
        )}
        {update && <p className="text-[11px] leading-4 text-accent">{scLabel("serverCloud.card.update", { version: update })}</p>}
      </div>

      <div className="mt-auto flex min-w-0 items-center gap-1.5 border-t border-hairline/35 px-2.5 py-2.5">
        {canOpen ? (
          <button type="button" disabled={busy} onClick={onOpen} className="ui-button ui-button-primary ui-button-md gap-1.5">
            {busy ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" /> : <ArrowUpRight size={13} />}
            {scLabel("serverCloud.action.open")}
          </button>
        ) : (
          <button type="button" onClick={onManage} className="ui-button ui-button-md gap-1.5">
            <Wallet size={13} />
            {scLabel("serverCloud.managePlan")}
          </button>
        )}
        {!canOpen && cloud.primary && <CloudOff size={14} aria-hidden className="ms-auto text-ink-tertiary" />}
      </div>
    </li>
  );
}

function ServerRack({ running }: { running: boolean }) {
  return (
    <span className="relative flex flex-col items-center gap-[3px]">
      {[0, 1, 2].map((row) => (
        <span key={row} className="flex items-center gap-[3px]">
          <span className="size-1 rounded-[1px] bg-ink-secondary/70" />
          <span className={cn("h-1 w-4 rounded-[1px]", row === 0 ? "bg-accent" : "bg-ink-secondary/40")} />
          {row === 0 && running && <span className="sc-pulse size-1 rounded-full bg-success" />}
        </span>
      ))}
    </span>
  );
}

function SkeletonGrid() {
  return (
    <ul aria-hidden className="grid list-none grid-cols-1 items-start gap-3.5 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((index) => (
        <li key={index} style={{ "--i": index } as CSSProperties} className="sc-rise flex min-w-0 flex-col overflow-hidden rounded-2xl border border-hairline/35 bg-card/60">
          <div className="flex flex-col gap-4 p-4">
            <div className="flex items-center gap-3">
              <span className="size-10 shrink-0 animate-pulse rounded-xl bg-ink/[0.06] motion-reduce:animate-none" />
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="h-3.5 w-2/5 animate-pulse rounded-full bg-ink/[0.07] motion-reduce:animate-none" />
                <span className="h-2.5 w-3/5 animate-pulse rounded-full bg-ink/[0.05] motion-reduce:animate-none" />
              </span>
              <span className="h-5 w-16 shrink-0 animate-pulse rounded-full bg-ink/[0.06] motion-reduce:animate-none" />
            </div>
            <span className="h-2.5 w-4/5 animate-pulse rounded-full bg-ink/[0.05] motion-reduce:animate-none" />
          </div>
          <div className="flex items-center gap-1.5 border-t border-hairline/30 px-2.5 py-2.5">
            <span className="h-7 w-20 animate-pulse rounded-lg bg-ink/[0.05] motion-reduce:animate-none" />
          </div>
        </li>
      ))}
    </ul>
  );
}