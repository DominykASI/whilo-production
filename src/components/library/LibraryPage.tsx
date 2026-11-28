import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Download, Library, Loader2, Plus, Search, Users } from "lucide-react";

import { cn } from "@/lib/cn";
import { api } from "@/state/api";
import { useStore } from "@/state/store";

export interface LibraryItem {
  id: string;
  name: string;
  description: string;
  author?: string;
  category?: string;
  installs?: number;
}

const ALL_CATEGORY = "all";

/** A community team from the app's own catalog: a whole team a person can add, from /api/team-library/catalog. */
interface CatalogTeam {
  slug: string;
  name: string;
  summary: string;
  category: string;
  members?: number;
  skills?: string[];
  requires?: { apps?: string[] };
}

interface Catalog { repositoryUrl: string; teams: CatalogTeam[] }

/** A package the person's organization publishes, from /api/org-library. */
interface OrgPackage { packageId: string; name: string; tagline: string; publisher: { name: string; self: boolean }; installed: unknown }
interface OrgListing { organization: { id: string; name: string } | null; packages: OrgPackage[] }

type Entry =
  | { kind: "team"; id: string; name: string; description: string; category: string; author: string; meta: string; team: CatalogTeam }
  | { kind: "org"; id: string; name: string; description: string; category: string; author: string; meta: string; pkg: OrgPackage };

function formatCount(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: "compact" }).format(value);
}

function LibraryCard({ entry }: { entry: Entry }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-hairline bg-card transition-colors hover:bg-white/[0.02]">
      <div className="flex h-20 items-center justify-center bg-gradient-to-br from-accent/30 via-accent/10 to-transparent">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-hairline bg-app/70">
          {entry.kind === "team" ? <Users className="h-5 w-5 text-accent" strokeWidth={1.75} /> : <Library className="h-5 w-5 text-accent" strokeWidth={1.75} />}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-bold text-ink">{entry.name}</h3>
          <span className="shrink-0 rounded-full border border-hairline bg-inset px-2 py-0.5 text-[11px] text-ink-secondary">{entry.category}</span>
        </div>
        <p className="line-clamp-2 text-sm text-ink-secondary">{entry.description}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-xs text-ink-secondary">{entry.author}</span>
            <span className="flex items-center gap-1 text-xs text-ink-secondary"><Download className="h-3 w-3" strokeWidth={1.75} />{entry.meta}</span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/12 px-3 py-1.5 text-sm font-medium text-accent">
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add
          </span>
        </div>
      </div>
    </article>
  );
}

/** The teams and packages a person can bring into this workspace, read from the app's own endpoints — the community team
 * catalog and the organization's package library. Nothing here is a sample: what the endpoints return is what shows. */
export function LibraryPage() {
  const { state, dispatch } = useStore();
  const [teams, setTeams] = useState<CatalogTeam[]>([]);
  const [packages, setPackages] = useState<OrgPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(ALL_CATEGORY);
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      api<Catalog>("/api/team-library/catalog", { background: true }).then((catalog) => { if (active && Array.isArray(catalog?.teams)) setTeams(catalog.teams); }),
      api<OrgListing>("/api/org-library", { background: true }).then((listing) => { if (active && Array.isArray(listing?.packages)) setPackages(listing.packages); }),
    ]).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const entries = useMemo<Entry[]>(() => {
    const rows: Entry[] = [];
    for (const team of teams) {
      rows.push({
        kind: "team", id: `team:${team.slug}`, name: team.name, description: team.summary,
        category: team.category || "team", author: "Community teams",
        meta: team.members ? `${formatCount(team.members)} members` : "Team", team,
      });
    }
    for (const pkg of packages) {
      rows.push({
        kind: "org", id: `org:${pkg.packageId}`, name: pkg.name, description: pkg.tagline,
        category: "team", author: pkg.publisher.self ? "Your organization" : pkg.publisher.name,
        meta: pkg.installed ? "Installed" : "Package", pkg,
      });
    }
    return rows;
  }, [teams, packages]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const entry of entries) set.add(entry.category);
    return [ALL_CATEGORY, ...[...set].sort()];
  }, [entries]);

  const filtered = useMemo(() => {
    const term = deferredQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (category !== ALL_CATEGORY && entry.category !== category) return false;
      if (term.length === 0) return true;
      return entry.name.toLowerCase().includes(term) || entry.description.toLowerCase().includes(term) || entry.author.toLowerCase().includes(term);
    });
  }, [entries, category, deferredQuery]);

  const openTeamLibrary = () => {
    // The team library is where a team is actually added; it lives on the team map's surface.
    dispatch({ type: "showTeamMap" });
  };

  return (
    <div className="h-full overflow-y-auto bg-app text-ink">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-6 py-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-baseline gap-3">
            <h1 className="text-xl font-semibold tracking-tight">Library</h1>
            <span className="rounded-full border border-hairline bg-inset px-2 py-0.5 text-xs text-ink-secondary">{filtered.length}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex w-full items-center gap-2 rounded-full border border-hairline bg-inset px-3 py-1.5 sm:w-64">
              <Search className="h-4 w-4 shrink-0 text-ink-secondary" strokeWidth={1.75} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the library"
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-secondary focus:outline-none" />
            </div>
            <button type="button" onClick={openTeamLibrary} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90">
              <Plus className="h-3.5 w-3.5" />
              Add a team
            </button>
          </div>
        </header>

        {categories.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {categories.map((option) => (
              <button key={option} type="button" onClick={() => setCategory(option)}
                className={cn("rounded-full px-3 py-1.5 text-sm transition-colors", category === option ? "bg-accent text-white" : "border border-hairline bg-card text-ink-secondary hover:text-ink")}>
                {option === ALL_CATEGORY ? "All" : option}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-ink-secondary"><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /></div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-hairline bg-card px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-inset"><Library className="h-6 w-6 text-accent" strokeWidth={1.5} /></span>
            <p className="text-base font-medium">{entries.length === 0 ? "Nothing in the library yet" : "No match"}</p>
            <p className="max-w-sm text-sm text-ink-secondary">
              {entries.length === 0 ? "Community teams and your organization's packages show up here. Add a team to bring a whole crew of bots into this workspace." : "Try another word or another category."}
            </p>
            {entries.length === 0 && (
              <button type="button" onClick={openTeamLibrary} className="mt-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90">Browse teams</button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((entry) => <LibraryCard key={entry.id} entry={entry} />)}
          </div>
        )}
        {state.config?.cloudHome === true && <p className="text-[12px] text-ink-tertiary">On My Cloud, these teams come over with the one-time move.</p>}
      </div>
    </div>
  );
}