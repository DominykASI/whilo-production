/**
 * Whilo Marketplace: one shelf for everything an agent can use — Apps, Plugins, Experts, Crews, Skills and
 * Bancos (the Brazilian banks a person connects through Pluggy). It is a page in the app, on the same
 * session and the same auth as chat: every tab reads the store the rest of the app uses.
 *
 * It wears the Apps design system (the PluginsPanel), not a look of its own: the same flat tiles on a
 * two-column container grid, the same section rhythm, the same token names. An app's tile and a
 * plugin's tile are the same row; only the glyph differs. The Apps tab opens the real panel rather
 * than describing it, so there is one implementation of connecting an app, not two.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Landmark,
  Link2,
  Loader2,
  Package,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Users,
  X,
  Zap,
} from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import {
  MARKETPLACE_EXPERTS,
  MARKETPLACE_PLUGINS,
  MARKETPLACE_TABS,
  bankShelf,
  expertReadyBotId,
  matchBank,
  type MarketplaceTabId,
} from "@/lib/marketplace";
import { stoppedAtBotLimit, botRoom } from "@/lib/bot-limit";
import { CREW_TEMPLATES, crewMembers, installCrew, type CrewInstallSummary, type CrewTemplate } from "@/lib/crew-templates";
import { useShowThreads } from "@/lib/thread-preferences";
import {
  createPluggyConnectToken,
  fetchPluggyStatus,
  openPluggyConnect,
  type PluggyStatus,
} from "@/lib/pluggy";
import { pluggyConnectorForCompe } from "@/lib/pluggy-connectors";
import { useStore } from "@/state/store";

import { AppsSection } from "../AppsSection";
import { ConfirmDialog } from "../ConfirmDialog";
import { useCaptionChrome } from "../DesktopCapabilities";
import { NewBotDialog } from "../lazy-screens";
import { SkillsSection } from "../SkillsSection";

/** The Apps pill and its two tones, shared verbatim with PluginsPanel so a shelf never drifts from the panel. */
const PILL = "inline-flex h-7 shrink-0 items-center justify-center gap-2 rounded-full px-3 text-[13px] font-medium leading-5 transition-colors";
const PILL_TONE = (selected: boolean) =>
  selected ? "bg-ink text-app" : "bg-control/70 text-ink-secondary hover:bg-raised-hover hover:text-ink";

/** One shelf item: the Apps flat tile — no border, no fill, a hover tint and a 40px glyph. */
const TILE = "flex min-w-0 flex-col rounded-xl px-2 py-2 transition-colors hover:bg-raised/40";
/** The glyph square: a real app logo, a native one, or a neutral raised square holding a lucide mark. */
const GLYPH = "flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-raised text-ink-secondary";

function TabBar({ active, onPick }: { active: MarketplaceTabId; onPick: (id: MarketplaceTabId) => void }) {
  return (
    <div role="tablist" aria-label={t("marketplace.title")} className="flex flex-wrap items-center gap-1.5">
      {MARKETPLACE_TABS.map((tab) => {
        const Icon = tab.icon;
        const on = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={on}
            data-marketplace-tab={tab.id}
            onClick={() => onPick(tab.id)}
            className={cn("flex cursor-pointer items-center gap-2", PILL, PILL_TONE(on))}
          >
            <Icon size={14} aria-hidden="true" />
            {t(tab.labelKey)}
          </button>
        );
      })}
    </div>
  );
}

/** The Apps shelf: a door to the real panel, so connecting here and connecting from the sidebar are one gesture. */
function AppsTab({ onOpenApps }: { onOpenApps: () => void }) {
  return (
    <AppsSection id="marketplace-apps" title={t("marketplace.apps.heading")} note={t("marketplace.apps.note")}>
      <button
        type="button"
        data-marketplace-open-apps
        onClick={onOpenApps}
        className={cn(TILE, "flex-row items-center gap-3 text-left")}
      >
        <span className={GLYPH}>
          <Puzzle size={18} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold leading-5 text-ink">{t("marketplace.apps.open")}</span>
          <span className="block truncate text-[13px] leading-[18px] text-ink-secondary">{t("marketplace.apps.body")}</span>
        </span>
        <ArrowRight size={16} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
      </button>
    </AppsSection>
  );
}

