// Roles: the workspace's named sets of permissions, as a surface. This is the client for `lib/roles` — all the
// decision math lives there; here we only draw it and send what the person changed. Discord's model: a list of roles
// top-first with `everyone` last, each a mark, a name and a one-line glance at what it adds; opening one shows its
// keys grouped in areas, each a run of levels; and the people who hold it.
//
// The panel is deliberately read-through: it never invents a permission the server did not send, and every control a
// viewer may not use (`roleLock`) is shown but disabled with the reason, so a member learns why instead of guessing.

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Plus, Search, Users, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import {
  areaRows,
  computerChoice,
  everyoneOf,
  levelOf,
  membersWith,
  newRoleInput,
  reachOf,
  roleLock,
  roleName,
  rowState,
  ROLES_MAX,
  ROLES_SEARCH_FROM,
  ROLE_TEMPLATES,
  sortRoles,
  summaryKeys,
  withComputerLevel,
  withRow,
  type ComputerLevel,
  type Member,
  type PermissionArea,
  type Role,
} from "@/lib/roles";
import type { LocaleKey } from "@/locales";
import { BotAvatar } from "./Avatar";
import { buttonCls, chipCls, roundButtonCls, rowCls, RowText, Segmented } from "./bot-panel/rows";
import { sidePanelCls } from "./bot-panel/side-panel";

/** The areas the keys are grouped in, in the order shown. Each `use` is the lighter tier ("use") and `keys` the whole
 * set; the computers' four keys fold into one row (`areaRows`). */
export const PERMISSION_AREAS: readonly PermissionArea[] = [
  { id: "chat", use: ["post", "create_channels", "upload_files"], keys: ["post", "create_channels", "upload_files", "mention_everyone", "manage_channels"] },
  { id: "agents", use: ["talk_to_agents", "view_all_agents"], keys: ["talk_to_agents", "view_all_agents", "create_agents", "manage_agents", "assign_work", "manage_routines", "approve_actions", "review_memory"] },
  { id: "computers", use: ["own_browsers", "own_computers"], keys: ["own_browsers", "own_computers", "control_browsers", "control_computers"] },
  { id: "services", use: ["manage_connectors"], keys: ["manage_connectors", "manage_credentials", "pair_computers"] },
  { id: "workspace", use: ["invite_people", "view_usage"], keys: ["invite_people", "view_usage", "view_audit", "configure", "manage_members", "manage_roles", "manage_billing"] },
];

const AREA_LABEL: Record<string, LocaleKey> = {
  chat: "roles.area.chat",
  agents: "roles.area.agents",
  computers: "roles.area.computers",
  services: "roles.area.services",
  workspace: "roles.area.workspace",
};

/** A role's mark colour: a real hue from the mark palette, so no dynamic class has to exist for it. */
const MARK_COLORS: Record<string, string> = {
  graphite: "#55565a",
  teal: "#0d9488",
  indigo: "#4f46e5",
  amber: "#d97706",
  rose: "#e11d48",
  violet: "#7c3aed",
  emerald: "#059669",
  sky: "#0284c7",
};

/** A role's mark: a rounded square in its colour with its icon letter, Discord-style. */
export function RoleMark({ role, size = 28 }: { role: Pick<Role, "color" | "icon" | "kind">; size?: number }) {
  const letter = role.kind === "everyone" ? "@" : role.icon.slice(0, 1).toUpperCase();
  return (
    <span
      data-role-mark={role.color}
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-[7px] text-[13px] font-semibold text-white"
      style={{ width: size, height: size, backgroundColor: MARK_COLORS[role.color] ?? MARK_COLORS.graphite }}
    >
      {letter}
    </span>
  );
}

/** The one-line glance at what a role adds past `everyone`. */
export function roleGlance(role: Role, everyone: Role | undefined, areas = PERMISSION_AREAS): string {
  if (role.kind === "everyone") return t("roles.everyone.hint");
  if (role.permissions.includes("administrator")) return t("roles.glance.admin");
  const { permissions, all } = reachOf(role, everyone, areas);
  if (all || permissions === 0) return t("roles.glance.none");
  return t("roles.glance.count", { count: String(permissions) });
}

