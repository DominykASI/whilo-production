// "Import template" inside New bot: pick a shared .openmaus.json, see what it carries, add it.
// Library packages register a preset; team packages add their bots directly.
import { AlertTriangle, BookOpen, Check, Image as ImageIcon, Loader2, NotebookPen, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";

import { t } from "@/lib/i18n";
import { parseTemplateFile, templateSecretFindings, type TemplateFilePreview } from "@/lib/bot-template";
import { addTemplate } from "@/lib/template-add";
import { useStore, type Action } from "@/state/store";
import type { PackageDocument } from "../../shared/package-format";

interface PickedTemplate {
  document: PackageDocument;
  raw: string;
  preview: TemplateFilePreview;
  secrets: string[];
}

export function BotTemplateImport({ onImported }: { onImported: (presetId: string | null) => void }) {
  const { dispatch } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<PickedTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const raw = await file.text();
      const { document, preview } = parseTemplateFile(raw);
      setPicked({ document, raw, preview, secrets: templateSecretFindings(raw) });
    } catch (cause) {
      setPicked(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const add = async () => {
    if (!picked || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await addTemplate(picked.document, dispatch as (action: Action) => void);
      const presets = (result as unknown as { presets?: Array<{ id: string }> }).presets ?? [];
      onImported(presets[0]?.id ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  };

  const chip = "flex items-center gap-1.5 rounded-full bg-raised px-3 py-1.5 text-[12px] text-ink-secondary";
  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] text-ink-secondary hover:bg-control hover:text-ink"
      >
        <Upload size={13} />
        {t("templateImport.button")}
      </button>
      {error && !picked && <p role="alert" className="mt-1 text-[12px] text-danger">{error}</p>}
      {picked && createPortal(
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setPicked(null);
        }}>
          <div role="dialog" aria-modal="true" aria-labelledby="template-import-title"
            className="flex max-h-[90vh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-hairline/50 bg-panel text-ink shadow-2xl outline-none">
            <header className="flex items-start justify-between gap-3 px-6 pb-2 pt-5">
              <div>
                <h2 id="template-import-title" className="text-[17px] font-semibold">{t("templateImport.title")}</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">{t("templateImport.intro")}</p>
              </div>
              <button aria-label={t("common.close")} disabled={busy} onClick={() => setPicked(null)} className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised"><X size={18} /></button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2">
              <div className="rounded-xl border border-hairline/40 px-4 py-3">
                <div className="text-[15px] font-medium text-ink">{picked.preview.presetName ?? picked.preview.name}</div>
                {(picked.preview.botName || picked.preview.presetDescription || picked.preview.tagline) && (
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
                    {[picked.preview.botName, picked.preview.presetDescription || picked.preview.tagline].filter(Boolean).join(" · ")}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2 text-[12px] text-ink-secondary">
                  {picked.preview.skills.length > 0 && <span className={chip}><BookOpen size={13} />{t("templateImport.skills", { count: picked.preview.skills.length })}</span>}
                  {picked.preview.notes > 0 && <span className={chip}><NotebookPen size={13} />{t("templateImport.notes", { count: picked.preview.notes })}</span>}
                  {picked.preview.hasPicture && <span className={chip}><ImageIcon size={13} />{t("templateImport.picture")}</span>}
                  {picked.preview.playbooks.length > 0 && <span className={chip}>{t("templateImport.playbooks", { count: picked.preview.playbooks.length })}</span>}
                </div>
                {picked.preview.skills.length > 0 && <p className="mt-2 break-words text-[12px] text-ink-secondary">{picked.preview.skills.join(", ")}</p>}
                <p className="mt-2 text-[12px] text-ink-secondary">
                  {picked.preview.author ? t("templateImport.by", { author: picked.preview.author, release: picked.preview.release }) : t("templateImport.release", { release: picked.preview.release })}
                </p>
              </div>
              {picked.secrets.length > 0 && (
                <div className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-[13px] text-ink">
                  <div className="flex items-center gap-2 font-medium text-danger"><AlertTriangle size={15} />{t("templateImport.secretTitle")}</div>
                  <p className="mt-1 text-ink-secondary">{t("templateImport.secretBody")}</p>
                  <p className="mt-1 break-words font-mono text-[12px] text-ink-secondary">{picked.secrets.join(", ")}</p>
                </div>
              )}
              {picked.preview.agents.length > 0 && (
                <p className="mt-3 text-[12px] leading-relaxed text-ink-secondary">{t("templateImport.teamNote", { count: picked.preview.agents.length })}</p>
              )}
              {error && <p role="alert" className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-[13px] text-danger">{error}</p>}
            </div>
            <footer className="flex justify-end gap-2 border-t border-hairline/35 px-6 py-3">
              <button disabled={busy} onClick={() => setPicked(null)} className="rounded-lg px-3 py-2 text-[13px] text-ink-secondary hover:bg-raised">{t("common.cancel")}</button>
              <button disabled={busy} onClick={() => void add()}
                className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                {busy ? t("templateImport.adding") : t("templateImport.add")}
              </button>
            </footer>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
