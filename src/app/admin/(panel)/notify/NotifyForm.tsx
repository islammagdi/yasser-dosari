"use client";

import { useMemo, useState, useTransition } from "react";
import { sendPush, type ActionResult } from "../../actions";
import { ask } from "@/lib/confirm";
import { btnPri, btnSec, card, field, input } from "../../ui";

export interface RecOption {
  id: string;
  title: string;
  titleEn?: string;
  url: string;
}

type Kind = "rec" | "imamate" | "free";

const ar = (n: number) => n.toLocaleString("ar-EG");

/** معاينة شكل الإشعار على الموبايل */
function Preview({ title, body, en }: { title: string; body: string; en?: boolean }) {
  return (
    <div dir={en ? "ltr" : "rtl"} className="flex gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" className="h-9 w-9 shrink-0 rounded-[10px]" />
      <div className="flex min-w-0 flex-col gap-0.5 text-[13px]">
        <span className="text-[11px] text-muted">{en ? "Yasser Al-Dosari · now" : "تلاوات الشيخ ياسر الدوسري · دلوقتي"}</span>
        <b className="truncate">{title || (en ? "Title" : "العنوان")}</b>
        <span className="line-clamp-2 text-[#C9D2CD]">{body || (en ? "Body" : "النص")}</span>
      </div>
    </div>
  );
}

export function NotifyForm({
  recs,
  total,
  preset,
}: {
  recs: RecOption[];
  total: number;
  preset: { id?: string; title?: string; body?: string; url?: string };
}) {
  const byId = useMemo(() => new Map(recs.map((r) => [r.id, r])), [recs]);
  const pre = preset.id ? byId.get(preset.id) ?? byId.get(`yt-${preset.id}`) : undefined;
  const [kind, setKind] = useState<Kind>(pre ? "rec" : preset.url === "/imamate" ? "imamate" : preset.title ? "free" : "rec");
  const [recQuery, setRecQuery] = useState(pre?.title ?? "");
  const [title, setTitle] = useState(pre ? "تلاوة جديدة للشيخ ياسر الدوسري" : preset.title ?? "");
  const [body, setBody] = useState(pre ? pre.title : preset.body ?? "");
  const [url, setUrl] = useState(pre ? pre.url : preset.url ?? "/");
  const [titleEn, setTitleEn] = useState(pre ? "New recitation by Sheikh Yasser Al-Dosari" : "");
  const [bodyEn, setBodyEn] = useState(pre?.titleEn ?? "");
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);

  const pickRec = (text: string) => {
    setRecQuery(text);
    const hit = recs.find((x) => x.title === text);
    if (!hit) return;
    setTitle("تلاوة جديدة للشيخ ياسر الدوسري");
    setBody(hit.title);
    setUrl(hit.url);
    setTitleEn("New recitation by Sheikh Yasser Al-Dosari");
    setBodyEn(hit.titleEn ?? "");
  };
  const pickKind = (k: Kind) => {
    setKind(k);
    setR(null);
    if (k === "imamate") {
      setTitle("جدول إمامة الشيخ ياسر الدوسري");
      setBody("");
      setUrl("/imamate");
      setTitleEn("Sheikh Yasser Al-Dosari's imamate schedule");
      setBodyEn("");
    } else if (k === "free") {
      setTitle("");
      setBody("");
      setUrl("/");
      setTitleEn("");
      setBodyEn("");
    }
  };

  const send = async () => {
    if (!(await ask(`إرسال الإشعار لـ ${ar(total)} مشترك؟`, { confirm: "إرسال" }))) return;
    start(async () => setR(await sendPush(title, body, url, { title: titleEn, body: bodyEn })));
  };

  /** إشعار تجربة على الجهاز ده بس (من غير سيرفر): لازم الإشعارات تكون متفعّلة على الموقع من الجهاز ده */
  const test = async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration("/");
      if (!reg || Notification.permission !== "granted") {
        return setR({ ok: false, message: "فعّل الإشعارات على الموقع من الجهاز ده الأول، وبعدين جرّب." });
      }
      await reg.showNotification(title || "تجربة", { body, icon: "/icons/icon-192.png", dir: "rtl", lang: "ar", tag: "yd-admin-test", data: { url } } as NotificationOptions);
      setR({ ok: true, message: "اتبعت لجهازك بس ✓" });
    } catch {
      setR({ ok: false, message: "المتصفح ده مش بيدعم الإشعارات." });
    }
  };

  const seg = (k: Kind, label: string) => (
    <button
      key={k}
      type="button"
      role="radio"
      aria-checked={kind === k}
      onClick={() => pickKind(k)}
      className={`min-h-9 rounded-[9px] px-4 text-[13px] font-semibold ${kind === k ? "bg-accent text-accent-ink" : "text-muted hover:text-text"}`}
    >
      {label}
    </button>
  );

  return (
    <section className={`${card} flex flex-col gap-5 p-5 sm:p-6`}>
      <h2 className="text-lg font-bold">إشعار جديد</h2>
      <div className={field}>
        عن إيه؟
        <div className="flex w-fit rounded-xl border border-line-strong bg-ink p-[3px]" role="radiogroup">
          {seg("rec", "تلاوة")}
          {seg("imamate", "جدول الإمامة")}
          {seg("free", "رسالة حرة")}
        </div>
      </div>

      {kind === "rec" && (
        <label className={field}>
          التلاوة
          <input list="notify-recs" value={recQuery} onChange={(e) => pickRec(e.target.value)} placeholder="اكتب جزء من اسم التلاوة واختار" className={input} />
          <datalist id="notify-recs">
            {recs.map((x) => (
              <option key={x.id} value={x.title} />
            ))}
          </datalist>
          <span className="text-xs font-normal text-muted">العنوان والنص والرابط بيتملوا لوحدهم بالعربي والإنجليزي، وتقدر تعدّلهم.</span>
        </label>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <label className={field}>
            العنوان
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} className={input} />
          </label>
          <label className={field}>
            النص
            <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={160} rows={2} className={`${input} py-2.5`} />
          </label>
        </div>
        <div dir="ltr" className="flex flex-col gap-4 text-left">
          <label className={field}>
            <span>
              Title (English) <span className="font-normal text-muted">optional</span>
            </span>
            <input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} maxLength={60} className={input} />
          </label>
          <label className={field}>
            Body (English)
            <textarea value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} maxLength={160} rows={2} className={`${input} py-2.5`} />
          </label>
        </div>
      </div>
      <p className="-mt-2 text-xs text-muted">لو الإنجليزي فاضي، المشتركين من الموقع الإنجليزي بيوصلهم الإشعار بالعربي.</p>

      <label className={field}>
        يفتح على
        <input value={url} onChange={(e) => setUrl(e.target.value)} dir="ltr" className={`${input} text-left`} />
      </label>

      <div className="grid gap-3 md:grid-cols-2">
        <Preview title={title} body={body} />
        <Preview title={titleEn || title} body={titleEn && bodyEn ? bodyEn : body} en={!!(titleEn && bodyEn)} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <button type="button" onClick={test} className={btnSec}>
          ابعت تجربة لجهازي بس
        </button>
        <div className="flex flex-wrap items-center gap-3">
          {r && <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{r.message}</span>}
          <button type="button" disabled={pending || !title.trim() || !body.trim()} onClick={send} className={btnPri}>
            {pending ? "جارٍ الإرسال…" : `ابعت لـ ${ar(total)} مشترك`}
          </button>
        </div>
      </div>
    </section>
  );
}
