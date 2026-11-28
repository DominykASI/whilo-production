// Threads from a range of messages (agentes-chat's ADR 0029): "start a thread from here" picks the message and the
// conversation that follows it, and "adjust the span" lets the person move the edges and leave rows out. Pure
// functions over a list of messages; the components only draw what these return.

/** A message the range can hold: an id and when it was written. */
export interface RangeMessage {
  id: string;
  at: string;
}

/** A pause longer than this ends the suggested range (the subject probably changed). */
export const SUGGEST_GAP_MS = 15 * 60_000;
/** The most messages a suggestion takes; the person can extend it when adjusting. */
export const SUGGEST_MAX = 50;

/**
 * "Start a thread from here": the clicked message starts the range and it runs forward over the conversation that
 * follows, without a pause longer than `gapMs`, up to `max` messages. A simple heuristic on purpose — no model — so
 * the person can adjust the span and see exactly what went in.
 */
export function suggestRange(
  list: readonly RangeMessage[],
  fromId: string,
  options: { gapMs?: number; max?: number } = {},
): { firstId: string; lastId: string; ids: string[] } | null {
  const gap = options.gapMs ?? SUGGEST_GAP_MS;
  const max = options.max ?? SUGGEST_MAX;
  const start = list.findIndex((message) => message.id === fromId);
  const first = list[start];
  if (!first) return null;
  const ids = [first.id];
  let last = first;
  for (const message of list.slice(start + 1)) {
    if (ids.length >= max || Date.parse(message.at) - Date.parse(last.at) > gap) break;
    ids.push(message.id);
    last = message;
  }
  return { firstId: first.id, lastId: last.id, ids };
}

/** Start (`a`), end (`b`) and the rows left out in between. */
export interface RangeSelection {
  a: string;
  b: string;
  excluded: ReadonlySet<string>;
}

export interface SelectionInfo<M extends RangeMessage> {
  /** Indexes of the start and the end in the list. */
  ia: number;
  ib: number;
  range: M[];
  included: M[];
  left: M[];
  count: number;
  from: string | null;
  to: string | null;
}

const indexOf = (list: readonly RangeMessage[], id: string) => list.findIndex((message) => message.id === id);

/** What a range holds: the rows between its edges, what is left out, and when it runs. */
export function selectionInfo<M extends RangeMessage>(list: readonly M[], selection: RangeSelection): SelectionInfo<M> {
  const ia = indexOf(list, selection.a);
  const ib = indexOf(list, selection.b);
  const range = ia >= 0 && ib >= ia ? list.slice(ia, ib + 1) : [];
  const included = range.filter((message) => !selection.excluded.has(message.id));
  const left = range.filter((message) => selection.excluded.has(message.id));
  return {
    ia,
    ib,
    range,
    included,
    left,
    count: included.length,
    from: included[0]?.at ?? null,
    to: included.at(-1)?.at ?? null,
  };
}

/** Keeps only the exclusions inside the range (moving an edge drops the ones that fell out). */
function clampExcluded(list: readonly RangeMessage[], a: string, b: string, excluded: ReadonlySet<string>): Set<string> {
  const ia = indexOf(list, a);
  const ib = indexOf(list, b);
  return new Set(
    [...excluded].filter((id) => {
      const at = indexOf(list, id);
      return at >= ia && at <= ib;
    }),
  );
}

/** A tap on a row: before the range moves the start there, after it moves the end, inside it toggles in or out. */
export function pickRow(list: readonly RangeMessage[], selection: RangeSelection, id: string): RangeSelection {
  const at = indexOf(list, id);
  const ia = indexOf(list, selection.a);
  const ib = indexOf(list, selection.b);
  if (at < 0) return selection;
  if (at < ia) return { ...selection, a: id };
  if (at > ib) return { ...selection, b: id };
  const excluded = new Set(selection.excluded);
  if (excluded.has(id)) excluded.delete(id);
  else excluded.add(id);
  return { ...selection, excluded };
}

/** Drags an edge to a row; it never crosses the other edge. */
export function moveEdge(
  list: readonly RangeMessage[],
  selection: RangeSelection,
  edge: "a" | "b",
  id: string,
): RangeSelection {
  const at = indexOf(list, id);
  if (at < 0) return selection;
  let target = id;
  if (edge === "a" && at > indexOf(list, selection.b)) target = selection.b;
  if (edge === "b" && at < indexOf(list, selection.a)) target = selection.a;
  if (selection[edge] === target) return selection;
  const next = { ...selection, [edge]: target };
  return { ...next, excluded: clampExcluded(list, next.a, next.b, selection.excluded) };
}

/** Arrow keys on an edge: one row up (-1) or down (+1). */
export function stepEdge(
  list: readonly RangeMessage[],
  selection: RangeSelection,
  edge: "a" | "b",
  delta: -1 | 1,
): RangeSelection {
  const at = indexOf(list, selection[edge]) + delta;
  const row = list[Math.max(0, Math.min(list.length - 1, at))];
  return row ? moveEdge(list, selection, edge, row.id) : selection;
}

/**
 * Left-out rows collapse to one line; consecutive ones share it. Returns the first row of each run (with the whole
 * run) and the rows hidden under it. Rows in `open` were expanded by the person and stay as they are.
 */
export function excludedRuns(
  list: readonly RangeMessage[],
  selection: RangeSelection,
  open: ReadonlySet<string> = new Set(),
): { heads: Map<string, RangeMessage[]>; hidden: Set<string> } {
  const { range } = selectionInfo(list, selection);
  const heads = new Map<string, RangeMessage[]>();
  const hidden = new Set<string>();
  let run: RangeMessage[] = [];
  const flush = () => {
    const [head, ...rest] = run;
    if (head) {
      heads.set(head.id, run);
      for (const message of rest) hidden.add(message.id);
    }
    run = [];
  };
  for (const message of range) {
    const left = selection.excluded.has(message.id) && !open.has(message.id);
    if (left) run.push(message);
    else flush();
  }
  flush();
  return { heads, hidden };
}