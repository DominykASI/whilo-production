import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, GitBranch, Loader2, Plus } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { MENU_ITEM, MENU_ITEM_SEPARATOR, MENU_SHEET } from "@/components/menu-recipe";
import { sideThreadState, type SideThreadState } from "@/lib/side-threads";
import type { Task } from "@/state/store";
import { useSideThreads, type SideThreadsModel } from "./use-side-threads";

const ITEM_CLASS = `${MENU_ITEM} text-ink hover:bg-menu-hover [&>svg]:text-ink-secondary`;

function StateDot({ state }: { state: SideThreadState }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        state === "waiting" && "bg-warning",
        state === "working" && "bg-success",
        state === "unread" && "bg-accent",
        state === "idle" && "bg-transparent",
      )}
    />
  );
}

function ThreadRow({ task, active, onOpen }: { task: Task; active: boolean; onOpen: () => void }) {
  const state = sideThreadState(task);
  return (
    <button
      type="button"
      role="menuitem"
      aria-current={active ? "true" : undefined}
      onClick={onOpen}
      className={cn(ITEM_CLASS, "justify-between gap-2", active && "bg-raised/60")}
    >
      <span className="flex min-w-0 items-center gap-2">
        <StateDot state={state} />
        <span dir="auto" className={cn("truncate", task.unread && "font-semibold")}>{task.title}</span>
      </span>
      {state === "waiting" && <span className="shrink-0 text-[11px] text-warning">{t("task.waiting")}</span>}
    </button>
  );
}

/**
 * The side-threads surface for a bot's chat header: a branch button that opens
 * the named side threads (with their unread/working dots), a "new side thread"
 * row, and "back to main thread" while a side thread is on screen.
 * Mount next to the chat title in ChatView's header.
 */
export function SideThreadsMenu({ model, className }: { model: SideThreadsModel; className?: string }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const unread = model.threads.filter((task) => task.unread).length;
  const attention = model.threads.some((task) => sideThreadState(task) !== "idle");

  useEffect(() => {
    if (!at) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const close = (event: Event) => {
      if (!(event.target instanceof Node && menuRef.current?.contains(event.target))) setAt(null);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [at]);

  if (model.threads.length === 0 && !model.viewingSide) return null;

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (at) return setAt(null);
    const rect = event.currentTarget.getBoundingClientRect();
    setAt({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 260)),
      top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 320)),
    });
  };

  const run = (action: () => void) => () => {
    setAt(null);
    action();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={at !== null}
        title={t("st.menu.title")}
        aria-label={t("st.menu.title")}
        className={cn(
          "relative inline-flex size-7 items-center justify-center rounded-full text-ink-tertiary transition-colors hover:bg-ink/10 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
          className,
        )}
      >
        <GitBranch size={15} strokeWidth={1.5} aria-hidden="true" />
        {(unread > 0 || attention) && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute right-0.5 top-0.5 size-1.5 rounded-full",
              unread > 0 ? "bg-accent" : "bg-success",
            )}
          />
        )}
      </button>
      {at &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t("st.menu.title")}
            style={at}
            className={cn("fixed z-50 max-h-[320px] w-[248px] overflow-y-auto", MENU_SHEET)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setAt(null);
                buttonRef.current?.focus();
              }
            }}
          >
            <button type="button" role="menuitem" onClick={run(model.newSideThread)} className={ITEM_CLASS}>
              <Plus size={16} />
              {t("st.menu.new")}
            </button>
            {model.viewingSide && model.mainThreadId && (
              <button type="button" role="menuitem" onClick={run(model.backToMain)} className={ITEM_CLASS}>
                <ArrowLeft size={16} />
                {t("st.menu.backToMain")}
              </button>
            )}
            {model.threads.length > 0 && <div role="separator" className={MENU_ITEM_SEPARATOR} />}
            {model.threads.length === 0 ? (
              <div className="px-3 py-2 text-[12px] text-ink-tertiary">{t("st.menu.empty")}</div>
            ) : (
              model.threads.map((task) => (
                <ThreadRow
                  key={task.threadId}
                  task={task}
                  active={task.threadId === model.activeThreadId}
                  onOpen={run(() => model.open(task.threadId))}
                />
              ))
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * The slim bar above the transcript while a side thread is on screen: which
 * side thread this is, its live state, and the way back to the main thread.
 * Mount at the top of ChatView's message column.
 */
export function SideThreadBar({ model }: { model: SideThreadsModel }) {
  const task = model.activeSideThread;
  if (!model.viewingSide || !task) return null;
  const state = sideThreadState(task);
  return (
    <div
      role="status"
      className="mx-auto mb-2 flex w-fit max-w-full items-center gap-2 rounded-full border border-hairline/40 bg-card/80 px-3 py-1 text-[12px] text-ink-secondary backdrop-blur"
    >
      <GitBranch size={12} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
      <span className="shrink-0">{t("st.bar.label")}</span>
      <span dir="auto" className="max-w-[220px] truncate font-medium text-ink">{task.title}</span>
      {state === "working" && <Loader2 size={11} className="shrink-0 animate-spin text-success" aria-label={t("chat.activity.working")} />}
      {model.mainThreadId && (
        <button
          type="button"
          onClick={model.backToMain}
          className="shrink-0 rounded-full px-2 py-0.5 font-medium text-accent hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {t("st.bar.backToMain")}
        </button>
      )}
    </div>
  );
}

/** Convenience wrapper: builds the model from the store for the given bot. */
export function SideThreadsSurface({ bot }: { bot: Parameters<typeof useSideThreads>[0] }) {
  const model = useSideThreads(bot);
  return { model, menu: <SideThreadsMenu model={model} />, bar: <SideThreadBar model={model} /> };
}
