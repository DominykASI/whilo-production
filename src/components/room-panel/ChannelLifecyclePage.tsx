// Leaving a channel, and the archive of everything left. This is the channel menu's leave flow plus the archived
// list, built over `src/lib/channel-lifecycle.ts` — the same rules the reference uses: a room anyone may rejoin
// leaves with an undo window, one they cannot get back into asks first, and the archive is searchable and
// restorable. What is shown is exactly what `leaveKindFor` and `restorableArchived` would decide.

import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, LogOut, Search } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { archivedChannels, canArchiveChannel, channelArchived } from "@/lib/channel-archive";
import { NOTICE_CATEGORIES, type NoticeCategory } from "@/lib/notice-categories";
import { setChannelNoticeOverride, useChannelNoticeMap } from "@/lib/channel-notice-prefs";
import {
  canUndoLeave,
  leaveKindFor,
  restorableArchived,
  undoWindowLabel,
  type ArchivedItem,
} from "@/lib/channel-lifecycle";
import { useStore, type Group } from "@/state/store";
import { buttonCls, Card, RowText } from "../bot-panel/rows";

/** Every archived task, as the archive list reads it: one row per thread the person put away. */
function archivedRows(groups: readonly Group[]): ArchivedItem[] {
  const rows: ArchivedItem[] = [];
  for (const group of groups) {
    for (const task of group.tasks ?? []) {
      if (task.archivedAt === null || task.archivedAt === undefined) continue;
      rows.push({ groupId: group.id, name: task.title, archivedAt: task.archivedAt });
    }
  }
  return rows;
}

const NOTICE_COPY: Record<NoticeCategory, { title: Parameters<typeof t>[0]; subtitle: Parameters<typeof t>[0] }> = {
  needsYou: { title: "settings.noticeCategories.needsYou.title", subtitle: "settings.noticeCategories.needsYou.subtitle" },
  replies: { title: "settings.noticeCategories.replies.title", subtitle: "settings.noticeCategories.replies.subtitle" },
  mentions: { title: "settings.noticeCategories.mentions.title", subtitle: "settings.noticeCategories.mentions.subtitle" },
  routines: { title: "settings.noticeCategories.routines.title", subtitle: "settings.noticeCategories.routines.subtitle" },
  spend: { title: "settings.noticeCategories.spend.title", subtitle: "settings.noticeCategories.spend.subtitle" },
};

