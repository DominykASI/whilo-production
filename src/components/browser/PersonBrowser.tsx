import { useState } from "react";

import { useStore, type Bot } from "@/state/store";
import { t } from "@/lib/i18n";
import { Select } from "../Select";
import { BrowserPanel } from "../BrowserPanel";

/**
 * A browser the person drives by hand — no connector, no bot turn: they pick whose browser profile to use
 * (each keeps its own logins on the server), take the live page and click, type and post themselves.
 */
export function PersonBrowser({ bot }: { bot: Bot }) {
  const { state } = useStore();
  const bots = (state.bots ?? []).filter((candidate) => candidate.id === bot.id || candidate.browser !== false);
  const [botId, setBotId] = useState(bot.id);
  const current = bots.find((candidate) => candidate.id === botId) ?? bot;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {bots.length > 1 ? (
        <label className="mb-2 flex items-center gap-2 text-[12px] text-ink-secondary">
          <span className="shrink-0">{t("browser.person.pickBot")}</span>
          <Select size="sm" value={current.id} onChange={(event) => setBotId(event.target.value)} aria-label={t("browser.person.pickBot")}>
            {bots.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
          </Select>
        </label>
      ) : null}
      <BrowserPanel bot={current} person />
    </div>
  );
}
