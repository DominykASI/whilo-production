import type { Member, Role } from "@/lib/roles";

/** A member of a channel: a person on the team, or an agent (a bot) that answers in it. */
export type ChannelMember =
  | { kind: "person"; userId: string; name: string; role: Member["role"]; roleIds?: string[]; presence?: Presence }
  | { kind: "agent"; id: string; name: string; busy?: boolean; off?: boolean };

export type Presence = "online" | "away" | "busy" | "offline";

/** A group of members as the members column lists them, headed by an owner block, a hoisted role, or a status. */
export interface MemberGroup {
  /** `owner`, `role:<id>`, `agents`, `online` or `offline`. */
  key: string;
  /** Set on a hoisted role's group: its name and mark. */
  role?: Role;
  rows: ChannelMember[];
}

export const isConnected = (presence: Presence | undefined): boolean =>
  presence === "online" || presence === "away" || presence === "busy";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** The mark of a person's highest role: the owners' mark for an owner, else their top custom role's color. */
export function memberRoleColor(member: Pick<Extract<ChannelMember, { kind: "person" }>, "role" | "roleIds">, roles: Role[]): string | undefined {
  if (member.role === "owner") return "violet";
  const top = roles
    .filter((role) => role.kind !== "everyone" && member.roleIds?.includes(role.id))
    .sort((a, b) => a.position - b.position)[0];
  return top?.color;
}

/**
 * A channel's members as the members column lists them: the owners first, then each hoisted role
 * (highest rank first) with the people whose best hoisted role it is, then the agents, then everyone
 * else online, then offline — people and agents off for now, by name. A person appears once; an empty
 * group is left out.
 */
export function memberGroups({
  people,
  agents,
  roles,
}: {
  people: Extract<ChannelMember, { kind: "person" }>[];
  agents: Extract<ChannelMember, { kind: "agent" }>[];
  roles: Role[];
}): MemberGroup[] {
  const hoisted = roles.filter((role) => role.hoist && role.kind !== "everyone").sort((a, b) => a.position - b.position);
  const owner: typeof people = [];
  const byRole = new Map<string, typeof people>(hoisted.map((role) => [role.id, []]));
  const online: typeof people = [];
  const offline: typeof people = [];
  for (const person of [...people].sort(byName)) {
    if (!isConnected(person.presence)) offline.push(person);
    else if (person.role === "owner") owner.push(person);
    else {
      const top = hoisted.find((role) => person.roleIds?.includes(role.id));
      (top ? byRole.get(top.id)! : online).push(person);
    }
  }
  const sortedAgents = [...agents].sort(
    (a, b) => Number(Boolean(b.busy)) - Number(Boolean(a.busy)) || byName(a, b),
  );
  const groups: MemberGroup[] = [
    { key: "owner", rows: owner },
    ...hoisted.map((role) => ({ key: `role:${role.id}`, role, rows: byRole.get(role.id) ?? [] })),
    { key: "agents", rows: sortedAgents.filter((agent) => !agent.off) },
    { key: "online", rows: online },
    {
      key: "offline",
      rows: [...offline, ...sortedAgents.filter((agent) => agent.off)].sort((a, b) => byName(a, b)),
    },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

/** How many members a set of groups holds, for the header count. */
export function memberCount(groups: MemberGroup[]): number {
  return groups.reduce((total, group) => total + group.rows.length, 0);
}