function RoleRow({ role, everyone, selected, onOpen }: { role: Role; everyone: Role | undefined; selected: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      data-role-row={role.id}
      data-role-kind={role.kind}
      aria-current={selected ? "true" : undefined}
      onClick={onOpen}
      className={cn(rowCls, "w-full text-left", selected ? "bg-ink/[0.06]" : "hover:bg-ink/[0.03]")}
    >
      <RoleMark role={role} />
      <RowText title={roleName(role, t("roles.everyone"))} hint={roleGlance(role, everyone)} />
      <span className="shrink-0 text-[12px] tabular-nums text-ink-tertiary">{role.people > 0 ? role.people : ""}</span>
      <ChevronRight size={15} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
    </button>
  );
}

/** One permission row: a level every role can set, showing the effective one and whether `everyone` gives it. */
function PermissionRow({ row, level, onChange }: {
  row: string;
  level: number;
  onChange: (level: number) => void;
}) {
  return (
    <div className={cn(rowCls, "justify-between")} data-permission-row={row}>
      <RowText title={t(`roles.key.${row}` as LocaleKey)} />
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          role="switch"
          aria-checked={level > 0}
          aria-label={t(`roles.key.${row}` as LocaleKey)}
          data-permission-toggle={row}
          onClick={() => onChange(level > 0 ? 0 : 1)}
          className={chipCls(level > 0)}
        >
          {level > 0 ? t("roles.on") : t("roles.off")}
        </button>
      </div>
    </div>
  );
}

