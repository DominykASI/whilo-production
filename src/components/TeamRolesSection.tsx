// The Roles surface, mounted for a Team Cloud. It draws nothing off a team: with no signed-in people to rank there is no
// one to give a role to, so a personal Whilo never sees a Cargos screen. The stored list and the gate both live on the
// server (`server/routes/team-roles.ts`); this only carries it back and forth through `state/team-roles`.
import { useEffect, useState } from "react";

import { RolesPanel } from "./RolesPanel";
import { loadRoles, useRolesSurface } from "../state/team-roles";
import { t } from "../lib/i18n";

export function TeamRolesSection({ onClose }: { onClose: () => void }) {
  const surface = useRolesSurface();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadRoles();
  }, []);

  if (!surface) return null;

  const save = (next: Parameters<typeof surface.save>[0]) => {
    setError(null);
    void surface.save(next).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
  };

  return (
    <div data-team-roles="">
      {error && (
        <p role="alert" className="mx-3 mt-3 rounded-md bg-danger/10 px-3 py-2 text-[12px] text-danger">
          {t("roles.saveFailed")}
        </p>
      )}
      <RolesPanel roles={surface.roles} members={surface.members} canManage={surface.canManage} onSave={save} onClose={onClose} />
    </div>
  );
}