import { t } from "@/lib/i18n";
import { NotificationRows } from "../NotificationSettingsRows";
import { AgentNotificationMatrix } from "../notifications/AgentNotificationMatrix";
import { Card } from "../SettingsPrimitives";

export function NotificationsTab() {
  return (
    <Card title={t("settings.notifications.whatYouHear")} subtitle={t("settings.notifications.allDevices")}>
      <NotificationRows />
      <div className="mt-6 flex flex-col">
        <AgentNotificationMatrix />
      </div>
    </Card>
  );
}