function AreaBlock({ role, everyone, area, onRow, onComputers }: {
  role: Role;
  everyone: Role | undefined;
  area: PermissionArea;
  onRow: (row: string, level: number) => void;
  onComputers: (level: ComputerLevel) => void;
}) {
  const level = levelOf(role, area, everyone);
  const rows = areaRows(area);
  const choice = computerChoice(role, everyone);
  const computersLevel: ComputerLevel = choice.shown;
  return (
    <div data-role-area={area.id} className="overflow-hidden rounded-[12px] border border-hairline/40 bg-panel">
      <div className="flex items-center justify-between border-b border-hairline/30 px-3.5 py-2">
        <span className="text-[13px] font-semibold text-ink">{t(AREA_LABEL[area.id] ?? "roles.area.other")}</span>
        {level !== "none" && <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-medium text-accent">{t(`roles.area.level.${level}` as LocaleKey)}</span>}
      </div>
      <div className="flex flex-col">
        {rows.map((row) =>
          row === "computers" ? (
            <div key={row} className={cn(rowCls, "justify-between")} data-permission-row={row}>
              <RowText title={t("roles.key.computers")} />
              <Segmented
                label={t("roles.computers")}
                attr="role-computers"
                value={computersLevel}
                onChange={(next) => onComputers(next)}
                options={choice.options.map((option) => ({ value: option, label: t(`roles.computers.${option}` as LocaleKey) }))}
              />
            </div>
          ) : (
            <PermissionRow key={row} row={row} level={rowState(role, everyone, row).own} onChange={(next) => onRow(row, next)} />
          ),
        )}
      </div>
    </div>
  );
}

function HoldersStrip({ role, members }: { role: Role; members: Member[] }) {
  const holders = membersWith(role, members);
  if (holders.length === 0) return <p className="px-3.5 py-3 text-[13px] text-ink-secondary">{t("roles.holders.empty")}</p>;
  return (
    <div className="flex flex-wrap gap-2 px-3.5 py-3">
      {holders.slice(0, 12).map((member) => (
        <span key={member.userId} className="flex items-center gap-1.5 rounded-full bg-control px-2 py-1 text-[12px] text-ink" title={member.name}>
          <BotAvatar bot={{ id: member.userId, name: member.name, mascot: "seed", mascotFaceColor: "graphite" } as never} size={18} animated={false} />
          <span className="max-w-[9rem] truncate">{member.name}</span>
        </span>
      ))}
      {holders.length > 12 && <span className="self-center text-[12px] text-ink-tertiary">{t("roles.holders.more", { count: String(holders.length - 12) })}</span>}
    </div>
  );
}

function RoleDetail({ role, everyone, members, areas, onRow, onComputers, onBack }: {
  role: Role;
  everyone: Role | undefined;
  members: Member[];
  areas: readonly PermissionArea[];
  onRow: (row: string, level: number) => void;
  onComputers: (level: ComputerLevel) => void;
  onBack: () => void;
}) {
  const lock = roleLock({ role: "owner" }, role);
  const keys = summaryKeys(role, everyone);
  return (
    <div data-role-detail={role.id} className="flex flex-col gap-3">
      <button type="button" data-role-back onClick={onBack} className="flex w-fit items-center gap-1 text-[13px] text-ink-secondary hover:text-ink">
        <ChevronRight size={14} className="rotate-180" aria-hidden="true" /> {t("roles.all")}
      </button>
      <div className="flex items-center gap-2.5">
        <RoleMark role={role} size={36} />
        <div className="min-w-0">
          <h3 className="truncate text-[16px] font-semibold text-ink">{roleName(role, t("roles.everyone"))}</h3>
          <p className="truncate text-[12px] text-ink-secondary">{roleGlance(role, everyone, areas)}</p>
        </div>
      </div>
      {keys.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {keys.slice(0, 8).map((key) => (
            <span key={key} className="rounded-full bg-control px-2 py-0.5 text-[11px] text-ink-secondary">{t(`roles.key.${key}` as LocaleKey)}</span>
          ))}
        </div>
      )}
      {lock && <p className="rounded-lg border border-warning/25 bg-warning/5 px-3 py-2 text-[12px] text-ink-secondary">{t(`roles.lock.${lock}` as LocaleKey)}</p>}
      {areas.map((area) => (
        <AreaBlock key={area.id} role={role} everyone={everyone} area={area} onRow={onRow} onComputers={onComputers} />
      ))}
      <div className="overflow-hidden rounded-[12px] border border-hairline/40 bg-panel">
        <div className="flex items-center gap-2 border-b border-hairline/30 px-3.5 py-2 text-[13px] font-semibold text-ink">
          <Users size={14} aria-hidden="true" /> {t("roles.holders")}
        </div>
        <HoldersStrip role={role} members={members} />
      </div>
    </div>
  );
}

