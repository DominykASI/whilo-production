import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import {
  setFinishedNotifications,
  setNotificationFeed,
  setNotificationSounds,
  useFinishedNotifications,
  useNotificationFeed,
  useNotificationSounds,
} from "@/lib/notification-preferences";
import { requestNotificationPermission } from "@/lib/notify";
import { NOTICE_CATEGORIES, type NoticeCategory } from "@/lib/notice-categories";
import { setNoticeChoice, useNoticeChoice } from "@/lib/notice-prefs";
import type { LocaleKey } from "@/locales";
import { SettingRow, Switch } from "./SettingsPrimitives";
import { ActionSoundsRow, TaskSoundRow } from "./SoundSettingsRows";
import { AgentNotificationMatrix } from "./notifications/AgentNotificationMatrix";

export function NotificationRows({ simple = false }: { simple?: boolean }) {
  return (
    <>
      <DeviceNotificationsRow simple={simple} />
      <NotificationSoundsRow simple={simple} />
      <TaskSoundRow />
      <ActionSoundsRow />
      <NotificationFeedRow simple={simple} />
      {!simple && (
        <>
          <NoticeCategoryRows />
          <AgentNotificationMatrix />
        </>
      )}
    </>
  );
}

/** One switch per kind of notice: what becomes a banner or a sound. The inbox keeps everything regardless. */
const NOTICE_COPY: Record<NoticeCategory, { title: LocaleKey; subtitle: LocaleKey }> = {
  needsYou: { title: "settings.noticeCategories.needsYou.title", subtitle: "settings.noticeCategories.needsYou.subtitle" },
  replies: { title: "settings.noticeCategories.replies.title", subtitle: "settings.noticeCategories.replies.subtitle" },
  mentions: { title: "settings.noticeCategories.mentions.title", subtitle: "settings.noticeCategories.mentions.subtitle" },
  routines: { title: "settings.noticeCategories.routines.title", subtitle: "settings.noticeCategories.routines.subtitle" },
  spend: { title: "settings.noticeCategories.spend.title", subtitle: "settings.noticeCategories.spend.subtitle" },
};

export function NoticeCategoryRows() {
  const choice = useNoticeChoice();
  return (
    <>
      {NOTICE_CATEGORIES.map((category) => {
        const on = choice[category] !== false;
        const copy = NOTICE_COPY[category];
        return (
          <SettingRow key={category} title={t(copy.title)} subtitle={t(copy.subtitle)}>
            <Switch
              checked={on}
              aria-label={t(copy.title)}
              onClick={() => setNoticeChoice(category, !on)}
            />
          </SettingRow>
        );
      })}
    </>
  );
}

const currentPermission = (): NotificationPermission => (typeof Notification !== "undefined" ? Notification.permission : "default");

/** A browser shows nothing until it is asked from a click; the person may also change the site permission elsewhere. */
export function DeviceNotificationsRow({ simple = false }: { simple?: boolean }) {
  const [permission, setPermission] = useState(currentPermission);
  const enabled = useFinishedNotifications();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setPermission(currentPermission());
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  if (typeof Notification === "undefined") return null;

  const blocked = permission === "denied";
  const toggle = async () => {
    if (permission === "granted") return setFinishedNotifications(!enabled);
    const next = await requestNotificationPermission();
    if (!next) return;
    setPermission(next);
    if (next === "granted") setFinishedNotifications(true);
  };

  return (
    <SettingRow
      title={t("settings.deviceNotifications.title")}
      subtitle={t(blocked ? "settings.deviceNotifications.blocked" : simple ? "settings.simple.deviceNotifications" : "settings.deviceNotifications.subtitle")}
    >
      <Switch
        checked={permission === "granted" && enabled}
        disabled={blocked}
        aria-label={t("settings.deviceNotifications.show")}
        onClick={() => void toggle()}
      />
    </SettingRow>
  );
}

export function NotificationSoundsRow({ simple = false }: { simple?: boolean }) {
  const enabled = useNotificationSounds();
  return (
    <SettingRow title={t("settings.notificationSounds.title")} subtitle={t(simple ? "settings.simple.notificationSounds" : "settings.notificationSounds.subtitle")}>
      <Switch
        checked={enabled}
        aria-label={t("settings.notificationSounds.play")}
        onClick={() => setNotificationSounds(!enabled)}
      />
    </SettingRow>
  );
}

export function NotificationFeedRow({ simple = false }: { simple?: boolean }) {
  const enabled = useNotificationFeed();
  return (
    <SettingRow title={t("settings.notificationFeed.title")} subtitle={t(simple ? "settings.simple.notificationFeed" : "settings.notificationFeed.subtitle")}>
      <Switch
        checked={enabled}
        aria-label={t("settings.notificationFeed.show")}
        onClick={() => setNotificationFeed(!enabled)}
      />
    </SettingRow>
  );
}