function PluginsTab({ onOpenApps }: { onOpenApps: () => void }) {
  return (
    <AppsSection id="marketplace-plugins" title={t("marketplace.tab.plugins")} note={t("marketplace.tab.pluginsNote")}>
      {MARKETPLACE_PLUGINS.map((plugin) => (
        <article key={plugin.id} data-marketplace-plugin={plugin.id} className={TILE}>
          <div className="flex items-center gap-3">
            <span className={GLYPH}>
              <Package size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[14px] font-semibold leading-5 text-ink">{plugin.name}</span>
                <span className="shrink-0 rounded-full bg-control px-2 py-0.5 text-[11px] font-medium leading-4 text-ink-secondary">{plugin.capability}</span>
              </div>
              <div className="truncate text-[13px] leading-[18px] text-ink-secondary" title={plugin.description}>{plugin.description}</div>
            </div>
            {plugin.included
              ? (
                <span className="inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-full bg-control/80 px-3 text-[13px] font-medium leading-5 text-ink">
                  <Check size={13} strokeWidth={2.5} className="text-success" aria-hidden="true" />
                  {t("marketplace.included")}
                </span>
              )
              : (
                <button
                  type="button"
                  onClick={onOpenApps}
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-control/80 px-3 text-[13px] font-medium leading-5 text-ink transition-colors hover:bg-raised-hover"
                >
                  <ArrowRight size={13} aria-hidden="true" />
                  {t("marketplace.apps.open")}
                </button>
              )}
          </div>
        </article>
      ))}
    </AppsSection>
  );
}

