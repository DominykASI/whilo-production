// The Drive: the workspace's document library — reports, org charts, tables and diffs people and agents leave
// behind (the upstream Drive's artifact surface). Documents are markdown records served by /api/drive
// (server/drive.ts); this page lists them, creates one from text and reads one back. Not wired into navigation yet.
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ClipboardList, FilePlus2, FileText, GitCompare, Network, Plus, Table, Trash2 } from "lucide-react";

import { ChatMarkdown } from "@/components/ChatMarkdown";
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
          <span className="truncate">{doc.author.name}</span>
          <span aria-hidden>·</span>
          <time dateTime={new Date(doc.updatedAt).toISOString()}>{when}</time>
        </span>
      </span>
    </button>
  );
}

function NewDriveForm({ onCreate, onCancel }: { onCreate: (draft: DriveDocDraft) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DriveDocKind>("document");
  const [content, setContent] = useState("");
  const checked = checkDriveDocDraft({ title, kind, content });
  const submit = () => {
    if (!checked.ok) return;
    onCreate(checked.draft);
  };
  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-2xl border border-hairline bg-card p-4"
      onSubmit={(event) => { event.preventDefault(); submit(); }}
    >
      <input
        autoFocus
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("drive.field.title")}
        className="w-full rounded-lg border border-hairline bg-inset px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
      />
      <div className="flex items-center gap-3">
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as DriveDocKind)}
          aria-label={t("drive.field.kind")}
          className="rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-sm text-ink outline-none focus:border-accent"
        >
          {DRIVE_DOC_KINDS.map((one) => <option key={one} value={one}>{t(KIND_LABEL[one])}</option>)}
        </select>
        <span className="text-xs text-ink-secondary">{t("drive.field.contentHint")}</span>
      </div>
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
        <button type="submit" disabled={!checked.ok} className="rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40">
          {t("drive.create")}
        </button>
      </div>
    </form>
  );
}

function DriveDocViewer({ doc, onBack, onDelete }: { doc: WireDriveDoc; onBack: () => void; onDelete: (doc: WireDriveDoc) => void }) {
  const [asking, setAsking] = useState(false);
  const when = localizedRelativeTime(doc.updatedAt, activeLocale());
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
              <span>{doc.author.name}</span>
              <span aria-hidden>·</span>
              <time dateTime={new Date(doc.updatedAt).toISOString()}>{when}</time>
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

export interface DriveViewProps {
  docs: readonly WireDriveDoc[];
  selected: WireDriveDoc | null;
  creating: boolean;
  failed?: boolean;
  onSelect: (doc: WireDriveDoc) => void;
  onBack: () => void;
  onNew: () => void;
  onCancelNew: () => void;
  onCreate: (draft: DriveDocDraft) => void;
  onDelete: (doc: WireDriveDoc) => void;
}

/** Pure view: the document list, the create form and the read-only viewer. */
export function DriveView({ docs, selected, creating, failed, onSelect, onBack, onNew, onCancelNew, onCreate, onDelete }: DriveViewProps) {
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
          {selected ? (
            <DriveDocViewer doc={selected} onBack={onBack} onDelete={onDelete} />
          ) : creating ? (
            <NewDriveForm onCreate={onCreate} onCancel={onCancelNew} />
          ) : docs.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-hairline px-5 py-8">
              <FilePlus2 className="h-6 w-6 text-ink-secondary" strokeWidth={1.5} />
              <p className="text-sm font-medium text-ink">{t("drive.empty.title")}</p>
              <p className="text-[13px] text-ink-secondary">{t("drive.empty.body")}</p>
              <button type="button" onClick={onNew} className="mt-1 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90">
                {t("drive.new")}
              </button>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {docs.map((doc) => (
                <li key={doc.id}>
                  <DriveDocRow doc={doc} onOpen={() => onSelect(doc)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/** The Drive page: fetches /api/drive itself (the page is not wired into the store or navigation yet). */
export function DrivePage() {
  const [docs, setDocs] = useState<WireDriveDoc[] | null>(null);
  const [failed, setFailed] = useState(false);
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
    driveDocsApi.create(draft)
      .then(({ doc }) => {
        setDocs((current) => [...(current ?? []), doc]);
        setSelectedId(doc.id);
        setCreating(false);
      })
      .catch(() => setFailed(true));
  };

  const remove = (doc: WireDriveDoc) => {
    driveDocsApi.remove(doc.id)
      .then(() => {
        setDocs((current) => (current ?? []).filter((one) => one.id !== doc.id));
        setSelectedId((current) => (current === doc.id ? null : current));
      })
      .catch(() => setFailed(true));
  };

  return (
    <DriveView
      docs={sorted}
      selected={selected}
      creating={creating}
      failed={failed}
      onSelect={(doc) => { setSelectedId(doc.id); setCreating(false); }}
      onBack={() => setSelectedId(null)}
      onNew={() => { setCreating(true); setSelectedId(null); }}
      onCancelNew={() => setCreating(false)}
      onCreate={create}
      onDelete={remove}
    />
  );
}
