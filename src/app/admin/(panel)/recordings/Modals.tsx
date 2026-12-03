"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CatalogEntry } from "@/lib/admin/catalog";
import { classifyWith, deleteEntries, notifyNewUploads, prepareUpload, registerUpload, updateEntry, type ActionResult } from "../../actions";
import { Modal } from "../../Modal";
import { btnPri, btnSec, field } from "../../ui";
import { CoverUpload } from "../CoverUpload";
import { confirmDelete } from "./confirm";
import { emptyValues, missing, previewTitle, RecordingFields, toPatch, valuesOf, type FormValues } from "./RecordingForm";

function Msg({ r }: { r: ActionResult | null }) {
  if (!r) return null;
  return <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{r.message}</span>;
}

/** زرار «تعديل» في صف التسجيل، وبيفتح النافذة */
export function EditButton({ id, entry, hasCover, label }: { id: string; entry: CatalogEntry; hasCover: boolean; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<FormValues>(() => valuesOf(entry));
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<ActionResult | null>(null);

  const openIt = () => {
    setV(valuesOf(entry));
    setR(null);
    setOpen(true);
  };
  const save = async () => {
    const m = missing(v);
    if (m) return setR({ ok: false, message: m });
    setBusy(true);
    const res = await updateEntry(id, toPatch(v));
    setBusy(false);
    setR(res);
    if (res.ok) {
      setOpen(false);
      router.refresh();
    }
  };

  return (
    <>
      <button type="button" onClick={openIt} className="min-h-9 whitespace-nowrap rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
        تعديل
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="تعديل التسجيل"
        sub={label}
        width={720}
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!(await confirmDelete(1, label))) return;
                setBusy(true);
                const res = await deleteEntries([id]);
                setBusy(false);
                setR(res);
                if (res.ok) {
                  setOpen(false);
                  router.refresh();
                }
              }}
              className="me-auto min-h-11 px-2 text-sm font-semibold text-[#F0A49E] hover:underline"
            >
              حذف نهائي
            </button>
            <Msg r={r} />
            <button type="button" onClick={() => setOpen(false)} className={btnSec}>
              إلغاء
            </button>
            <button type="button" onClick={save} disabled={busy} className={btnPri}>
              {busy ? "جارٍ الحفظ…" : "احفظ"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <RecordingFields values={v} onChange={setV} disabled={busy} />
          {id.startsWith("custom-") ? (
            <div className={field}>
              الغلاف
              <CoverUpload id={id} hasCover={hasCover} onDone={() => router.refresh()} />
            </div>
          ) : (
            <p className="text-xs text-muted">
              الغلاف صورة الفيديو من يوتيوب ·{" "}
              <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer" className="text-gold-soft hover:underline">
                افتح في يوتيوب ↗
              </a>
            </p>
          )}
          {entry.searchText && <p className="text-xs leading-6 text-muted">العنوان الأصلي: {entry.searchText}</p>}
        </div>
      </Modal>
    </>
  );
}

/** «صنّف» لتسجيل مستني: نفس الحقول، والفاضي بيتقري من العنوان الأصلي */
export function ClassifyButton({ id, title }: { id: string; title?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<FormValues>(() => ({ ...emptyValues(), title: title ?? "" }));
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<ActionResult | null>(null);

  const save = async () => {
    if ((v.section === "rare" || v.section === "lectures:lesson") && !v.title.trim()) return setR({ ok: false, message: "اكتب العنوان" });
    setBusy(true);
    const res = await classifyWith(id, { ...toPatch(v, true), section: v.section }, title);
    setBusy(false);
    setR(res);
    if (res.ok) {
      setOpen(false);
      router.refresh();
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-h-9 whitespace-nowrap rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover">
        صنّف
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="تصنيف تسجيل"
        sub={title ? `العنوان الأصلي: ${title}` : id}
        width={720}
        footer={
          <>
            <Msg r={r} />
            <button type="button" onClick={() => setOpen(false)} className={btnSec}>
              إلغاء
            </button>
            <button type="button" onClick={save} disabled={busy} className={btnPri}>
              {busy ? "جارٍ الحفظ…" : "صنّف واحفظ"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="rounded-xl bg-gold/[.08] px-3 py-2.5 text-[13px] leading-6 text-gold-soft">
            اختار القسم بس، والتاريخ والصلاة ورقم الليلة بيتقروا من العنوان الأصلي. أي حقل تكتبه بيغلب على اللي اتقرا.
          </p>
          <RecordingFields values={v} onChange={setV} disabled={busy} />
        </div>
      </Modal>
    </>
  );
}

// ---------- الرفع ----------

/** مدة الملف من المتصفح نفسه (من غير ما نرفعه الأول) */
function readDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (d?: number) => {
      URL.revokeObjectURL(url);
      resolve(d && Number.isFinite(d) ? d : undefined);
    };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done();
    a.src = url;
  });
}

/** رفع ملف على رابط R2 المؤقت، مع نسبة التقدّم (fetch مبيدّيش تقدّم الرفع) */
function put(url: string, file: File, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    if (file.type) xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`R2 رفض الرفع (${xhr.status})`)));
    // غالبًا CORS مش متظبط على الـ bucket
    xhr.onerror = () => reject(new Error("الرفع اتقطع. اتأكد من النت ومن إعداد CORS على الـ bucket."));
    xhr.send(file);
  });
}

const isAudio = (f: File) => /^audio\//.test(f.type) || /\.(mp3|m4a)$/i.test(f.name);
const isImage = (f: File) => /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);
const sizeLabel = (b: number) => `${(b / 1024 / 1024).toFixed(1)} م.ب`;

