// Who is asking, in the terms a channel's exceptions are written in.
//
// A channel exception names a member by their team key — an email, or `@domain` — and a role by its stored id.
// This is the one place that turns a request into those two facts, so the send guard and the channel's settings
// route agree about who a caller is.

import type { RequestAuth } from "./request-auth.ts";

export interface MemberAuthority {
  memberKey: string | null;
  ownerOrAdmin: boolean;
}

/** A team key: the session's email, lowercased. Absent for a loopback or companion caller with no team identity. */
export function teamMemberKey(auth: RequestAuth): string | null {
  if (auth.kind !== "session") return null;
  const email = auth.session.email?.trim().toLowerCase();
  return email ? email : null;
}

export function memberAuthorityFor(auth: RequestAuth, ownerOrAdmin: (auth: RequestAuth) => boolean): MemberAuthority {
  return { memberKey: teamMemberKey(auth), ownerOrAdmin: ownerOrAdmin(auth) };
}
