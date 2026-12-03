"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { ActionResult } from "../../actions";
import { Modal } from "../../Modal";
import { btnPri, btnSec, field, input } from "../../ui";
import { addLinkAction, removeLinkAction } from "./actions";

const sourceOf = (t: string) => (/facebook\.com|fb\.watch/i.test(t) ? "رابط فيسبوك" : /youtube\.com|youtu\.be/i.test(t) ? "رابط يوتيوب" : /https?:\/\//i.test(t) ? "رابط" : "");

/** زرار «+ إضافة رابط» ونافذته. initial: لو الصفحة اتفتحت برابط جاهز، النافذة بتفتح على طول */
export function AddLinkButton({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(!!initial);
  const [text, setText] = useState(initial);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const kind = sourceOf(text);

  const save = () =>
    start(async () => {
      const r = await addLinkAction(text, note);
      setResult(r);
      if (r.ok) {
        setText("");
        setNote("");
        setOpen(false);
        router.refresh();
      }
    });

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setText(t);
    } catch {
      // المتصفح رفض القراية من الحافظة: نسيبه يلزق بإيده
      ref.current?.focus();
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnPri}>
        + إضافة رابط
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="إضافة رابط للتحميل"
        sub="هيتحفظ هنا لحد ما تحمّله"
        width={560}
        footer={
          <>
            {result && !result.ok && <span className="text-sm text-[#F0A49E]">{result.message}</span>}
            <button type="button" onClick={() => setOpen(false)} className={btnSec}>
              إلغاء
            </button>
            <button type="button" onClick={save} disabled={pending || !text.trim()} className={btnPri}>
              {pending ? "بيتحفظ…" : "ضيف"}
            </button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="flex flex-col gap-4"
        >
          <label className={field}>
            الرابط *
            <span className="flex gap-2">
              <textarea
                ref={ref}
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
                dir="ltr"
                placeholder="https://www.facebook.com/… أو https://youtu.be/…"
                className={`${input} flex-1 resize-none py-3`}
              />
              <button type="button" onClick={paste} className="min-h-11 shrink-0 rounded-xl border border-line-strong px-4 text-sm font-semibold text-gold-soft hover:border-gold/50">
                لزق
              </button>
            </span>
            {kind && <span className="text-xs font-normal text-[#8FD9B0]">✓ {kind}</span>}
          </label>
          <label className={field}>
            <span>
              ملاحظة <span className="font-normal text-muted">(اختياري)</span>
            </span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلًا: ليلة ١٢ رمضان ١٤٤٢، جودة أعلى" className={input} />
          </label>
          <p className="text-xs text-muted">من الموبايل: شارك الرابط من فيسبوك أو يوتيوب للموقع، والخانة هتتملي لوحدها.</p>
        </form>
      </Modal>
    </>
  );
}

export function CopyButton({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {}
      }}
      className="inline-flex min-h-9 items-center rounded-full border border-line-strong px-3 text-[13px] font-semibold hover:border-gold/60"
    >
      {done ? "اتنسخ ✓" : "انسخ"}
    </button>
  );
}

export function RemoveButton({ itemKey, label, primary }: { itemKey: string; label: string; primary?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <button
      type="button"
      disabled={pending}
      title={error || undefined}
      onClick={() =>
        start(async () => {
          const r = await removeLinkAction(itemKey);
          setError(r.ok ? "" : r.message);
          if (r.ok) router.refresh();
        })
      }
      className={
        primary
          ? "min-h-9 whitespace-nowrap rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
          : "min-h-9 px-2 text-[13px] text-muted hover:text-[#F0A49E] disabled:opacity-40"
      }
    >
      {pending ? "…" : error ? "فشل، جرّب تاني" : label}
    </button>
  );
}
