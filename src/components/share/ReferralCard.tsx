import { Check, Copy, ImageDown, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { productName } from "@/lib/brand";
import { copyText } from "@/lib/copy-text";
import { t } from "@/lib/i18n";
import { referralLink } from "@/lib/referral";
import { renderReferralCard } from "@/lib/share-card";

export interface ReferralPet {
  name?: string;
  avatarUrl?: string | null;
  tagline?: string;
}

/**
 * The "Made with Whilo" share dialog: pet avatar, tagline and the person's referral link on a
 * 1200×630 PNG, with copy-PNG and copy-link actions. Standalone — mount it from settings/about or
 * any share surface with `<ReferralCard pet={…} onClose={…} />`. `code` is reserved for a future
 * per-user referral id; today referralLink() returns the bare base.
 */
export function ReferralCard({ pet, code, onClose }: { pet?: ReferralPet; code?: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [imageState, setImageState] = useState<"idle" | "busy" | "copied" | "saved" | "failed">("idle");
  const [linkCopied, setLinkCopied] = useState(false);
  const [error, setError] = useState("");
  const link = referralLink(code);
  const name = pet?.name?.trim() || productName();
  const avatarUrl = pet?.avatarUrl ?? "/whilo-chief-avatar.png";
  const tagline = pet?.tagline?.trim() || t("rf.cardTagline");

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);

  const cardBlob = () => renderReferralCard({ name, tagline, avatarUrl, link });

  const downloadPng = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "made-with-whilo.png";
    try {
      document.body.appendChild(anchor);
      anchor.click();
    } finally {
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  };

  const copyPng = async () => {
    if (imageState === "busy") return;
    setImageState("busy");
    setError("");
    try {
      const blob = await cardBlob();
      let copied = false;
      try {
        if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          copied = true;
        }
      } catch {
        copied = false;
      }
      if (copied) {
        setImageState("copied");
      } else {
        // Clipboard image writes need a focused window and PNG support; saving the file is the honest fallback.
        downloadPng(blob);
        setImageState("saved");
      }
      window.setTimeout(() => setImageState("idle"), 2500);
    } catch (cause) {
      setImageState("failed");
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const copyLinkAction = async () => {
    const result = await copyText(link);
    if (result === "copied") {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } else {
      setError(t("rf.copyFailed"));
    }
  };

  const imageLabel = imageState === "copied" ? t("rf.copied")
    : imageState === "saved" ? t("rf.savedPng")
    : imageState === "busy" ? t("rf.preparing")
    : t("rf.copyImage");

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget && imageState !== "busy") onClose();
    }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="referral-card-title" tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-hairline/50 bg-panel text-ink shadow-2xl outline-none"
        onKeyDown={(event) => {
          if (event.key === "Escape" && imageState !== "busy") { event.stopPropagation(); onClose(); }
          if (event.key === "Tab") {
            const controls = dialogRef.current?.querySelectorAll<HTMLElement>("input:enabled, textarea:enabled, button:enabled");
            if (!controls?.length) return;
            const first = controls[0]!, last = controls[controls.length - 1]!;
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          }
        }}>
        <header className="flex items-start justify-between gap-3 px-6 pb-2 pt-5">
          <div>
            <h2 id="referral-card-title" className="text-[17px] font-semibold">{t("rf.title")}</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">{t("rf.intro")}</p>
          </div>
          <button aria-label={t("presetShare.close")} disabled={imageState === "busy"} onClick={onClose} className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised"><X size={18} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2">
          <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-ink-tertiary">{t("rf.linkLabel")}</p>
          <p className="mt-1 break-all rounded-lg border border-hairline/50 bg-inset px-3 py-2 font-mono text-[12px] text-ink-secondary">{link}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copyPng()} disabled={imageState === "busy"}
              className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-[13px] font-medium text-white disabled:opacity-40">
              {imageState === "busy" ? <Loader2 size={14} className="animate-spin" /> : imageState === "copied" || imageState === "saved" ? <Check size={14} /> : <ImageDown size={14} />}
              {imageLabel}
            </button>
            <button type="button" onClick={() => void copyLinkAction()}
              className="flex items-center gap-2 rounded-lg border border-hairline/50 px-3 py-2 text-[13px] text-ink hover:bg-raised">
              {linkCopied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
              {linkCopied ? t("rf.copied") : t("rf.copyLink")}
            </button>
          </div>
          {imageState === "failed" && <p className="mt-2 text-[12px] text-ink-secondary">{t("rf.imageHint")}</p>}
        </div>

        {error && <p role="alert" className="mx-6 mb-2 rounded-lg bg-danger/10 px-3 py-2 text-[13px] text-danger">{error}</p>}
        <footer className="flex justify-end border-t border-hairline/35 px-6 py-3">
          <button onClick={onClose} className="rounded-lg px-3 py-2 text-[13px] text-ink-secondary hover:bg-raised">{t("common.done")}</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