/** زرار «+ رفع تسجيل» ونافذته: ملف صوت (وغلاف اختياري) وحقول القسم */
export function UploadButton({ autoOpen = false }: { autoOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(autoOpen);
  const [audio, setAudio] = useState<File>();
  const [image, setImage] = useState<File>();
  const [v, setV] = useState<FormValues>(emptyValues());
  const [drag, setDrag] = useState(false);
  const [notify, setNotify] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [r, setR] = useState<ActionResult | null>(null);
  const [done, setDone] = useState(false);
  const audioInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const busy = progress !== null && !done;

  // تحذير لو حد حاول يقفل الصفحة والرفع شغال
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const reset = () => {
    setAudio(undefined);
    setImage(undefined);
    setV(emptyValues(v.section));
    setProgress(null);
    setR(null);
    setDone(false);
  };
  const close = () => {
    if (busy) return;
    setOpen(false);
    if (done) {
      reset();
      router.refresh();
    }
  };
  const take = (files: FileList | File[]) => {
    const list = [...files];
    const a = list.find(isAudio);
    const i = list.find(isImage);
    if (a) {
      setAudio(a);
      // اسم الملف كعنوان مبدئي للأقسام اللي ليها عنوان
      setV((x) => (x.title ? x : { ...x, title: a.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() }));
    }
    if (i) setImage(i);
  };

  const upload = async () => {
    if (!audio) return setR({ ok: false, message: "اختار ملف الصوت" });
    const m = missing(v);
    if (m) return setR({ ok: false, message: m });
    setR(null);
    setProgress(0);
    try {
      const prep = await prepareUpload(audio.name, image?.name);
      if (!prep.ok) throw new Error(prep.message);
      const { slot } = prep;
      const duration = await readDuration(audio);
      const total = audio.size + (image?.size ?? 0);
      await put(slot.audioUrl, audio, (p) => setProgress((p * audio.size) / total));
      if (image && slot.imageUrl) await put(slot.imageUrl, image, (p) => setProgress((audio.size + p * image.size) / total));
      setProgress(1);
      const title = previewTitle(v) || v.title.trim() || audio.name;
      const reg = await registerUpload({ slot: { id: slot.id, audioKey: slot.audioKey, imageKey: slot.imageKey }, title, duration });
      if (!reg.ok) throw new Error(reg.message);
      const res = await classifyWith(slot.id, { ...toPatch(v), section: v.section }, title);
      if (!res.ok) throw new Error(`اترفع، بس الحفظ فشل: ${res.message}. هتلاقيه في «مستنية تصنيف».`);
      let message = res.message;
      if (notify && !v.hidden) message += ` · ${(await notifyNewUploads([slot.id])).message}`;
      setR({ ok: true, message });
      setDone(true);
    } catch (err) {
      setProgress(null);
      setR({ ok: false, message: err instanceof Error ? err.message : "تعذّر الرفع" });
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnPri}>
        + رفع تسجيل
      </button>
      <Modal
        open={open}
        onClose={close}
        title="رفع تسجيل"
        sub="ملف صوت mp3 أو m4a، وغلاف لو حابب. الملف بيترفع على R2 مباشرة، فمفيش حد للحجم."
        width={760}
        footer={
          done ? (
            <>
              <Msg r={r} />
              <button type="button" onClick={reset} className={btnSec}>
                ارفع تسجيل تاني
              </button>
              <button type="button" onClick={close} className={btnPri}>
                تمام
              </button>
            </>
          ) : (
            <>
              <label className="me-auto flex min-h-11 items-center gap-2 text-[13px] text-[#C9D2CD]">
                <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} disabled={busy} className="h-5 w-5 accent-[#CDAA62]" />
                ابعت إشعار للمشتركين بعد الرفع
              </label>
              <Msg r={r} />
              <button type="button" onClick={close} disabled={busy} className={btnSec}>
                إلغاء
              </button>
              <button type="button" onClick={upload} disabled={busy} className={btnPri}>
                {busy ? `جارٍ الرفع ${Math.round((progress ?? 0) * 100)}٪` : "ارفع واحفظ"}
              </button>
            </>
          )
        }
      >
        <div className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
            <button
              type="button"
              disabled={busy || done}
              onClick={() => audioInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                take(e.dataTransfer.files);
              }}
              className={`flex min-h-32 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-4 text-center transition-colors ${
                drag ? "border-gold bg-gold/10" : audio ? "border-gold/50 bg-gold/[.05]" : "border-line-strong hover:border-gold/60"
              }`}
            >
              {audio ? (
                <>
                  <b className="max-w-full truncate text-sm" dir="auto">
                    {audio.name}
                  </b>
                  <span className="text-xs text-muted">{sizeLabel(audio.size)} · دوس عشان تغيّره</span>
                </>
              ) : (
                <>
                  <b className="text-[15px]">اسحب ملف الصوت هنا، أو دوس للاختيار</b>
                  <span className="text-xs text-muted">لو سحبت صورة معاه هتبقى الغلاف</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={busy || done}
              onClick={() => imageInput.current?.click()}
              className="flex min-h-32 flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border border-dashed border-line-strong p-2 text-center text-xs text-muted hover:border-gold/60"
            >
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element -- معاينة محلية للملف
                <img src={URL.createObjectURL(image)} alt="" className="h-24 w-24 rounded-xl object-cover" />
              ) : (
                <>
                  <b className="text-[13px] text-text">الغلاف</b>
                  اختياري · jpg أو png
                </>
              )}
            </button>
          </div>
          <input
            ref={audioInput}
            type="file"
            accept="audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) take(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={imageInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setImage(f);
              e.target.value = "";
            }}
          />
          {progress !== null && (
            <div className="h-1.5 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          )}
          <RecordingFields values={v} onChange={setV} disabled={busy || done} />
        </div>
      </Modal>
    </>
  );
}