export function ChannelLifecyclePage({ group }: { group: Group }) {
  const { state, dispatch } = useStore();
  const [query, setQuery] = useState("");
  const [leavingAt, setLeavingAt] = useState<number | null>(null);
  const channelNoticeMap = useChannelNoticeMap();
  const channelNotices = channelNoticeMap[group.id] ?? {};

  const kind = leaveKindFor({ accessMode: group.accessMode ?? "public", isMember: true });
  const archived = useMemo(() => restorableArchived(archivedRows(state.groups), query), [state.groups, query]);
  const archivedRooms = useMemo(() => archivedChannels(state.groups), [state.groups]);
  const archivable = canArchiveChannel(group);
  const archivedNow = channelArchived(group);
  const canUndo = leavingAt !== null && canUndoLeave({ at: leavingAt }, Date.now());

  const leave = () => {
    if (kind === "immediate") return;
    if (kind === "undo") {
      setLeavingAt(Date.now());
      dispatch({ type: "deleteGroup", groupId: group.id });
    }
  };

  return (
    <div data-channel-lifecycle className="flex flex-col gap-3">
      <Card>
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <LogOut size={15} className="text-ink-secondary" />
          <RowText title={t("channelLifecycle.leave")} hint={t(`channelLifecycle.leave.${kind}`)} />
        </div>
        <div className="px-3.5 pb-3">
          <button
            type="button"
            data-channel-leave
            disabled={kind === "immediate"}
            onClick={leave}
            className={cn(buttonCls, "w-full justify-center text-red-600 disabled:opacity-50")}
          >
            {t("channelLifecycle.leave.action")}
          </button>
          {kind === "undo" && (
            <p className="mt-1.5 text-center text-[11px] text-ink-secondary">
              {t("channelLifecycle.leave.undoHint", { seconds: undoWindowLabel() })}
            </p>
          )}
        </div>
      </Card>

      {canUndo && (
        <div data-channel-leave-undo className="rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-ink">
          {t("channelLifecycle.leave.undoAvailable")}
        </div>
      )}

      {archivable && (
        <Card>
          <div className="flex items-center gap-2 px-3.5 py-2.5">
            <Archive size={15} className="text-ink-secondary" />
            <RowText
              title={t(archivedNow ? "channelArchive.unarchive" : "channelArchive.archive")}
              hint={t(archivedNow ? "channelArchive.unarchive.hint" : "channelArchive.archive.hint")}
            />
          </div>
          <div className="px-3.5 pb-3">
            <button
              type="button"
              data-channel-archive-toggle
              onClick={() =>
                dispatch({
                  type: "patchGroup",
                  groupId: group.id,
                  patch: { archivedAt: archivedNow ? null : Date.now() },
                })
              }
              className={cn(buttonCls, "w-full justify-center")}
            >
              {t(archivedNow ? "channelArchive.unarchive.action" : "channelArchive.archive.action")}
            </button>
          </div>
        </Card>
      )}

      <Card data-channel-notice-overrides>
        <div className="px-3.5 py-2.5">
          <RowText title={t("channelNotice.title")} hint={t("channelNotice.hint")} />
        </div>
        <div className="flex flex-col px-3.5 pb-2">
          {NOTICE_CATEGORIES.map((category) => {
            const copy = NOTICE_COPY[category];
            const on = channelNotices[category] !== false;
            return (
              <label key={category} className="flex items-center justify-between gap-3 border-t border-ink/5 py-2 first:border-t-0">
                <span className="min-w-0">
                  <span className="block text-[12px] text-ink">{t(copy.title)}</span>
                  <span className="block text-[11px] text-ink-secondary">{t(copy.subtitle)}</span>
                </span>
                <input
                  type="checkbox"
                  data-channel-notice={category}
                  checked={on}
                  onChange={(e) => setChannelNoticeOverride(group.id, category, e.target.checked)}
                />
              </label>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <ArchiveRestore size={15} className="text-ink-secondary" />
          <RowText title={t("channelArchive.title")} hint={t("channelArchive.hint")} />
        </div>
        <div data-archived-channels className="flex flex-col px-3.5 pb-2">
          {archivedRooms.length === 0 ? (
            <p className="py-2 text-[12px] text-ink-secondary">{t("channelArchive.empty")}</p>
          ) : (
            archivedRooms.map((room) => (
              <div key={room.id} className="flex items-center justify-between gap-2 border-t border-ink/5 py-2 first:border-t-0">
                <span className="min-w-0 truncate text-[12px] text-ink">{room.name}</span>
                <button
                  type="button"
                  data-archived-channel-restore={room.id}
                  onClick={() => dispatch({ type: "patchGroup", groupId: room.id, patch: { archivedAt: null } })}
                  className="shrink-0 text-[11px] font-medium text-blue-600"
                >
                  {t("channelArchive.restore")}
                </button>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <ArchiveRestore size={15} className="text-ink-secondary" />
          <RowText title={t("channelLifecycle.archive")} hint={t("channelLifecycle.archive.hint")} />
        </div>
        <div className="relative px-3.5 pb-1.5">
          <Search size={13} className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-ink-secondary" />
          <input
            data-channel-archive-search
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("channelLifecycle.archive.search")}
            className="w-full rounded-lg bg-black/[0.04] py-1.5 pl-7 pr-2.5 text-[12px] text-ink outline-none placeholder:text-ink-secondary dark:bg-white/[0.06]"
          />
        </div>
        <div data-channel-archive-list className="flex flex-col px-3.5 pb-2">
          {archived.length === 0 ? (
            <p className="py-2 text-[12px] text-ink-secondary">{t("channelLifecycle.archive.empty")}</p>
          ) : (
            archived.map((item) => (
              <div key={`${item.groupId}:${item.name}:${item.archivedAt}`} className="flex items-center justify-between gap-2 border-t border-ink/5 py-2 first:border-t-0">
                <span className="min-w-0 truncate text-[12px] text-ink">{item.name}</span>
                <button
                  type="button"
                  data-channel-restore={item.groupId}
                  onClick={() =>
                    dispatch({
                      type: "archiveGroupTask",
                      groupId: item.groupId,
                      threadId: (state.groups.find((g) => g.id === item.groupId)?.tasks ?? []).find((task) => task.title === item.name && task.archivedAt === item.archivedAt)?.threadId ?? "",
                      archivedAt: null,
                    })
                  }
                  className="shrink-0 text-[11px] font-medium text-blue-600"
                >
                  {t("channelLifecycle.archive.restore")}
                </button>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}