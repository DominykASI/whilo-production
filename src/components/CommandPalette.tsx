import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  BookOpen,
  Bot as BotIcon,
  Blocks,
  CalendarClock,
  Clock,
  Cloud,
  Flag,
  Folder,
  HardDrive,
  Keyboard,
  MessageSquare,
  MessagesSquare,
  Play,
  Plus,
  Search,
  Settings as SettingsIcon,
  SquarePen,
  SunMoon,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { api, openBot, openThread, useStore, type AppSettingsSection, type Bot, type Group } from "@/state/store";
import { rankByName } from "@/lib/palette-rank";
import { channelArchived } from "@/lib/channel-archive";
import { useShowThreads } from "@/lib/thread-preferences";
import { cn } from "@/lib/cn";
import type { SearchHit } from "@/lib/search-hit";
import { landOnSearchHit } from "@/lib/focus-message";
import { imeComposing } from "@/lib/send-key";
import { skillsLibraryEnabled } from "@/lib/feature-flags";
import { requestDriveDocOpen } from "@/lib/drive";
import { applyUiMode, readUiMode, subscribeUiMode } from "@/lib/ui-mode";
import { applySkin, readSkin, THEME_SKINS } from "@/lib/skins";
import { useRuntimeCapabilities } from "@/lib/runtime-capability";
import {
  pushPaletteRecent,
  readPaletteRecents,
  writePaletteRecents,
  type PaletteRecent,
} from "@/components/command-palette/recents";
import {
  REVEAL_SIDEBAR_SECTION_EVENT,
  matchGlobalItems,
  type GlobalSearchItem,
} from "@/lib/global-search";
import type { Routine } from "@/lib/routines";
import type { ScheduledMessage, SkillsLibrarySkillWire, WireDriveDoc, WireMission } from "../../shared/wire";
import { RAIL_ITEM_ICON, useRailActions } from "./SidebarRail";

interface PalettePage {
  id: string;
  label: string;
  icon: LucideIcon;
  keywords?: string;
  run: () => void;
}

type PaletteEntryKind =
  | "bot" | "room" | "message" | "thread" | "section" | "routine" | "skill"
  | "mission" | "drive" | "scheduled" | "page" | "settings" | "action";

/** One flat result row. `kind` says which payload field is set; the shared
 * GlobalSearchItem fields drive matching, the cap and nothing else. */
interface PaletteEntry extends GlobalSearchItem {
  kind: PaletteEntryKind;
  bot?: Bot;
  group?: Group;
  hit?: SearchHit;
  threadTarget?: { botId: string; threadId: string };
  sectionName?: string;
  routine?: Routine;
  skill?: SkillsLibrarySkillWire;
  mission?: WireMission;
  doc?: WireDriveDoc;
  record?: ScheduledMessage;
  page?: PalettePage;
  action?: PalettePage;
  settingsSection?: AppSettingsSection;
}

const OPEN_EVENT = "whilo:open-command-palette";

/** Settings sections the palette offers directly; SettingsModal resolves or
 * hides whatever this computer or account cannot use. */
const SETTINGS_TARGETS: Array<{ section: AppSettingsSection; labelKey: LocaleKey; keywords: string }> = [
  { section: "general", labelKey: "settings.section.general", keywords: "profile account name email about" },
  { section: "appearance", labelKey: "settings.section.appearance", keywords: "theme skin dark light color" },
  { section: "companion", labelKey: "settings.section.companion", keywords: "phone remote pair device" },
  { section: "engines", labelKey: "settings.section.engines", keywords: "models providers cli sign in" },
  { section: "connections", labelKey: "settings.section.connections", keywords: "api keys providers composio" },
  { section: "skills", labelKey: "settings.section.skills", keywords: "skills library commands" },
  { section: "computer", labelKey: "settings.section.computer", keywords: "desktop vm browser profiles" },
  { section: "logins", labelKey: "settings.section.logins", keywords: "passwords vault 2fa sign in" },
  { section: "usage", labelKey: "settings.section.usage", keywords: "tokens cost billing plan quota" },
  { section: "backups", labelKey: "settings.section.backups", keywords: "export import restore backup" },
  { section: "import", labelKey: "settings.section.import", keywords: "import migrate bring" },
  { section: "experimental", labelKey: "settings.section.experimental", keywords: "preview early features" },
];