function NewRoleForm({ onCreate, onCancel }: { onCreate: (name: string, from: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [from, setFrom] = useState<string>("blank");
  return (
    <div data-new-role className="flex flex-col gap-2 rounded-[12px] border border-hairline/40 bg-panel p-3.5">
      <input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("roles.new.name")}
        aria-label={t("roles.new.name")}
        className="w-full rounded-lg border border-hairline/40 bg-inset px-3 py-2 text-[13px] text-ink placeholder:text-ink-secondary focus:outline-none"
      />
      <label className="text-[12px] text-ink-secondary">
        {t("roles.new.from")}
        <select
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          aria-label={t("roles.new.from")}
          className="mt-1 w-full cursor-pointer appearance-none rounded-lg border border-hairline/40 bg-inset px-3 py-2 text-[13px] text-ink [&_option]:bg-menu"
        >
          {ROLE_TEMPLATES.map((template) => (
            <option key={template.id} value={template.id}>{t(`roles.template.${template.id}` as LocaleKey)}</option>
          ))}
        </select>
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={buttonCls}>{t("common.cancel")}</button>
        <button
          type="button"
          data-new-role-create
          disabled={!name.trim()}
          onClick={() => onCreate(name.trim(), from)}
          className={cn(buttonCls, "bg-accent text-white hover:bg-accent/90 disabled:opacity-50")}
        >
          {t("roles.new.create")}
        </button>
      </div>
    </div>
  );
}

export function RolesPanel({ roles, members, onClose, onSave, overlay = false, canManage = true, areas = PERMISSION_AREAS }: {
  roles: readonly Role[];
  members: readonly Member[];
  onClose: () => void;
  onSave: (roles: Role[]) => void;
  overlay?: boolean;
  canManage?: boolean;
  areas?: readonly PermissionArea[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);

  const sorted = useMemo(() => sortRoles(roles), [roles]);
  const everyone = useMemo(() => everyoneOf(roles), [roles]);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sorted;
    return sorted.filter((role) => roleName(role, t("roles.everyone")).toLowerCase().includes(needle));
  }, [sorted, query]);
  const current = open ? roles.find((role) => role.id === open) : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (open) {
        event.preventDefault();
        setOpen(null);
        return;
      }
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const changeRow = (role: Role, row: string, level: number) => {
    onSave(roles.map((candidate) => (candidate.id === role.id ? { ...candidate, permissions: withRow(candidate.permissions, row, level) } : candidate)));
  };
  const changeComputers = (role: Role, level: ComputerLevel) => {
    onSave(roles.map((candidate) => (candidate.id === role.id ? { ...candidate, permissions: withComputerLevel(candidate, level) } : candidate)));
  };
  const addRole = (name: string, from: string) => {
    const input = newRoleInput(name, from, [...roles]);
    const id = `role-${roles.length + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    onSave([...roles, { kind: "custom", id, name: input.name, icon: input.icon ?? "bolt", color: input.color ?? "graphite", position: roles.length, permissions: input.permissions, mentionable: false, hoist: false, people: 0, editable: true, givable: true }]);
    setAdding(false);
    setOpen(id);
  };

  return (
    <>
      <aside
        ref={dialogRef}
        role="dialog"
        aria-labelledby="roles-panel-title"
        tabIndex={-1}
        data-roles-panel
        className={sidePanelCls(overlay, true)}
      >
        <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 px-3.5">
          <h2 id="roles-panel-title" className="truncate text-[15px] font-semibold text-ink">{t("roles.title")}</h2>
          <div className="flex items-center gap-2">
            {canManage && current === undefined && !adding && (
              <button
                type="button"
                data-roles-add
                disabled={roles.length >= ROLES_MAX}
                onClick={() => setAdding(true)}
                aria-label={t("roles.new")}
                className={roundButtonCls}
              >
                <Plus size={16} className="pointer-events-none" />
              </button>
            )}
            <button type="button" onClick={onClose} aria-label={t("common.close")} className={roundButtonCls}>
              <X size={16} className="pointer-events-none" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-6">
          {current ? (
            <RoleDetail
              role={current}
              everyone={everyone}
              members={[...members]}
              areas={areas}
              onRow={(row, level) => changeRow(current, row, level)}
              onComputers={(level) => changeComputers(current, level)}
              onBack={() => setOpen(null)}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-[12px] leading-relaxed text-ink-secondary">{t("roles.intro")}</p>
              {sorted.length >= ROLES_SEARCH_FROM && (
                <div className="relative">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" aria-hidden="true" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t("roles.search")}
                    aria-label={t("roles.search")}
                    data-roles-search
                    className="w-full rounded-lg border border-hairline/40 bg-inset py-2 pl-8 pr-3 text-[13px] text-ink placeholder:text-ink-secondary focus:outline-none"
                  />
                </div>
              )}
              {adding && <NewRoleForm onCreate={addRole} onCancel={() => setAdding(false)} />}
              <div className="overflow-hidden rounded-[12px] border border-hairline/40 bg-panel" data-roles-list>
                {shown.map((role) => (
                  <RoleRow key={role.id} role={role} everyone={everyone} selected={false} onOpen={() => setOpen(role.id)} />
                ))}
                {shown.length === 0 && <p className="px-3.5 py-4 text-[13px] text-ink-secondary">{t("roles.noResults")}</p>}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

