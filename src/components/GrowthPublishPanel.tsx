import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Loader2, RefreshCw } from "lucide-react";

import { t } from "@/lib/i18n";
import {
  growthCampaign, growthChannels, growthMetrics, growthPosts, growthPublish, postizErrorText,
} from "@/lib/postiz";
import {
  campaignVerdicts, isVideoChannel, metricViews, type GrowthChannel, type GrowthMetrics, type GrowthPost, type GrowthPublishType, type GrowthVerdict,
} from "@/lib/growth-posts";

const pill = "inline-flex h-7 items-center justify-center gap-2 rounded-full bg-control/80 px-3 text-[13px] font-medium leading-5 text-ink transition-colors hover:bg-raised-hover disabled:opacity-40";
const field = "h-8 w-full min-w-0 rounded-lg bg-inset px-2.5 text-[13px] text-ink placeholder:text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent/50";
const label = "text-[12px] font-medium text-ink-secondary";

const VERDICT_KEY: Record<GrowthVerdict, string> = {
  scale: "growth.verdict.scale",
  kill: "growth.verdict.kill",
  hold: "growth.verdict.hold",
  pending: "growth.verdict.pending",
};

function verdictTone(verdict: GrowthVerdict): string {
  if (verdict === "scale") return "text-success";
  if (verdict === "kill") return "text-danger";
  return "text-ink-secondary";
}

/** One row of the campaign textarea: `video-url` or `video-url | caption`. */
function parseVariantLine(line: string, index: number) {
  const [url, ...rest] = line.split("|");
  const trimmed = url.trim();
  if (!trimmed) return null;
  return { key: `v${index + 1}`, caption: rest.join("|").trim() || trimmed, media: { url: trimmed } };
}

/** The growth slice on Postiz: publish video posts to connected channels and read their performance back.
 * Needs the Postiz organisation API key (a sign-in alone answers needs_key). Not mounted by the shell — the
 * parent places it where the growth surface lives. */
