// The Drive: the team's document library — reports, org charts, tables and diffs people and agents leave
// behind. Documents are markdown records served by /api/drive (server/drive.ts); this page lists them with
// search, kind chips and sorting, creates one from text or an imported Markdown file, and reads one back.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Bot,
  ClipboardList,
  FilePlus2,
  FileText,
  FileUp,
  GitCompare,
  Network,
  Plus,
  Search,
  Table,
  Trash2,
  User,
  Users,
} from "lucide-react";

import { ChatMarkdown } from "@/components/ChatMarkdown";
import { EmptyState } from "@/components/empty-state/EmptyState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  checkDriveDocDraft,
  driveDocExcerpt,
  driveDocsApi,
  DRIVE_DOC_KINDS,
  sortDriveDocs,
  takeDriveDocOpen,
  type DriveDocDraft,
  type DriveDocKind,
  type WireDriveDoc,
} from "@/lib/drive";
import { activeLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { localizedRelativeTime } from "@/lib/relative-time";
import {
  checkDriveImportFile,
  filterDriveDocs,
  isDriveDocFilterActive,
  sortDriveDocsBy,
  type DriveDocKindFilter,
  type DriveDocSort,
} from "./drive-list";

const KIND_ICON: Record<DriveDocKind, typeof FileText> = {
  document: FileText,
  report: ClipboardList,
  table: Table,
  diff: GitCompare,
  diagram: Network,
};

const KIND_LABEL: Record<DriveDocKind, LocaleKey> = {
  document: "drive.kind.document",
  report: "drive.kind.report",
  table: "drive.kind.table",
  diff: "drive.kind.diff",
  diagram: "drive.kind.diagram",
};

function KindBadge({ kind }: { kind: DriveDocKind }) {
  const Icon = KIND_ICON[kind];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2 py-0.5 text-[11px] text-ink-secondary">
      <Icon className="h-3 w-3" strokeWidth={2} />
      {t(KIND_LABEL[kind])}
    </span>
  );
}

function AuthorName({ author }: { author: WireDriveDoc["author"] }) {
  const Icon = author.type === "agent" ? Bot : User;
  return (
    <span className="inline-flex min-w-0 items-center gap-1" title={t(author.type === "agent" ? "dr.author.agent" : "dr.author.person")}>
      <Icon className="h-3 w-3 shrink-0" strokeWidth={2} />
      <span className="truncate">{author.name}</span>
    </span>
  );
}

function DriveDocRow({ doc, onOpen }: { doc: WireDriveDoc; onOpen: () => void }) {
  const excerpt = driveDocExcerpt(doc.content);
  const when = localizedRelativeTime(doc.updatedAt, activeLocale());
  const Icon = KIND_ICON[doc.kind];
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 rounded-2xl border border-hairline bg-card px-4 py-3 text-left transition-colors hover:bg-white/[0.02]">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-inset text-ink-secondary">
        <Icon className="h-4 w-4" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">{doc.title}</span>
        {excerpt ? <span className="mt-0.5 block truncate text-[13px] text-ink-secondary">{excerpt}</span> : null}
        <span className="mt-1 flex items-center gap-2 text-[11px] text-ink-secondary">
          <KindBadge kind={doc.kind} />
          <AuthorName author={doc.author} />
          <span aria-hidden>·</span>
          <time dateTime={new Date(doc.updatedAt).toISOString()}>{when}</time>
        </span>
      </span>
    </button>
  );
}

const KIND_CHIPS: readonly DriveDocKindFilter[] = ["all", ...DRIVE_DOC_KINDS];

function chipLabel(kind: DriveDocKindFilter): string {
  return kind === "all" ? t("dr.filter.all") : t(KIND_LABEL[kind]);
}

