import { useMemo, useState, type FormEvent } from "react";
import { CalendarClock } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import {
  earliestScheduleMs,
  isScheduledSendAt,
  parseScheduleDateTimeLocal,
  scheduleDateTimeLocalValue,
  scheduleMessage,
  type ScheduleMessageInput,
  type ScheduledMessage,
} from "@/lib/scheduled";

export type ScheduleTarget = Pick<ScheduleMessageInput, "kind" | "botId" | "groupId" | "threadId"> & {
  /** What the person calls this conversation, shown so the dialog says where the message goes. */
  label?: string;
};

/**
 * The "send later" dialog: a message plus a local date-time, posted to /api/scheduled-messages. It renders inline
 * (a fixed overlay, no portal) so it can mount anywhere a composer menu can reach it.
 */
export function ScheduleSendDialog({
  target,
  initialText = "",
  onClose,
  onScheduled,
  schedule = scheduleMessage,
}: {
  target: ScheduleTarget;
  initialText?: string;
  onClose: () => void;
  onScheduled?: (record: ScheduledMessage) => void;
  schedule?: (input: ScheduleMessageInput) => Promise<ScheduledMessage>;
}) {
  const [text, setText] = useState(initialText);
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const min = useMemo(() => scheduleDateTimeLocalValue(earliestScheduleMs(Date.now())), []);
  const sendAt = parseScheduleDateTimeLocal(when);
  const ready = Boolean(text.trim()) && sendAt !== null && isScheduledSendAt(sendAt, Date.now());

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy || sendAt === null) return;
    setBusy(true);
    setError("");
    try {
      const record = await schedule({
        kind: target.kind,
        ...(target.botId ? { botId: target.botId } : {}),
        ...(target.groupId ? { groupId: target.groupId } : {}),
        ...(target.threadId ? { threadId: target.threadId } : {}),
        text: text.trim(),
        sendAt,
      });
      onScheduled?.(record);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  };

  return (
    <div className="ui-scrim fixed inset-0 z-[60] flex items-center justify-center p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-send-title"
        onSubmit={(event) => void submit(event)}
        className="ui-modal flex w-full max-w-[440px] flex-col gap-4 p-5 text-ink shadow-2xl"
      >
        <header className="flex items-center gap-2.5">
          <CalendarClock size={18} aria-hidden="true" className="shrink-0 text-ink-secondary" />
          <h2 id="schedule-send-title" className="text-[16px] font-semibold">{t("scheduled.dialog.title")}</h2>
        </header>
        {target.label && <p className="-mt-2 truncate text-[13px] text-ink-secondary">{target.label}</p>}
        <label className="flex flex-col gap-1.5 text-[13px]">
          <span className="font-medium">{t("scheduled.dialog.message")}</span>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={4}
            autoFocus
            className="w-full resize-y rounded-xl border border-hairline/40 bg-transparent px-3 py-2 text-[14px] outline-none focus-visible:border-accent/60"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px]">
          <span className="font-medium">{t("scheduled.dialog.when")}</span>
          <input
            type="datetime-local"
            value={when}
            min={min}
            onChange={(event) => setWhen(event.target.value)}
            className="w-full rounded-xl border border-hairline/40 bg-transparent px-3 py-2 text-[14px] outline-none focus-visible:border-accent/60"
          />
        </label>
        {when && sendAt !== null && !isScheduledSendAt(sendAt, Date.now()) && (
          <p role="alert" className="text-[13px] text-danger">{t("scheduled.dialog.invalidTime")}</p>
        )}
        {error && <p role="alert" className="text-[13px] text-danger">{error || t("scheduled.dialog.error")}</p>}
        <footer className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="ui-button rounded-full px-4">{t("scheduled.dialog.cancel")}</button>
          <button
            type="submit"
            disabled={!ready || busy}
            className={cn("ui-button ui-button-primary rounded-full px-4", (!ready || busy) && "opacity-50")}
          >
            {busy ? t("scheduled.dialog.scheduling") : t("scheduled.dialog.confirm")}
          </button>
        </footer>
      </form>
    </div>
  );
}
