import { useCallback, useEffect, useState } from "react";
import { CalendarClock, RefreshCw, X } from "lucide-react";

import { t } from "@/lib/i18n";
import {
  cancelScheduledMessage,
  listScheduledMessages,
  type ScheduledMessage,
} from "@/lib/scheduled";

const whenLabel = (ms: number) => new Date(ms).toLocaleString();

/** The rows themselves, presentational: pending messages with a cancel action, then a history disclosure. */
export function ScheduledMessageList({
  records,
  busyId,
  onCancel,
}: {
  records: ScheduledMessage[];
  busyId?: string | null;
  onCancel?: (id: string) => void;
}) {
  const pending = records.filter((record) => record.status === "pending");
  const settled = records.filter((record) => record.status !== "pending");
  return (
    <>
      {pending.length > 0 && (
        <ul className="flex flex-col gap-2">
          {pending.map((record) => (
            <li key={record.id} className="flex items-start gap-3 rounded-xl border border-hairline/40 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[14px]">{record.text}</p>
                <p className="mt-0.5 text-[12px] text-ink-secondary">
                  {t("scheduled.panel.sendsAt", { when: whenLabel(record.sendAt) })}
                </p>
              </div>
              {onCancel && (
                <button
                  type="button"
                  disabled={busyId === record.id}
                  onClick={() => onCancel(record.id)}
                  className="ui-button shrink-0 rounded-full px-3 py-1 text-[13px]"
                >
                  {t("scheduled.panel.cancel")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        <details className="text-[13px]">
          <summary className="cursor-pointer text-ink-secondary">{t("scheduled.panel.history", { count: settled.length })}</summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {settled.map((record) => (
              <li key={record.id} className="flex items-baseline gap-2 text-ink-secondary">
                <span className="shrink-0 text-[12px]">
                  {record.status === "sent"
                    ? t("scheduled.panel.sentAt", { when: whenLabel(record.sentAt ?? record.sendAt) })
                    : t("scheduled.panel.canceled")}
                </span>
                <span className="min-w-0 truncate">{record.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/**
 * The scheduled-messages list: everything this person can see that is pending, recently sent or canceled, with a
 * cancel action on pending rows. Loads on mount and on Refresh; there is no push channel for this list yet, so a
 * row sent by the sweep disappears on the next load.
 */
export function ScheduledMessagesPanel({
  onClose,
  list = listScheduledMessages,
  cancel = cancelScheduledMessage,
}: {
  onClose?: () => void;
  list?: () => Promise<ScheduledMessage[]>;
  cancel?: (id: string) => Promise<ScheduledMessage>;
}) {
  const [records, setRecords] = useState<ScheduledMessage[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    list()
      .then((rows) => {
        setRecords(rows);
        setError("");
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)));
  }, [list]);

  useEffect(load, [load]);

  const cancelOne = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setError("");
    try {
      await cancel(id);
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label={t("scheduled.panel.title")} className="flex flex-col gap-3 p-4">
      <header className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <CalendarClock size={16} aria-hidden="true" className="text-ink-secondary" />
          {t("scheduled.panel.title")}
        </h2>
        <div className="flex items-center gap-1">
          <button type="button" onClick={load} className="ui-button rounded-full px-3 py-1 text-[13px]" aria-label={t("scheduled.panel.refresh")}>
            <RefreshCw size={14} aria-hidden="true" />
          </button>
          {onClose && (
            <button type="button" onClick={onClose} className="ui-button rounded-full px-3 py-1" aria-label={t("scheduled.panel.close")}>
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
      {records === null && !error && <p className="text-[13px] text-ink-secondary">{t("scheduled.panel.loading")}</p>}
      {records !== null && records.length === 0 && (
        <p className="text-[13px] text-ink-secondary">{t("scheduled.panel.empty")}</p>
      )}
      {records !== null && records.length > 0 && (
        <ScheduledMessageList records={records} busyId={busyId} onCancel={(id) => void cancelOne(id)} />
      )}
    </section>
  );
}
