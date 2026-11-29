/** Global-search matching for the command palette: one scorer for every
 * client-side group (sections, routines, skills, missions, drive docs,
 * scheduled messages, pages, settings), so ranking and caps never drift.
 * Message bodies stay server-side (`/api/search`); this module never scans them. */

export const GLOBAL_SEARCH_GROUP_LIMIT = 8;

/** Sidebar listens for this to expand a department and scroll its header into view. */
export const REVEAL_SIDEBAR_SECTION_EVENT = "whilo:reveal-sidebar-section";

export interface GlobalSearchItem {
  id: string;
  title: string;
  /** Secondary line shown under the title; also searched. */
  subtitle?: string;
  /** Extra match terms (aliases, tags) searched but not shown. */
  keywords?: string;
}

export interface GlobalSearchGroup<T extends GlobalSearchItem = GlobalSearchItem> {
  key: string;
  items: readonly T[];
}

function termsOf(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function isSubsequence(needle: string, haystack: string): boolean {
  let at = 0;
  for (const char of haystack) {
    if (char === needle[at]) at += 1;
    if (at === needle.length) return true;
  }
  return needle.length === 0;
}

/** Lower is a better match; null means no match. Every query term must appear
 * in title, subtitle or keywords; a full-title prefix wins, then an all-term
 * title hit, then a hit that needed the secondary fields, then a fuzzy
 * subsequence of the title. */
export function globalSearchScore(item: GlobalSearchItem, query: string): number | null {
  const terms = termsOf(query);
  if (terms.length === 0) return 0;
  const q = terms.join(" ");
  const title = item.title.toLowerCase();
  const rest = [item.subtitle, item.keywords].filter(Boolean).join(" ").toLowerCase();
  const all = `${title} ${rest}`;
  if (!terms.every((term) => all.includes(term))) {
    return terms.every((term) => isSubsequence(term, title)) ? 3 : null;
  }
  if (title.startsWith(q)) return 0;
  if (terms.every((term) => title.includes(term))) return 1;
  return 2;
}

export function matchGlobalItems<T extends GlobalSearchItem>(
  items: readonly T[],
  query: string,
  limit = GLOBAL_SEARCH_GROUP_LIMIT,
): T[] {
  if (!query.trim()) return items.slice(0, limit);
  return items
    .map((item, index) => ({ item, index, score: globalSearchScore(item, query) }))
    .filter((entry): entry is { item: T; index: number; score: number } => entry.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.item);
}

/** Matches each group independently and drops the groups with no hits, so the
 * palette can lay groups out in a fixed order without null checks. */
export function matchGlobalGroups<T extends GlobalSearchItem>(
  groups: readonly GlobalSearchGroup<T>[],
  query: string,
  limit = GLOBAL_SEARCH_GROUP_LIMIT,
): Array<{ key: string; items: T[] }> {
  return groups
    .map((group) => ({ key: group.key, items: matchGlobalItems(group.items, query, limit) }))
    .filter((group) => group.items.length > 0);
}