export function GrowthPublishPanel() {
  const [channels, setChannels] = useState<GrowthChannel[] | null>(null);
  const [channelsError, setChannelsError] = useState<string | null>(null);
  const [integrationId, setIntegrationId] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [publishType, setPublishType] = useState<GrowthPublishType>("now");
  const [publishAt, setPublishAt] = useState("");
  const [busy, setBusy] = useState<"publish" | "campaign" | "posts" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [campaignLines, setCampaignLines] = useState("");
  const [spacing, setSpacing] = useState("60");
  const [posts, setPosts] = useState<GrowthPost[] | null>(null);
  const [metrics, setMetrics] = useState<Record<string, GrowthMetrics | null>>({});

  const videoChannels = useMemo(() => (channels ?? []).filter((channel) => !channel.disabled && isVideoChannel(channel)), [channels]);
  const instagramChannels = useMemo(() => videoChannels.filter((channel) => channel.identifier.startsWith("instagram")), [videoChannels]);

  const loadChannels = useCallback(async () => {
    setChannelsError(null);
    try {
      const list = await growthChannels();
      setChannels(list);
      setIntegrationId((current) => current || instagramChannels[0]?.id || videoChannels[0]?.id || "");
    } catch (cause) {
      setChannelsError(postizErrorText(cause, ""));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void loadChannels(); }, [loadChannels]);

  const selected = videoChannels.find((channel) => channel.id === integrationId);

  const publish = async () => {
    const url = videoUrl.trim();
    if (!selected || !url || busy) return;
    setBusy("publish");
    setError(null);
    setNotice(null);
    try {
      const date = publishType === "schedule" && publishAt ? new Date(publishAt).toISOString() : undefined;
      const answer = await growthPublish({
        type: publishType,
        ...(date ? { date } : {}),
        items: [{ integrationId: selected.id, caption: caption.trim() || undefined, media: [{ url }] }],
      });
      setNotice(t("growth.published", { count: answer.postIds.length }));
      setVideoUrl("");
      setCaption("");
    } catch (cause) {
      setError(postizErrorText(cause, ""));
    } finally {
      setBusy(null);
    }
  };

  const runCampaign = async () => {
    if (!selected || busy) return;
    const variants = campaignLines.split("\n").map(parseVariantLine).filter((variant): variant is NonNullable<typeof variant> => variant !== null);
    if (variants.length === 0) return setError(t("growth.campaignEmpty"));
    setBusy("campaign");
    setError(null);
    setNotice(null);
    try {
      const answer = await growthCampaign({
        integrationId: selected.id,
        type: publishType,
        ...(publishType === "schedule" && publishAt ? { startAt: new Date(publishAt).toISOString() } : {}),
        spacingMinutes: Math.max(1, Math.floor(Number(spacing) || 60)),
        postType: selected.identifier.startsWith("instagram") ? "post" : undefined,
        variants,
      });
      const ok = answer.posts.filter((post) => post.ok).length;
      const failed = answer.posts.filter((post) => !post.ok);
      setNotice(t("growth.campaignDone", { ok, failed: failed.length }));
      if (failed.length > 0) setError(failed.map((post) => `${post.key}: ${post.error ?? post.code ?? "?"}`).join(" · "));
      setCampaignLines("");
    } catch (cause) {
      setError(postizErrorText(cause, ""));
    } finally {
      setBusy(null);
    }
  };

  const refreshPosts = async () => {
    if (busy) return;
    setBusy("posts");
    setError(null);
    try {
      const list = await growthPosts();
      setPosts(list);
      const measured: Record<string, GrowthMetrics | null> = {};
      for (const post of list.filter((entry) => entry.state === "PUBLISHED").slice(0, 25)) {
        measured[post.id] = await growthMetrics(post.id, 7).catch(() => null);
      }
      setMetrics(measured);
    } catch (cause) {
      setError(postizErrorText(cause, ""));
    } finally {
      setBusy(null);
    }
  };

  const verdicts = useMemo(() => campaignVerdicts(
    Object.entries(metrics).map(([postId, value]) => ({ postId, metrics: value })),
  ), [metrics]);
  const verdictOf = (postId: string) => verdicts.find((entry) => entry.postId === postId)?.verdict ?? "pending";

  return (
    <div data-growth-panel className="flex min-w-0 flex-col gap-3 rounded-xl px-2 py-2">
      <div className="flex items-center gap-2">
        <span className="text-[14px] font-semibold leading-5 text-ink">{t("growth.title")}</span>
        <button type="button" onClick={() => void refreshPosts()} disabled={busy !== null} className={pill} aria-label={t("growth.refresh")}>
          {busy === "posts" ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} aria-hidden="true" />}
        </button>
      </div>

      {channels === null && !channelsError && <p className="text-[12px] text-ink-secondary"><Loader2 size={12} className="mr-1 inline animate-spin" />{t("common.checking")}</p>}
      {channelsError && <p role="alert" className="text-[12px] text-danger">{channelsError}</p>}
      {channels !== null && videoChannels.length === 0 && <p className="text-[12px] text-ink-secondary">{t("growth.noChannels")}</p>}

      {videoChannels.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={label}>{t("growth.channel")}</span>
          <select value={integrationId} onChange={(event) => setIntegrationId(event.target.value)} className={field}>
            {instagramChannels.length > 0 && <optgroup label="Instagram">{instagramChannels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}{channel.profile ? ` · ${channel.profile}` : ""}</option>)}</optgroup>}
            {videoChannels.filter((channel) => !channel.identifier.startsWith("instagram")).map((channel) => <option key={channel.id} value={channel.id}>{channel.name} · {channel.identifier}</option>)}
          </select>
        </label>
      )}

      {selected && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className={label}>{t("growth.videoUrl")}</span>
              <input type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://…/clip.mp4" className={field} />
            </label>
            <div className="flex flex-col gap-1">
              <span className={label}>{t("growth.when")}</span>
              <select value={publishType} onChange={(event) => setPublishType(event.target.value as GrowthPublishType)} className={field}>
                <option value="now">{t("growth.now")}</option>
                <option value="schedule">{t("growth.schedule")}</option>
                <option value="draft">{t("growth.draft")}</option>
              </select>
            </div>
          </div>
          {publishType === "schedule" && (
            <input type="datetime-local" value={publishAt} onChange={(event) => setPublishAt(event.target.value)} className={field} aria-label={t("growth.when")} />
          )}
          <input type="text" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder={t("growth.caption")} className={field} />
          <button type="button" onClick={() => void publish()} disabled={busy !== null || !videoUrl.trim()} className={pill}>
            {busy === "publish" ? <Loader2 size={14} className="animate-spin" /> : t("growth.publish")}
          </button>
        </div>
      )}

      {selected && (
        <details className="rounded-lg bg-inset/60 px-2.5 py-2">
          <summary className="cursor-pointer text-[12px] font-medium text-ink-secondary">{t("growth.campaignTitle")}</summary>
          <div className="mt-2 flex flex-col gap-2">
            <p className="text-[12px] leading-relaxed text-ink-secondary">{t("growth.campaignHelp")}</p>
            <textarea value={campaignLines} onChange={(event) => setCampaignLines(event.target.value)} rows={5}
              placeholder={"https://…/hook-a.mp4 | caption A\nhttps://…/hook-b.mp4 | caption B"} className={`${field} h-auto py-2 font-mono text-[12px]`} />
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className={label}>{t("growth.spacing")}</span>
                <input type="number" min={1} value={spacing} onChange={(event) => setSpacing(event.target.value)} className={field} />
              </label>
              {publishType === "schedule" && (
                <label className="flex flex-col gap-1">
                  <span className={label}>{t("growth.startAt")}</span>
                  <input type="datetime-local" value={publishAt} onChange={(event) => setPublishAt(event.target.value)} className={field} />
                </label>
              )}
            </div>
            <button type="button" onClick={() => void runCampaign()} disabled={busy !== null || !campaignLines.trim()} className={pill}>
              {busy === "campaign" ? <Loader2 size={14} className="animate-spin" /> : t("growth.runCampaign")}
            </button>
          </div>
        </details>
      )}

      {notice && <p role="status" className="flex items-center gap-1.5 text-[12px] text-success"><Check size={12} aria-hidden="true" />{notice}</p>}
      {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}

      {posts !== null && (
        <div className="flex flex-col gap-1">
          <span className={label}>{t("growth.results")}</span>
          {posts.length === 0 && <p className="text-[12px] text-ink-secondary">{t("growth.noPosts")}</p>}
          {posts.slice(0, 15).map((post) => {
            const metric = metrics[post.id];
            const verdict = verdictOf(post.id);
            return (
              <div key={post.id} className="flex items-center gap-2 rounded-lg bg-inset/50 px-2 py-1.5 text-[12px]">
                <span className={`shrink-0 font-medium ${post.state === "ERROR" ? "text-danger" : post.state === "PUBLISHED" ? "text-success" : "text-ink-secondary"}`}>{post.state}</span>
                <span className="min-w-0 flex-1 truncate text-ink">{post.content || post.id}</span>
                {metric && <span className="shrink-0 text-ink-secondary">{metricViews(metric).toLocaleString()} {t("growth.views").toLowerCase()}</span>}
                {metric && <span className={`shrink-0 font-medium ${verdictTone(verdict)}`}>{t(VERDICT_KEY[verdict])}</span>}
                {post.releaseURL && <a href={post.releaseURL} target="_blank" rel="noopener noreferrer" className="shrink-0 text-accent-text underline underline-offset-2">↗</a>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