function ExpertsTab({ onHire }: { onHire: (id: string) => void }) {
  return (
    <AppsSection id="marketplace-experts" title={t("marketplace.tab.experts")} note={t("marketplace.tab.expertsNote")}>
      {MARKETPLACE_EXPERTS.map((expert) => (
        <article key={expert.id} data-marketplace-expert={expert.id} className={TILE}>
          <div className="flex items-center gap-3">
            <span className={GLYPH}>
              <BadgeCheck size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[14px] font-semibold leading-5 text-ink">{expert.name}</span>
                <span className="shrink-0 text-[11px] uppercase tracking-wide text-ink-tertiary">{expert.role}</span>
              </div>
              <div className="truncate text-[13px] leading-[18px] text-ink-secondary" title={expert.description}>{expert.description}</div>
            </div>
            <button
              type="button"
              onClick={() => onHire(expert.id)}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-control/80 px-3 text-[13px] font-medium leading-5 text-ink transition-colors hover:bg-raised-hover"
            >
              <Plus size={13} aria-hidden="true" />
              {t("marketplace.experts.hire")}
            </button>
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5 ps-[52px] pt-1">
            {expert.does.map((task) => (
              <li key={task} className="flex items-center gap-1.5 text-[12px] leading-4 text-ink-secondary">
                <Check size={11} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-accent" />
                {task}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </AppsSection>
  );
}

function crewSummaryText(summary: CrewInstallSummary): string {
  const parts = [t("crew.installed.bots", { count: summary.bots.length })];
  if (summary.room) parts.push(t("crew.installed.room"));
  if (summary.routines.length) parts.push(t("crew.installed.routines", { count: summary.routines.length }));
  const base = parts.join(" ");
  return summary.warnings.length ? `${base} ${t("crew.installed.warnings", { count: summary.warnings.length })}` : base;
}

function CrewsTab() {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const [confirming, setConfirming] = useState<CrewTemplate | null>(null);
  const [installing, setInstalling] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice((current) => (current === notice ? null : current)), notice.tone === "error" ? 7000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const install = async () => {
    const template = confirming;
    if (!template || installing) return;
    const room = botRoom(state);
    if (room !== null && room < template.members.length) {
      setConfirming(null);
      setNotice({ tone: "error", text: t("crew.install.noRoom", { room, needed: template.members.length }) });
      return;
    }
    setInstalling(true);
    try {
      const summary = await installCrew(template, { dispatch, bots: state.bots, showThreads });
      setConfirming(null);
      setNotice({ tone: "success", text: crewSummaryText(summary) });
    } catch (error) {
      setConfirming(null);
      setNotice({ tone: "error", text: error instanceof Error ? error.message : String(error) });
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="flex flex-col gap-7" data-marketplace-crews>
      {notice && (
        <div
          role="status"
          className={cn(
            "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] leading-5",
            notice.tone === "success" && "border-success/30 bg-success/10 text-success",
            notice.tone === "error" && "border-danger/30 bg-danger/10 text-danger",
          )}
        >
          {notice.tone === "success" ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> : <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
          <p className="min-w-0 flex-1">{notice.text}</p>
          <button type="button" onClick={() => setNotice(null)} className="shrink-0 cursor-pointer rounded p-0.5 opacity-70 transition-opacity hover:opacity-100" aria-label={t("common.close")}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      <AppsSection id="marketplace-crews" title={t("marketplace.tab.crews")} note={t("marketplace.tab.crewsNote")}>
        {CREW_TEMPLATES.map((template) => {
          const members = crewMembers(template);
          const routines = template.routines?.length ?? 0;
          return (
            <article key={template.id} data-marketplace-crew={template.id} className={TILE}>
              <div className="flex items-center gap-3">
                <span className={GLYPH}>
                  <Users size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[14px] font-semibold leading-5 text-ink">{t(template.nameKey)}</span>
                    <span className="shrink-0 rounded-full bg-control px-2 py-0.5 text-[11px] font-medium leading-4 text-ink-secondary">
                      {t("crew.card.members", { count: members.length })}
                    </span>
                    {routines > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-control px-2 py-0.5 text-[11px] font-medium leading-4 text-ink-secondary">
                        <Zap size={11} aria-hidden="true" />
                        {t("crew.card.routines", { count: routines })}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[13px] leading-[18px] text-ink-secondary" title={t(template.descKey)}>{t(template.descKey)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirming(template)}
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-control/80 px-3 text-[13px] font-medium leading-5 text-ink transition-colors hover:bg-raised-hover"
                >
                  <Plus size={13} aria-hidden="true" />
                  {t("crew.install")}
                </button>
              </div>
              <ul className="flex flex-wrap gap-x-3 gap-y-0.5 ps-[52px] pt-1">
                {members.map((bot) => (
                  <li key={bot.id} className="flex items-center gap-1.5 text-[12px] leading-4 text-ink-secondary">
                    <Check size={11} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-accent" />
                    {bot.name}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </AppsSection>
      {confirming && createPortal(
        <ConfirmDialog
          open
          tone="neutral"
          title={t("crew.confirm.title", { name: t(confirming.nameKey) })}
          body={t("crew.confirm.body", { bots: confirming.members.length, routines: confirming.routines?.length ?? 0 })}
          confirmLabel={installing ? t("crew.installing") : t("crew.install")}
          pending={installing}
          onCancel={() => { if (!installing) setConfirming(null); }}
          onConfirm={() => void install()}
        />,
        document.body,
      )}
    </div>
  );
}

type BanksKind = "all" | ReturnType<typeof bankShelf>[number]["kind"];

function bankKindKey(kind: BanksKind): Parameters<typeof t>[0] {
  if (kind === "all") return "marketplace.banks.filterAll";
  return `marketplace.bank.kind.${kind}` as Parameters<typeof t>[0];
}

function BanksTab() {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<BanksKind>("all");
  const [status, setStatus] = useState<PluggyStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [connectingBank, setConnectingBank] = useState<string | null>(null);
  const [sessionConnected, setSessionConnected] = useState<Array<{ compe?: string; name?: string; itemId?: string }>>([]);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const mounted = useRef(true);

  const groups = useMemo(() => bankShelf(), []);
  const total = BRAZILIAN_COUNT;

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    const controller = new AbortController();
    try {
      const next = await fetchPluggyStatus(controller.signal);
      if (mounted.current) setStatus(next);
    } catch {
      // aborted/unmounted: ignore
    } finally {
      if (mounted.current) setStatusLoading(false);
    }
    return () => controller.abort();
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refreshStatus();
    return () => {
      mounted.current = false;
    };
  }, [refreshStatus]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice((current) => (current === notice ? null : current)), notice.tone === "error" ? 7000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const ready = status?.ready === true;
  const unavailable = status?.state === "unavailable";
  const statusError = status?.state === "error";

  const filtered = useMemo(() => {
    const byKind = kindFilter === "all" ? groups : groups.filter((group) => group.kind === kindFilter);
    return byKind
      .map((group) => ({ ...group, banks: group.banks.filter((bank) => matchBank(bank, query)) }))
      .filter((group) => group.banks.length > 0);
  }, [groups, kindFilter, query]);

  const matchedCount = useMemo(() => filtered.reduce((sum, group) => sum + group.banks.length, 0), [filtered]);

  const startConnect = useCallback(async (bank: { compe: string; name: string; short?: string }) => {
    if (!ready || connectingBank) return;
    setNotice(null);
    setConnectingBank(bank.compe);
    const mapped = pluggyConnectorForCompe(bank.compe);
    try {
      const token = await createPluggyConnectToken({
        connectorId: mapped?.connectorId,
        clientUserId: `whilo-bank-${bank.compe}`,
      });
      await openPluggyConnect({
        connectToken: token.accessToken,
        connectorId: mapped?.connectorId,
        sandbox: status?.sandbox,
        onSuccess: (result) => {
          if (!mounted.current) return;
          const itemId = result.item?.id;
          const connectedName = result.item?.connector?.name || bank.short || bank.name;
          setSessionConnected((prev) => {
            if (itemId && prev.some((entry) => entry.itemId === itemId)) return prev;
            return [...prev, { compe: bank.compe, name: connectedName, itemId }];
          });
          setNotice({ tone: "success", text: t("marketplace.banks.connectedSuccess", { name: connectedName }) });
          setConnectingBank(null);
        },
        onError: (message) => {
          if (!mounted.current) return;
          setNotice({ tone: "error", text: t("marketplace.banks.connectError", { reason: message || t("marketplace.banks.errorUnknown") }) });
          setConnectingBank(null);
        },
        onClose: () => {
          if (!mounted.current) return;
          setConnectingBank((current) => (current === bank.compe ? null : current));
        },
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown_error";
      if (mounted.current) {
        setNotice({ tone: "error", text: t("marketplace.banks.connectError", { reason }) });
        setConnectingBank(null);
      }
    }
  }, [connectingBank, ready, status?.sandbox]);

  const statusIcon = statusLoading
    ? <Loader2 size={15} className="animate-spin text-ink-secondary" aria-hidden="true" />
    : ready
      ? <CheckCircle2 size={15} className="text-success" aria-hidden="true" />
      : statusError
        ? <AlertCircle size={15} className="text-warning" aria-hidden="true" />
        : <Landmark size={15} className="text-ink-tertiary" aria-hidden="true" />;

  const statusTitle = statusLoading
    ? t("marketplace.banks.statusChecking")
    : ready
      ? t("marketplace.banks.statusReady")
      : statusError
        ? t("marketplace.banks.statusError")
        : unavailable
          ? t("marketplace.banks.statusUnavailable")
          : t("marketplace.banks.statusUnconfigured");

  const statusBody = statusLoading
    ? t("marketplace.banks.statusCheckingBody")
    : ready
      ? t("marketplace.banks.statusReadyBody")
      : statusError
        ? t("marketplace.banks.statusErrorBody")
        : unavailable
          ? t("marketplace.banks.statusUnavailableBody")
          : t("marketplace.banks.pluggyNote");

  const filterKinds = useMemo(() => ["all", ...groups.map((g) => g.kind)] as BanksKind[], [groups]);
  const connectedCount = sessionConnected.length;
  const connectedCompe = useMemo(() => new Set(sessionConnected.map((e) => e.compe).filter(Boolean)), [sessionConnected]);

  return (
    <div className="flex flex-col gap-7" data-marketplace-banks>
      <div className="rounded-2xl border border-hairline/50 bg-card px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className={GLYPH}>
            {statusIcon}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[14px] font-semibold text-ink">{statusTitle}</h2>
              <span className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                ready ? "bg-success/12 text-success" : "bg-control text-ink-secondary",
              )}>
                <span className={cn("size-1.5 rounded-full", ready ? "bg-success" : statusLoading ? "animate-pulse bg-ink-tertiary" : "bg-ink-tertiary")} aria-hidden="true" />
                {ready ? t("marketplace.banks.badgeReady") : t("marketplace.banks.badgeCatalog")}
              </span>
              {connectedCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-medium text-accent">
                  <Link2 size={11} aria-hidden="true" />
                  {t("marketplace.banks.connectionsCount", { count: connectedCount })}
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] leading-5 text-ink-secondary">{statusBody}</p>
            {status?.reason && !ready && !statusLoading && status.reason !== "backend_unavailable" && (
              <p className="mt-1 text-[12px] text-ink-tertiary">{t("marketplace.banks.statusReason", { reason: status.reason })}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void refreshStatus()}
            disabled={statusLoading}
            className={cn(PILL, PILL_TONE(false), "cursor-pointer disabled:cursor-default disabled:opacity-50")}
            aria-label={t("marketplace.banks.refresh")}
          >
            <RefreshCw size={13} className={cn(statusLoading && "animate-spin")} aria-hidden="true" />
            {t("marketplace.banks.refresh")}
          </button>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-ink-tertiary">
          <Landmark size={11} aria-hidden="true" />
          {t("marketplace.banks.poweredBy")}
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className={cn(
            "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] leading-5",
            notice.tone === "success" && "border-success/30 bg-success/10 text-success",
            notice.tone === "error" && "border-danger/30 bg-danger/10 text-danger",
            notice.tone === "info" && "border-hairline/50 bg-control/40 text-ink-secondary",
          )}
        >
          {notice.tone === "success" ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> : notice.tone === "error" ? <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> : <Link2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
          <p className="min-w-0 flex-1">{notice.text}</p>
          <button type="button" onClick={() => setNotice(null)} className="shrink-0 cursor-pointer rounded p-0.5 opacity-70 transition-opacity hover:opacity-100" aria-label={t("common.close")}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-9 min-w-[220px] flex-1 items-center gap-2.5 rounded-full bg-control/70 px-3.5 focus-within:ring-1 focus-within:ring-accent">
            <Search size={15} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("marketplace.banks.search")}
              aria-label={t("marketplace.banks.search")}
              className="min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-secondary focus:outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="cursor-pointer rounded p-0.5 text-ink-tertiary hover:text-ink" aria-label={t("common.close")}>
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </label>
          <span className="text-[12px] text-ink-tertiary">
            {t("marketplace.banks.showing", { shown: matchedCount, total })}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("marketplace.banks.filterLabel")}>
          {filterKinds.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setKindFilter(kind)}
              className={cn("cursor-pointer", PILL, PILL_TONE(kindFilter === kind))}
            >
              {t(bankKindKey(kind))}
            </button>
          ))}
        </div>
      </div>

      {filtered.map((group) => (
        <AppsSection key={group.kind} id={`marketplace-banks-${group.kind}`} title={t(group.labelKey)} note={String(group.banks.length)}>
          {group.banks.map((bank) => {
            const connected = connectedCompe.has(bank.compe);
            const pending = connectingBank === bank.compe;
            const disabled = !ready || (!!connectingBank && !pending);
            return (
              <div
                key={bank.compe}
                data-marketplace-bank={bank.compe}
                className={cn(TILE, "flex-row items-center gap-3")}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-control text-[12px] font-semibold tabular-nums text-ink-secondary">{bank.compe}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[14px] font-semibold leading-5 text-ink">{bank.short ?? bank.name}</span>
                    {connected && <Check size={13} strokeWidth={2.5} className="shrink-0 text-success" aria-label={t("marketplace.banks.badgeConnected")} />}
                  </div>
                  {bank.short && bank.short !== bank.name && (
                    <div className="truncate text-[13px] leading-[18px] text-ink-secondary">{bank.name}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void startConnect(bank)}
                  disabled={disabled}
                  title={!ready ? t("marketplace.banks.connectDisabledHint") : undefined}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-medium leading-5 transition-colors",
                    ready && !connectingBank
                      ? "cursor-pointer bg-ink text-app hover:opacity-90"
                      : pending
                        ? "cursor-wait bg-control/80 text-ink"
                        : "cursor-not-allowed bg-control/60 text-ink-tertiary",
                  )}
                >
                  {pending ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : connected ? <Check size={13} aria-hidden="true" /> : <Link2 size={13} aria-hidden="true" />}
                  {pending ? t("marketplace.banks.connecting") : connected ? t("marketplace.banks.connectAgain") : t("marketplace.banks.connect")}
                </button>
              </div>
            );
          })}
        </AppsSection>
      ))}
      {filtered.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <Landmark size={28} className="text-ink-tertiary/40" aria-hidden="true" />
          <p className="text-[13px] text-ink-secondary">{t("marketplace.banks.empty")}</p>
          <button type="button" onClick={() => { setQuery(""); setKindFilter("all"); }} className="cursor-pointer text-[13px] font-medium text-accent hover:underline">
            {t("marketplace.banks.clearFilters")}
          </button>
        </div>
      )}
    </div>
  );
}

/** The catalogue size, read once so the header and the tab agree. */
const BRAZILIAN_COUNT = bankShelf().reduce((sum, group) => sum + group.banks.length, 0);

export function MarketplacePage() {
  const { state, dispatch } = useStore();
  const { dragProps } = useCaptionChrome();
  const [active, setActive] = useState<MarketplaceTabId>("apps");
  const [hiring, setHiring] = useState<{ readyBotId?: string } | null>(null);
  const skillsOn = state.config?.features?.skillsLibrary === true;

  const hireExpert = (id: string) => {
    if (stoppedAtBotLimit(state)) return;
    // A paired device may not read the host's New bot defaults that the review is filled from.
    if (window.ogb?.remoteClient?.active) { dispatch({ type: "newBot" }); return; }
    setHiring({ readyBotId: expertReadyBotId(id) });
  };

  return (
    <main data-marketplace className="flex min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink animate-workspace-in">
      <header {...dragProps} className="flex shrink-0 flex-col gap-3 border-b border-hairline/40 px-6 py-3.5 max-md:pl-12">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">{t("marketplace.title")}</h1>
          <p className="min-w-0 truncate text-[13px] leading-5 text-ink-secondary">{t("marketplace.subtitle")}</p>
        </div>
        <TabBar active={active} onPick={setActive} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="@container flex flex-col gap-7 pt-1">
          {active === "apps" && <AppsTab onOpenApps={() => dispatch({ type: "togglePlugins", open: true })} />}
          {active === "plugins" && <PluginsTab onOpenApps={() => dispatch({ type: "togglePlugins", open: true, surface: "apps" })} />}
          {active === "experts" && <ExpertsTab onHire={hireExpert} />}
          {active === "crews" && <CrewsTab />}
          {active === "skills" && (
            skillsOn
              ? <SkillsSection />
              : (
                <p data-marketplace-skills-off className="rounded-2xl border border-hairline/50 bg-card px-4 py-4 text-[13px] text-ink-secondary sm:px-5">
                  {t("marketplace.skills.disabled")}
                </p>
              )
          )}
          {active === "banks" && <BanksTab />}
        </div>
      </div>
      {hiring && createPortal(
        <NewBotDialog
          readyBotId={hiring.readyBotId}
          onClose={() => setHiring(null)}
          onCreated={(bot) => {
            setHiring(null);
            dispatch({ type: "select", id: bot.id });
          }}
        />,
        document.body,
      )}
    </main>
  );
}
