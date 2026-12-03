"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Clip } from "@/lib/clips";
import { prepareClip, saveClip, type ActionResult, type ClipInput } from "../../actions";
import { faststart } from "@/lib/faststart";
import { Modal } from "../../Modal";
import { btnPri, btnSec, field as fieldLabel, input as inputCls } from "../../ui";

export type Rec = { id: string; title: string };
const field = inputCls;
const label = fieldLabel;

/** صورة مصغّرة من الفيديو نفسه (من ثانية ١ أو نصه لو أقصر)، من غير ما نرفعه الأول */
function makePoster(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const done = (b: Blob | null) => {
      URL.revokeObjectURL(url);
      resolve(b);
    };
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(1, (v.duration || 2) / 2);
    };
    v.onseeked = () => {
      const c = document.createElement("canvas");
      const scale = Math.min(1, 720 / Math.max(v.videoWidth, 1));
      c.width = Math.round(v.videoWidth * scale);
      c.height = Math.round(v.videoHeight * scale);
      const ctx = c.getContext("2d");
      if (!ctx) return done(null);
      ctx.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b), "image/jpeg", 0.82);
    };
    v.onerror = () => done(null);
    v.src = url;
  });
}

function put(url: string, body: Blob, type: string, onProgress?: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`R2 رفض الرفع (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("الرفع اتقطع. اتأكد من النت ومن إعداد CORS على الـ bucket."));
    xhr.send(body);
  });
}

/**
 * لو اللي اتلزق رابط تلاوة من الموقع نفسه (https://…/fard/fard-1446-7-1-isha أو /fard/…)،
 * بيرجّع الـ id بتاعها (آخر جزء في الرابط). أي حاجة تانية بترجع undefined.
 */
function recordingIdFromLink(text: string): string | undefined {
  const t = text.trim();
  if (!/^(https?:\/\/|\/)/.test(t)) return undefined;
  try {
    const parts = new URL(t, "https://x").pathname.split("/").filter(Boolean);
    return parts.length >= 2 ? decodeURIComponent(parts[parts.length - 1]) : undefined;
  } catch {
    return undefined;
  }
}

/** خانات بيانات المقطع: مشتركة بين الرفع والتعديل */
export function MetaFields({
  v,
  set,
  recordings,
  tags,
  disabled,
}: {
  v: ClipInput;
  set: (p: Partial<ClipInput>) => void;
  recordings: Rec[];
  /** التصنيفات اللي اتكتبت قبل كده: بتظهر اقتراحات */
  tags: string[];
  disabled?: boolean;
}) {
  const recTitle = recordings.find((r) => r.id === v.recordingId)?.title ?? "";
  const [recQuery, setRecQuery] = useState(recTitle);
  useEffect(() => setRecQuery(recTitle), [recTitle]);
  const listId = useRef(`recs-${Math.random().toString(36).slice(2)}`).current;
  const tagListId = useRef(`tags-${Math.random().toString(36).slice(2)}`).current;

  return (
    <div className="grid gap-4">
      <label className={label}>
        العنوان *
        <input value={v.title} onChange={(e) => set({ title: e.target.value })} disabled={disabled} className={field} placeholder="مثلًا: وما تدري نفس بأي أرض تموت" />
      </label>
      <label className={label}>
        <span>
          وصف قصير <span className="font-normal text-muted">(اختياري)</span>
        </span>
        <input value={v.description ?? ""} onChange={(e) => set({ description: e.target.value })} disabled={disabled} className={field} placeholder="مثلًا: تلاوة عراقية بخاتمة أبوية" />
      </label>
      <div className="flex flex-col gap-1.5">
        <label className={label}>
          <span>
            التصنيف <span className="font-normal text-muted">(اختياري: بيظهر فوق العنوان، والضغط عليه بيعرض كل المقاطع اللي زيه)</span>
          </span>
          <input
            list={tagListId}
            value={v.tag ?? ""}
            maxLength={30}
            onChange={(e) => set({ tag: e.target.value || undefined })}
            disabled={disabled}
            className={field}
            placeholder="اختار من اللي قبل كده أو اكتب تصنيف جديد"
          />
        </label>
        <datalist id={tagListId}>
          {tags.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="تصنيفات مستخدمة">
            {tags.slice(0, 12).map((t) => (
              <button
                key={t}
                type="button"
                disabled={disabled}
                aria-pressed={v.tag === t}
                onClick={() => set({ tag: v.tag === t ? undefined : t })}
                className={`min-h-8 rounded-full px-3 text-xs font-semibold transition-colors ${v.tag === t ? "bg-accent text-accent-ink" : "border border-line-strong text-[#C9D2CD] hover:border-gold/50"}`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
      <label className={label}>
        <span>
          مقتطع من <span className="font-normal text-muted">(اختياري: التلاوة أو الدرس أو الخطبة الكاملة)</span>
        </span>
        <input
          list={listId}
          value={recQuery}
          onChange={(e) => {
            const text = e.target.value;
            // رابط التلاوة من الموقع: بنربط بيه على طول
            const fromLink = recordingIdFromLink(text);
            if (fromLink) {
              set({ recordingId: fromLink });
              setRecQuery(recordings.find((r) => r.id === fromLink)?.title ?? text.trim());
              return;
            }
            setRecQuery(text);
            const hit = recordings.find((r) => r.title === text);
            set({ recordingId: hit?.id ?? (text ? v.recordingId : undefined) });
          }}
          disabled={disabled}
          className={field}
          placeholder="الزق رابط التلاوة من الموقع، أو اكتب العنوان واختار من القايمة"
        />
        <datalist id={listId}>
          {recordings.map((r) => (
            <option key={r.id} value={r.title} />
          ))}
        </datalist>
        {v.recordingId && (
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gold-soft">مربوط ✓</span>
            <span dir="ltr" className="text-muted">
              {v.recordingId}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                set({ recordingId: undefined });
                setRecQuery("");
              }}
              className="min-h-8 px-1 text-muted underline-offset-4 hover:text-text hover:underline"
            >
              إلغاء الربط
            </button>
          </span>
        )}
      </label>
    </div>
  );
}

const EMPTY: ClipInput = { title: "" };

/** زرار «+ رفع مقطع» ونافذته */
export function ClipUploadButton({ recordings, tags }: { recordings: Rec[]; tags: string[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [meta, setMeta] = useState<ClipInput>(EMPTY);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState<ActionResult | null>(null);

  useEffect(() => {
    if (!file) return setPreview(null);
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  // تحذير لو حد حاول يقفل الصفحة والرفع شغال
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setMsg(null);
  };

  const submit = async () => {
    if (!file) return setMsg({ ok: false, message: "اختار فيديو الأول" });
    if (!meta.title.trim()) return setMsg({ ok: false, message: "اكتب عنوان المقطع" });
    setBusy(true);
    setMsg(null);
    setProgress(0);
    try {
      const prep = await prepareClip(file.name);
      if (!prep.ok) throw new Error(prep.message);
      const poster = await makePoster(file);
      // «فهرس في الأول» قبل الرفع (زي scripts/optimize-clips.mjs): من غيره المتصفح بيحمّل المقطع كله قبل ما يشغّل.
      // لو الملف جاهز أصلًا أو مش مفهوم، بيترفع زي ما هو
      const body = /\.(mp4|mov|m4v)$/i.test(file.name) ? ((await faststart(file).catch(() => null)) ?? file) : file;
      await put(prep.videoUrl, body, file.type || "video/mp4", setProgress);
      if (poster) await put(prep.posterUrl, poster, "image/jpeg");
      const r = await saveClip({ ...meta, id: prep.id, videoKey: prep.videoKey, posterKey: poster ? prep.posterKey : undefined, notify });
      setMsg(r);
      if (r.ok) {
        setFile(null);
        setMeta(EMPTY);
        router.refresh();
      }
    } catch (err) {
      setMsg({ ok: false, message: err instanceof Error ? err.message : "تعذّر الرفع" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnPri}>
        + رفع مقطع
      </button>
      <Modal
        open={open}
        onClose={close}
        title="رفع مقطع"
        sub="فيديو طولي قصير (mp4)، بيتقلّب في صفحة المقتطفات. الصورة المصغّرة بتتعمل لوحدها."
        width={780}
        footer={
          <>
            <label className="me-auto flex min-h-11 items-center gap-2 text-[13px] text-[#C9D2CD]">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} disabled={busy} className="h-5 w-5 accent-[#CDAA62]" />
              ابعت إشعار للمشتركين
            </label>
            {msg && <span className={`text-sm ${msg.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{msg.message}</span>}
            <button type="button" onClick={close} disabled={busy} className={btnSec}>
              {msg?.ok ? "تمام" : "إلغاء"}
            </button>
            <button type="button" onClick={submit} disabled={busy || !file} className={btnPri}>
              {busy ? `جارٍ الرفع ${Math.round(progress * 100)}٪` : "ارفع واحفظ"}
            </button>
          </>
        }
      >
        <div className="grid gap-5 sm:grid-cols-[150px_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={busy}
              className="mx-auto flex aspect-[9/16] w-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-line-strong p-2 text-center text-xs text-muted hover:border-gold/60 sm:w-full"
            >
              {preview ? <video src={preview} muted playsInline className="h-full w-full object-cover" /> : "دوس واختار الفيديو"}
            </button>
            {busy && (
              <div className="h-1.5 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            )}
          </div>
          <input
            ref={input}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setFile(f);
              e.target.value = "";
            }}
          />
          <MetaFields v={meta} set={(p) => setMeta((m) => ({ ...m, ...p }))} recordings={recordings} tags={tags} disabled={busy} />
        </div>
      </Modal>
    </>
  );
}