function DriveToolbar({
  query,
  kind,
  sort,
  shown,
  total,
  onQuery,
  onKind,
  onSort,
  onClear,
}: {
  query: string;
  kind: DriveDocKindFilter;
  sort: DriveDocSort;
  shown: number;
  total: number;
  onQuery: (query: string) => void;
  onKind: (kind: DriveDocKindFilter) => void;
  onSort: (sort: DriveDocSort) => void;
  onClear: () => void;
}) {
  const filtered = shown !== total;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-secondary" />
          <input
            type="search"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder={t("dr.search.placeholder")}
            aria-label={t("dr.search.placeholder")}
            className="w-full rounded-full border border-hairline bg-inset py-1.5 pl-8 pr-3 text-sm text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
          />
        </label>
        <label className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-inset px-2.5 py-1.5 text-xs text-ink-secondary">
          <ArrowUpDown className="h-3 w-3" strokeWidth={2} />
          <span className="sr-only">{t("dr.sort.label")}</span>
          <select
            value={sort}
            onChange={(event) => onSort(event.target.value as DriveDocSort)}
            aria-label={t("dr.sort.label")}
            className="bg-transparent text-xs text-ink outline-none"
          >
            <option value="recent">{t("dr.sort.recent")}</option>
            <option value="title">{t("dr.sort.title")}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("dr.filter.label")}>
        {KIND_CHIPS.map((one) => {
          const active = kind === one;
          return (
            <button
              key={one}
              type="button"
              aria-pressed={active}
              onClick={() => onKind(one)}
              className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${active ? "border-accent bg-accent/10 text-ink" : "border-hairline text-ink-secondary hover:text-ink"}`}
            >
              {chipLabel(one)}
            </button>
          );
        })}
        <span className="ml-auto text-[11px] text-ink-secondary">
          {filtered ? (
            <>
              {t("dr.results", { shown, total })}
              <button type="button" onClick={onClear} className="ml-2 text-accent hover:underline">{t("dr.clearFilters")}</button>
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
}

function DriveDocViewer({ doc, onBack, onDelete }: { doc: WireDriveDoc; onBack: () => void; onDelete: (doc: WireDriveDoc) => void }) {
  const [asking, setAsking] = useState(false);
  const when = localizedRelativeTime(doc.updatedAt, activeLocale());
  const created = localizedRelativeTime(doc.createdAt, activeLocale());
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-2">
        <button type="button" onClick={onBack} className="inline-flex w-fit items-center gap-1.5 text-sm text-ink-secondary transition-colors hover:text-ink">
          <ArrowLeft className="h-4 w-4" />
          {t("drive.back")}
        </button>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-ink">{doc.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <KindBadge kind={doc.kind} />
              <AuthorName author={doc.author} />
              <span aria-hidden>·</span>
              <time dateTime={new Date(doc.updatedAt).toISOString()}>{when}</time>
              <span aria-hidden>·</span>
              <span>{t("dr.created", { when: created })}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("common.delete")}
          </button>
        </div>
      </header>
      <div className="rounded-2xl border border-hairline bg-card px-5 py-4">
        {doc.content.trim()
          ? <ChatMarkdown text={doc.content} />
          : <p className="text-sm text-ink-secondary">{t("drive.empty.content")}</p>}
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
        <Users className="h-3 w-3" strokeWidth={2} />
        {t("dr.visibility.all")}
      </p>
      <ConfirmDialog
        open={asking}
        title={t("drive.delete.title", { title: doc.title })}
        body={t("drive.delete.body")}
        confirmLabel={t("common.delete")}
        tone="danger"
        onCancel={() => setAsking(false)}
        onConfirm={() => { setAsking(false); onDelete(doc); }}
      />
    </article>
  );
}

function NewDriveForm({ onCreate, onCancel, pending }: { onCreate: (draft: DriveDocDraft) => void; onCancel: () => void; pending?: boolean }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DriveDocKind>("document");
  const [content, setContent] = useState("");
  const [dragging, setDragging] = useState(false);
  const [importError, setImportError] = useState<LocaleKey | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const checked = checkDriveDocDraft({ title, kind, content });
  const submit = () => {
    if (!checked.ok || pending) return;
    onCreate(checked.draft);
  };
  const importFile = async (file: File | undefined | null) => {
    if (!file) return;
    const result = await checkDriveImportFile(file);
    if (!result.ok) {
      setImportError(result.error === "tooLarge" ? "dr.import.tooLarge" : result.error === "unsupported" ? "dr.import.unsupported" : "dr.import.failed");
      return;
    }
    setImportError(null);
    setTitle((current) => current.trim() || result.title || t("dr.import.untitled"));
    setContent(result.content);
  };
  return (
    <form
      className={`relative mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors ${dragging ? "border-accent" : "border-hairline"}`}
      onSubmit={(event) => { event.preventDefault(); submit(); }}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void importFile(event.dataTransfer.files?.[0]);
      }}
    >
      {dragging ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-app/80 text-sm text-ink">
          {t("dr.import.dropHere")}
        </div>
      ) : null}
      <input
        autoFocus
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("drive.field.title")}
        className="w-full rounded-lg border border-hairline bg-inset px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
      />
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as DriveDocKind)}
          aria-label={t("drive.field.kind")}
          className="rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-sm text-ink outline-none focus:border-accent"
        >
          {DRIVE_DOC_KINDS.map((one) => <option key={one} value={one}>{t(KIND_LABEL[one])}</option>)}
        </select>
        <span className="text-xs text-ink-secondary">{t("drive.field.contentHint")}</span>
        <span className="ml-auto flex items-center gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            className="hidden"
            onChange={(event) => { void importFile(event.target.files?.[0]); event.target.value = ""; }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-[11px] text-ink-secondary transition-colors hover:text-ink"
          >
            <FileUp className="h-3 w-3" strokeWidth={2} />
            {t("dr.import.pick")}
          </button>
        </span>
      </div>
      {importError ? <p role="alert" className="text-xs text-red-400">{t(importError)}</p> : null}
      <p className="text-[11px] text-ink-secondary">{t("dr.import.hint")}</p>
      <textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder={t("drive.field.content")}
        rows={10}
        className="w-full resize-y rounded-lg border border-hairline bg-inset px-3 py-2 font-mono text-[13px] leading-relaxed text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-full px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink">
          {t("common.cancel")}
        </button>
        <button type="submit" disabled={!checked.ok || pending} className="rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40">
          {t("drive.create")}
        </button>
      </div>
    </form>
  );
}

export interface DriveViewProps {
  docs: readonly WireDriveDoc[];
  selected: WireDriveDoc | null;
  creating: boolean;
  failed?: boolean;
  loading?: boolean;
  saving?: boolean;
  saveFailed?: boolean;
  onSelect: (doc: WireDriveDoc) => void;
  onBack: () => void;
  onNew: () => void;
  onCancelNew: () => void;
  onCreate: (draft: DriveDocDraft) => void;
  onDelete: (doc: WireDriveDoc) => void;
}

/** Pure view: the document list with its toolbar, the create form and the read-only viewer. */
export function DriveView({ docs, selected, creating, failed, loading, saving, saveFailed, onSelect, onBack, onNew, onCancelNew, onCreate, onDelete }: DriveViewProps) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<DriveDocKindFilter>("all");
  const [sort, setSort] = useState<DriveDocSort>("recent");
  const filter = useMemo(() => ({ query, kind }), [query, kind]);
  const shown = useMemo(() => sortDriveDocsBy(filterDriveDocs(docs, filter), sort), [docs, filter, sort]);
  const pristine = !isDriveDocFilterActive(filter) && sort === "recent";
  const recent = pristine && docs.length > 4 ? sortDriveDocsBy(docs, "recent").slice(0, 4) : [];
  const rest = recent.length ? shown.filter((doc) => !recent.includes(doc)) : shown;
  return (
    <div className="flex h-full min-h-0 flex-col bg-app text-ink">
      <header className="flex shrink-0 items-center gap-3 border-b border-hairline/40 px-6 py-4">
        <FileText className="h-[18px] w-[18px] text-ink-secondary" strokeWidth={2} />
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold">{t("drive.title")}</h1>
        {!selected && !creating ? (
          <button type="button" onClick={onNew} className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90">
            <Plus className="h-4 w-4" strokeWidth={2} />
            {t("drive.new")}
          </button>
        ) : null}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-6">
          <p className="text-[13px] text-ink-secondary">{t("drive.subtitle")}</p>
          {failed ? <p role="alert" className="text-sm text-red-400">{t("drive.error")}</p> : null}
          {saveFailed ? <p role="alert" className="text-sm text-red-400">{t("dr.saveError")}</p> : null}
          {selected ? (
            <DriveDocViewer doc={selected} onBack={onBack} onDelete={onDelete} />
          ) : creating ? (
            <NewDriveForm onCreate={onCreate} onCancel={onCancelNew} pending={saving} />
          ) : loading ? (
            <p className="text-sm text-ink-secondary">{t("dr.loading")}</p>
          ) : docs.length === 0 ? (
            <EmptyState
              className="rounded-2xl border border-dashed border-hairline"
              icon={FilePlus2}
              title={t("drive.empty.title")}
              body={`${t("drive.empty.body")} ${t("dr.empty.hint")}`}
              example={{ title: t("es.drive.exampleTitle"), detail: t("es.drive.exampleDetail") }}
              primaryAction={{ label: t("drive.new"), onClick: onNew, icon: Plus }}
            />
          ) : (
            <>
              <DriveToolbar
                query={query}
                kind={kind}
                sort={sort}
                shown={shown.length}
                total={docs.length}
                onQuery={setQuery}
                onKind={setKind}
                onSort={setSort}
                onClear={() => { setQuery(""); setKind("all"); }}
              />
              {recent.length ? (
                <section aria-label={t("dr.recent")} className="flex flex-col gap-2">
                  <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">{t("dr.recent")}</h2>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {recent.map((doc) => {
                      const Icon = KIND_ICON[doc.kind];
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => onSelect(doc)}
                          className="flex shrink-0 items-center gap-2 rounded-full border border-hairline bg-card py-1.5 pl-2 pr-3 text-xs text-ink transition-colors hover:bg-white/[0.02]"
                        >
                          <Icon className="h-3.5 w-3.5 text-ink-secondary" strokeWidth={2} />
                          <span className="max-w-[180px] truncate">{doc.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : null}
              {shown.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-hairline px-5 py-8 text-center text-sm text-ink-secondary">{t("dr.noResults")}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {(recent.length ? rest : shown).map((doc) => (
                    <li key={doc.id}>
                      <DriveDocRow doc={doc} onOpen={() => onSelect(doc)} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The Drive page: fetches /api/drive itself. Mounted by App.tsx when the sidebar surface is "drive". */
export function DrivePage() {
  const [docs, setDocs] = useState<WireDriveDoc[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const reload = () => {
    driveDocsApi.list()
      .then((body) => { setDocs(body.docs); setFailed(false); })
      .catch(() => setFailed(true));
  };
  useEffect(() => { reload(); }, []);
  useEffect(() => {
    const pending = takeDriveDocOpen();
    if (pending) setSelectedId(pending);
  }, []);

  const sorted = useMemo(() => sortDriveDocs(docs ?? []), [docs]);
  const selected = sorted.find((doc) => doc.id === selectedId) ?? null;

  const create = (draft: DriveDocDraft) => {
    setSaving(true);
    setSaveFailed(false);
    driveDocsApi.create(draft)
      .then(({ doc }) => {
        setDocs((current) => [...(current ?? []), doc]);
        setSelectedId(doc.id);
        setCreating(false);
      })
      .catch(() => setSaveFailed(true))
      .finally(() => setSaving(false));
  };

  const remove = (doc: WireDriveDoc) => {
    setSaveFailed(false);
    driveDocsApi.remove(doc.id)
      .then(() => {
        setDocs((current) => (current ?? []).filter((one) => one.id !== doc.id));
        setSelectedId((current) => (current === doc.id ? null : current));
      })
      .catch(() => setSaveFailed(true));
  };

  return (
    <DriveView
      docs={sorted}
      selected={selected}
      creating={creating}
      failed={failed}
      loading={docs === null && !failed}
      saving={saving}
      saveFailed={saveFailed}
      onSelect={(doc) => { setSelectedId(doc.id); setCreating(false); setSaveFailed(false); }}
      onBack={() => setSelectedId(null)}
      onNew={() => { setCreating(true); setSelectedId(null); }}
      onCancelNew={() => setCreating(false)}
      onCreate={create}
      onDelete={remove}
    />
  );
}