/** Skins that read as dark, so the theme toggle knows which way to flip. */
const DARK_SKINS = new Set(["midnight", "foundry", "graphite", "dusk", "halloween"]);

interface RemoteSearchData {
  skills: SkillsLibrarySkillWire[];
  missions: WireMission[];
  driveDocs: WireDriveDoc[];
  scheduled: ScheduledMessage[];
}

const EMPTY_REMOTE: RemoteSearchData = { skills: [], missions: [], driveDocs: [], scheduled: [] };

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CommandPalette({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const railActions = useRailActions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [messageHits, setMessageHits] = useState<SearchHit[]>([]);
  const [remote, setRemote] = useState<RemoteSearchData | null>(null);
  const [cursor, setCursor] = useState(0);
  const [recents, setRecents] = useState<PaletteRecent[]>(() => readPaletteRecents());
  const selectedRef = useRef<HTMLButtonElement>(null);
  const lastRecordedRef = useRef("");
  const uiMode = useSyncExternalStore(subscribeUiMode, readUiMode, readUiMode);
  const capabilities = useRuntimeCapabilities();

  const selectedBot = state.bots.find((bot) => bot.id === state.selectedId && !bot.hidden);
  const selectedRoom = selectedBot ? undefined : state.groups.find((group) => group.id === state.selectedId && !channelArchived(group));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setMessageHits([]);
    setCursor(0);
  }, [open]);

  useEffect(() => {
    onOpenChange?.(open);
  }, [onOpenChange, open]);

  // The small per-user lists load once per open, like OpenBot's routine fetch;
  // keystrokes then filter them locally instead of refetching.
  useEffect(() => {
    if (!open) {
      setRemote(null);
      return;
    }
    let alive = true;
    const settle = <T,>(request: Promise<T>, fallback: T) => request.catch(() => fallback);
    void Promise.all([
      settle(api("/api/skills-library").then((body: { skills?: SkillsLibrarySkillWire[] }) => body?.skills ?? []), [] as SkillsLibrarySkillWire[]),
      settle(api("/api/missions").then((body: { missions?: WireMission[] }) => body?.missions ?? []), [] as WireMission[]),
      settle(api("/api/drive").then((body: { docs?: WireDriveDoc[] }) => body?.docs ?? []), [] as WireDriveDoc[]),
      settle(
        api("/api/scheduled-messages")
          .then((body: { scheduledMessages?: ScheduledMessage[] }) => body?.scheduledMessages ?? [])
          .then((list) => list.filter((record) => record.status === "pending")),
        [] as ScheduledMessage[],
      ),
    ]).then(([skills, missions, driveDocs, scheduled]) => {
      if (alive) setRemote({ skills, missions, driveDocs, scheduled });
    });
    return () => {
      alive = false;
    };
  }, [open]);

  const q = query.trim().toLowerCase();

  useEffect(() => {
    if (!open || !q) {
      setMessageHits([]);
      return;
    }
    setMessageHits([]);
    let alive = true;
    const timer = setTimeout(() => {
      api(`/api/search?q=${encodeURIComponent(q)}&limit=12`)
        .then((result: { hits?: SearchHit[] }) => alive && setMessageHits(result.hits ?? []))
        .catch(() => alive && setMessageHits([]));
    }, 150);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [open, q]);

  useEffect(() => setCursor(0), [q]);

  // The open conversation and its thread are the recents: every select or task
  // switch anywhere in the app lands here, so "Recent" needs no per-surface hooks.
  useEffect(() => {
    const threadRecent = (ownerId: string, ownerName: string, threadId: string, tasks: ReadonlyArray<{ threadId: string; title?: string; archivedAt?: number }> | undefined): PaletteRecent => {
      const task = tasks?.find((task) => task.threadId === threadId && task.archivedAt === undefined);
      return { kind: "thread", id: threadId, ownerId, title: task ? task.title || ownerName : ownerName };
    };
    const recorded: PaletteRecent[] = [];
    if (selectedBot) {
      recorded.push({ kind: "bot", id: selectedBot.id, title: selectedBot.name });
      if (selectedBot.threadId) recorded.push(threadRecent(selectedBot.id, selectedBot.name, selectedBot.threadId, selectedBot.tasks));
    } else if (selectedRoom) {
      recorded.push({ kind: "room", id: selectedRoom.id, title: selectedRoom.name });
      if (selectedRoom.threadId) recorded.push(threadRecent(selectedRoom.id, selectedRoom.name, selectedRoom.threadId, selectedRoom.tasks));
    }
    const signature = recorded.map((entry) => `${entry.kind}:${entry.id}:${entry.title ?? ""}`).join("|");
    if (!recorded.length || signature === lastRecordedRef.current) return;
    lastRecordedRef.current = signature;
    let list = readPaletteRecents();
    for (const entry of recorded) list = pushPaletteRecent(list, entry);
    writePaletteRecents(list);
    setRecents(list);
  }, [state.selectedId, state.bots, state.groups, selectedBot, selectedRoom]);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [cursor, messageHits]);

  if (!open) return null;

  const bots = rankByName(state.bots.filter((b) => !b.hidden), q);
  const rooms = rankByName(state.groups.filter((group) => !channelArchived(group)), q);

  const sectionNames: string[] = [];
  const pushSection = (name: string | undefined) => {
    if (name && !sectionNames.includes(name)) sectionNames.push(name);
  };
  for (const name of state.sections ?? []) pushSection(name);
  for (const bot of state.bots) if (!bot.hidden) pushSection(bot.section);
  for (const group of state.groups) if (!channelArchived(group)) pushSection(group.section);

  const routineOwner = (routine: Routine): string | undefined => {
    if (routine.groupId) return state.groups.find((group) => group.id === routine.groupId)?.name;
    return state.bots.find((bot) => bot.id === routine.botId)?.name;
  };

  const botEntries: PaletteEntry[] = bots.map((bot) => ({
    kind: "bot", id: `bot:${bot.id}`, title: bot.name, subtitle: bot.title, bot,
  }));
  const roomEntries: PaletteEntry[] = rooms.map((group) => ({
    kind: "room", id: `room:${group.id}`, title: group.name, group,
  }));
  const messageEntries: PaletteEntry[] = messageHits.map((hit) => ({
    kind: "message", id: `msg:${hit.threadId}:${hit.messageId}`, title: hit.name, hit,
  }));
  // Named threads and tasks under every bot and room; only worth listing once
  // there is a query, since the fleet can hold hundreds.
  const threadEntries = q
    ? matchGlobalItems(
        [
          ...state.bots.filter((bot) => !bot.hidden).flatMap((bot) =>
            (bot.tasks ?? [])
              .filter((task) => task.archivedAt === undefined)
              .map((task): PaletteEntry => {
                const project = task.projectId ? bot.projects?.find((candidate) => candidate.id === task.projectId)?.name : undefined;
                return {
                  kind: "thread",
                  id: `thread:bot:${bot.id}:${task.threadId}`,
                  title: task.title || t("threads.untitled"),
                  subtitle: project ? `${bot.name} · ${project}` : bot.name,
                  keywords: `thread task ${project ?? ""}`,
                  threadTarget: { botId: bot.id, threadId: task.threadId },
                };
              }),
          ),
          ...state.groups.filter((group) => !channelArchived(group)).flatMap((group) =>
            (group.tasks ?? [])
              .filter((task) => task.archivedAt === undefined)
              .map((task): PaletteEntry => ({
                kind: "thread",
                id: `thread:room:${group.id}:${task.threadId}`,
                title: task.title || group.name,
                subtitle: group.name,
                keywords: "thread task room channel",
                threadTarget: { botId: group.id, threadId: task.threadId },
              })),
          ),
        ],
        q,
      )
    : [];
  const sectionEntries = matchGlobalItems(
    sectionNames.map((name): PaletteEntry => ({ kind: "section", id: `section:${name}`, title: name, sectionName: name, keywords: "section folder department" })),
    q,
  );
  const routineEntries = matchGlobalItems(
    state.routines.map((routine): PaletteEntry => ({
      kind: "routine",
      id: `routine:${routine.id}`,
      title: routine.name,
      subtitle: routineOwner(routine),
      keywords: routine.prompt,
      routine,
    })),
    q,
  );

  const pages: PalettePage[] = [
    ...railActions.map((action) => ({
      id: `page:${action.id}`,
      label: action.label,
      icon: RAIL_ITEM_ICON[action.id],
      keywords: action.id.replace(/-/g, " "),
      run: action.run,
    })),
    {
      id: "page:messages",
      label: t("messages.title"),
      icon: MessageSquare,
      keywords: "messages phone sms write",
      run: () => dispatch({ type: "showSurface", surface: "messages" }),
    },
    {
      id: "page:threads",
      label: t("threads.title"),
      icon: MessagesSquare,
      keywords: "threads conversations topics",
      run: () => dispatch({ type: "showSurface", surface: "threads" }),
    },
    {
      id: "page:apps",
      label: t("sidebar.nav.apps"),
      icon: Blocks,
      keywords: "apps plugins mcp connected integrations",
      run: () => dispatch({ type: "togglePlugins", open: true, surface: "apps" }),
    },
  ];
  const pageEntries = matchGlobalItems(
    pages.map((page): PaletteEntry => ({ kind: "page", id: page.id, title: page.label, keywords: page.keywords, page })),
    q,
  );
  const settingsEntries = matchGlobalItems(
    SETTINGS_TARGETS.filter((target) => target.section !== "skills" || skillsLibraryEnabled(state.config)).map(
      (target): PaletteEntry => ({
        kind: "settings",
        id: `settings:${target.section}`,
        title: t(target.labelKey),
        keywords: target.keywords,
        settingsSection: target.section,
      }),
    ),
    q,
  );

  const data = remote ?? EMPTY_REMOTE;
  const skillEntries = matchGlobalItems(
    data.skills.map((skill): PaletteEntry => ({
      kind: "skill",
      id: `skill:${skill.name}`,
      title: skill.name,
      subtitle: skill.description,
      keywords: [...skill.tags, skill.source].join(" "),
      skill,
    })),
    q,
  );
  const missionEntries = matchGlobalItems(
    data.missions.map((mission): PaletteEntry => ({
      kind: "mission",
      id: `mission:${mission.id}`,
      title: mission.title,
      subtitle: mission.goal,
      keywords: mission.status,
      mission,
    })),
    q,
  );
  const driveEntries = matchGlobalItems(
    data.driveDocs.map((doc): PaletteEntry => ({
      kind: "drive",
      id: `drive:${doc.id}`,
      title: doc.title,
      subtitle: t(`drive.kind.${doc.kind}` as LocaleKey),
      keywords: `${doc.kind} ${doc.author.name}`,
      doc,
    })),
    q,
  );
  const scheduledEntries = matchGlobalItems(
    data.scheduled.map((record): PaletteEntry => ({
      kind: "scheduled",
      id: `scheduled:${record.id}`,
      title: record.text,
      subtitle: t("scheduled.panel.sendsAt", { when: new Date(record.sendAt).toLocaleString() }),
      keywords: "scheduled send later",
      record,
    })),
    q,
  );

  // Commands, not just navigation: each entry's `run` performs the action and
  // the palette closes on top of it, same as a page pick.
  const newThreadRun = selectedBot
    ? () => dispatch({ type: "newTask", botId: selectedBot.id })
    : selectedRoom
      ? () => dispatch({ type: "newGroupTask", groupId: selectedRoom.id })
      : state.bots.some((bot) => !bot.hidden)
        ? () => {
            const first = state.bots.find((bot) => !bot.hidden);
            if (first) dispatch({ type: "newTask", botId: first.id });
          }
        : undefined;
  const darkSkin = DARK_SKINS.has(readSkin());
  const interfaceTarget = uiMode === "cloud" ? "classic" : "cloud";
  const staticActions: PalettePage[] = [
    {
      id: "action:new-bot",
      label: t("sidebar.newBotSimple"),
      icon: Plus,
      keywords: "create add agent bot new",
      run: () => dispatch({ type: "newBot" }),
    },
    ...(newThreadRun
      ? [{
          id: "action:new-thread",
          label: t("task.newShort"),
          icon: SquarePen,
          keywords: "conversation thread task chat new",
          run: newThreadRun,
        } satisfies PalettePage]
      : []),
    {
      id: "action:new-automation",
      label: t("pal.action.newRoutine"),
      icon: Zap,
      keywords: "routine schedule trigger automate automation new",
      // The setup flow lives inside the Automations page; there is no global
      // "new routine" dispatch, so the command opens where it starts.
      run: () => dispatch({ type: "showRoutines", view: "list" }),
    },
    {
      id: "action:switch-interface",
      label: t("pal.action.switchInterface", { mode: t(interfaceTarget === "cloud" ? "settings.uiMode.cloud" : "settings.uiMode.classic") }),
      icon: Cloud,
      keywords: "interface mode classic cloud look ui",
      run: () => applyUiMode(interfaceTarget),
    },
    {
      id: darkSkin ? "action:theme-light" : "action:theme-dark",
      label: t(darkSkin ? "pal.action.switchToLight" : "pal.action.switchToDark"),
      icon: SunMoon,
      keywords: "theme skin dark light appearance color",
      run: () => applySkin(darkSkin ? THEME_SKINS.light : THEME_SKINS.dark),
    },
    {
      id: "action:shortcuts",
      label: t("shortcuts.title"),
      icon: Keyboard,
      keywords: "keyboard shortcuts keys help ?",
      run: () => dispatch({ type: "toggleShortcuts", open: true }),
    },
  ];
  const actionEntries = matchGlobalItems(
    staticActions.map((action): PaletteEntry => ({ kind: "action", id: action.id, title: action.label, keywords: action.keywords, action })),
    q,
  );
  // Run-now mirrors RoutinesList: desktop only, one row per routine.
  const runNowEntries = capabilities.isDesktop
    ? matchGlobalItems(
        state.routines.map((routine): PaletteEntry => ({
          kind: "action",
          id: `action:run-routine:${routine.id}`,
          title: t("pal.action.runRoutineNow", { name: routine.name }),
          keywords: `run now execute ${routine.name} routine schedule`,
          action: {
            id: `action:run-routine:${routine.id}`,
            label: routine.name,
            icon: Play,
            keywords: "",
            run: () => dispatch({ type: "runRoutine", routineId: routine.id }),
          },
        })),
        q,
      )
    : [];
  const recentThreadEntry = (recent: PaletteRecent): PaletteEntry | null => {
    const owners: Array<Bot | Group> = [...state.bots.filter((bot) => !bot.hidden), ...state.groups.filter((group) => !channelArchived(group))];
    for (const owner of owners) {
      if (owner.threadId === recent.id) {
        return { kind: "thread", id: `recent:thread:${recent.id}`, title: owner.name, threadTarget: { botId: owner.id, threadId: recent.id } };
      }
      const tasks: ReadonlyArray<{ threadId: string; title: string; archivedAt?: number }> | undefined = owner.tasks;
      const task = tasks?.find((task) => task.threadId === recent.id && task.archivedAt === undefined);
      if (task) {
        return {
          kind: "thread",
          id: `recent:thread:${recent.id}`,
          title: task.title || owner.name,
          subtitle: owner.name,
          keywords: "thread task",
          threadTarget: { botId: owner.id, threadId: recent.id },
        };
      }
    }
    // Deleted since it was recorded: the stored title still opens the notice path.
    return recent.title
      ? { kind: "thread", id: `recent:thread:${recent.id}`, title: recent.title, threadTarget: { botId: recent.ownerId ?? "", threadId: recent.id } }
      : null;
  };
  const recentEntries: PaletteEntry[] = q
    ? []
    : recents.flatMap((recent): PaletteEntry[] => {
        if (recent.kind === "bot") {
          const bot = state.bots.find((bot) => bot.id === recent.id && !bot.hidden);
          return bot ? [{ kind: "bot", id: `recent:bot:${bot.id}`, title: bot.name, subtitle: bot.title, bot }] : [];
        }
        if (recent.kind === "room") {
          const group = state.groups.find((group) => group.id === recent.id && !channelArchived(group));
          return group ? [{ kind: "room", id: `recent:room:${group.id}`, title: group.name, group }] : [];
        }
        const entry = recentThreadEntry(recent);
        return entry ? [entry] : [];
      });

  const groups: Array<{ key: string; label: string; entries: PaletteEntry[] }> = [
    { key: "actions", label: t("pal.group.actions"), entries: actionEntries },
    { key: "recent", label: t("pal.group.recent"), entries: recentEntries },
    { key: "bots", label: t("palette.bots"), entries: botEntries },
    { key: "rooms", label: t("palette.groups"), entries: roomEntries },
    ...(q ? [{ key: "messages", label: t("palette.messages"), entries: messageEntries }] : []),
    ...(q ? [{ key: "threads", label: t("threads.title"), entries: threadEntries }] : []),
    { key: "sections", label: t("palette.sections"), entries: sectionEntries },
    { key: "routines", label: t("sidebar.nav.routines"), entries: routineEntries },
    { key: "runNow", label: t("pal.group.runNow"), entries: runNowEntries },
    { key: "skills", label: t("settings.section.skills"), entries: skillEntries },
    { key: "missions", label: t("sidebar.nav.missions"), entries: missionEntries },
    { key: "drive", label: t("sidebar.nav.drive"), entries: driveEntries },
    { key: "scheduled", label: t("sidebar.nav.scheduled"), entries: scheduledEntries },
    { key: "pages", label: t("palette.pages"), entries: pageEntries },
    { key: "settings", label: t("settings.title"), entries: settingsEntries },
  ].filter((group) => group.entries.length > 0);

  const entries = groups.flatMap((group) => group.entries);
  const selected = entries.length ? Math.min(cursor, entries.length - 1) : 0;

  const activate = async (entry: PaletteEntry) => {
    switch (entry.kind) {
      case "message": {
        const hit = entry.hit;
        if (!hit) break;
        try {
          await landOnSearchHit(hit, state, dispatch, showThreads);
        } catch (error) {
          dispatch({ type: "error", message: error instanceof Error ? error.message : String(error) });
        }
        break;
      }
      case "bot":
        if (entry.bot) openBot(dispatch, entry.bot, showThreads);
        break;
      case "room":
        if (entry.group) dispatch({ type: "select", id: entry.group.id });
        break;
      case "thread":
        if (entry.threadTarget) openThread(dispatch, entry.threadTarget, state, showThreads);
        break;
      case "section":
        if (entry.sectionName) {
          window.dispatchEvent(new CustomEvent(REVEAL_SIDEBAR_SECTION_EVENT, { detail: entry.sectionName }));
        }
        break;
      case "routine":
        if (entry.routine) dispatch({ type: "showRoutines", view: "list", routineId: entry.routine.id });
        break;
      case "skill":
        dispatch({ type: "toggleAppSettings", open: true, section: "skills" });
        break;
      case "mission":
        dispatch({ type: "showSurface", surface: "missions" });
        break;
      case "drive":
        if (entry.doc) {
          requestDriveDocOpen(entry.doc.id);
          dispatch({ type: "showSurface", surface: "drive" });
        }
        break;
      case "scheduled":
        dispatch({ type: "showSurface", surface: "scheduled" });
        break;
      case "page":
        entry.page?.run();
        break;
      case "action":
        entry.action?.run();
        break;
      case "settings":
        if (entry.settingsSection) dispatch({ type: "toggleAppSettings", open: true, section: entry.settingsSection });
        break;
    }
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (imeComposing(e.nativeEvent)) { e.stopPropagation(); return; }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor(entries.length ? (selected + 1) % entries.length : 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor(entries.length ? (selected - 1 + entries.length) % entries.length : 0);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const entry = entries[selected];
      if (entry) void activate(entry);
    }
  };

  const KIND_ICON: Record<PaletteEntryKind, LucideIcon> = {
    bot: BotIcon,
    room: Users,
    message: MessageSquare,
    thread: MessagesSquare,
    section: Folder,
    routine: CalendarClock,
    skill: BookOpen,
    mission: Flag,
    drive: HardDrive,
    scheduled: Clock,
    page: Search,
    settings: SettingsIcon,
    action: Zap,
  };

  const row = (key: string, index: number, onPick: () => void, children: React.ReactNode, twoLine = false) => (
    <button
      key={key}
      ref={index === selected ? selectedRef : undefined}
      onClick={onPick}
      // mousemove, not mouseenter: rows shifting under a resting pointer must not steal the keyboard selection.
      onMouseMove={() => setCursor(index)}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left",
        twoLine && "flex-col items-stretch gap-0.5",
        index === selected ? "bg-raised" : "hover:bg-raised/50",
      )}
    >
      {children}
    </button>
  );

  let rowIndex = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-6 pt-[14vh]"
      onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
      onKeyDown={onKeyDown}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("palette.label")}
        className="popover-surface flex max-h-[min(480px,70vh)] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-hairline/50 bg-card shadow-2xl shadow-black/60"
      >
        <div className="flex items-center gap-3 border-b border-hairline/40 px-4 py-3">
          <Search size={16} className="shrink-0 text-ink-secondary" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("commandPalette.searchLabel")}
            placeholder={t("commandPalette.searchPlaceholder")}
            className="w-full bg-transparent text-[14px] text-ink placeholder:text-ink-secondary focus:outline-none"
          />
          <kbd className="shrink-0 rounded-md border border-hairline/40 px-1.5 py-0.5 text-[11px] text-ink-secondary">
            esc
          </kbd>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {entries.length === 0 && (
            <div className="px-3 py-6 text-center text-[13px] text-ink-secondary">
              {q ? t("sidebar.noMatch", { query }) : t("palette.empty")}
            </div>
          )}
          {groups.map((group) => {
            const offset = rowIndex;
            rowIndex += group.entries.length;
            return (
              <div key={group.key}>
                <div className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-secondary">
                  {group.label}
                </div>
                {group.entries.map((entry, i) => {
                  const index = offset + i;
                  if (entry.kind === "message") {
                    const hit = entry.hit;
                    if (!hit) return null;
                    const before = hit.snippet.slice(0, hit.matchStart);
                    const match = hit.snippet.slice(hit.matchStart, hit.matchStart + hit.matchLength);
                    const after = hit.snippet.slice(hit.matchStart + hit.matchLength);
                    return row(
                      entry.id,
                      index,
                      () => void activate(entry),
                      <>
                        <span className="flex items-center gap-2 truncate text-[13px] font-medium text-ink">
                          <MessageSquare size={13} className="shrink-0 text-ink-secondary" />
                          {hit.name}
                          {hit.task ? <span className="font-normal text-ink-secondary"> · {hit.task}</span> : null}
                        </span>
                        <span className="line-clamp-2 text-[13px] text-ink-secondary">
                          {before}<mark className="rounded-sm bg-accent/25 px-0.5 text-ink">{match}</mark>{after}
                        </span>
                      </>,
                      true,
                    );
                  }
                  const Icon = entry.page?.icon ?? entry.action?.icon ?? KIND_ICON[entry.kind];
                  return row(
                    entry.id,
                    index,
                    () => void activate(entry),
                    <>
                      <Icon size={16} className="shrink-0 text-ink-secondary" />
                      <span className="min-w-0 truncate text-[14px] text-ink">{entry.title}</span>
                      {entry.subtitle ? (
                        <span className="min-w-0 truncate text-[13px] text-ink-secondary">{entry.subtitle}</span>
                      ) : null}
                    </>,
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
