"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { useL } from "@/lib/i18n/client";
import { adoptGroup, createPair, joinWithCode, leave, pairStatus } from "@/lib/sync/client";
import { summarize, type SyncData } from "@/lib/sync/data";
import { useSync } from "./SyncProvider";
import { DevicesIcon } from "./icons";

export type SyncMode = "share" | "enter" | "done" | "manage";

/**
 * نافذة «اربط أجهزتك»: على الموبايل بتطلع من تحت، وعلى الديسكتوب في نص الشاشة.
 * - share: QR وكود ٦ أرقام للجهاز التاني، وبتستنى لحد ما يدخل
 * - enter: «عندي كود» من جهاز تاني
 * - done: اتربطوا، واللي اتجمع
 * - manage: الأجهزة المربوطة وفك الربط
 */
export function SyncDialog({ mode, setMode, onClose }: { mode: SyncMode; setMode: (m: SyncMode) => void; onClose: () => void }) {
  const { t } = useL();
  const titleId = useId();
  const [merged, setMerged] = useState<SyncData | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);

  const done = useCallback(
    (d: SyncData | null) => {
      setMerged(d);
      setMode("done");
    },
    [setMode],
  );

  const wide = mode === "share";
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6">
      <div aria-hidden onClick={onClose} className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] bg-ink px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 text-text shadow-float outline-none sm:rounded-[32px] sm:px-10 sm:py-9 ${
          wide ? "sm:max-w-[820px]" : "sm:max-w-[460px]"
        }`}
      >
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-fg/15 sm:hidden" />
        <button
          type="button"
          onClick={onClose}
          aria-label={t("إغلاق")}
          className="absolute end-4 top-4 hidden h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-fg/5 hover:text-text sm:flex"
        >
          ✕
        </button>
        {mode === "share" && <Share titleId={titleId} onJoined={done} onEnter={() => setMode("enter")} />}
        {mode === "enter" && <Enter titleId={titleId} onJoined={done} onBack={() => setMode("share")} />}
        {mode === "done" && <Done titleId={titleId} data={merged} onClose={onClose} />}
        {mode === "manage" && <Manage titleId={titleId} onAdd={() => setMode("share")} onClose={onClose} />}
      </div>
    </div>
  );
}

const btn = "flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold transition-colors disabled:opacity-50";
const pri = `${btn} bg-accent text-accent-ink hover:bg-accent-hover`;
const sec = `${btn} border border-line-strong hover:bg-fg/5`;

function Head({ id, title, lead }: { id: string; title: string; lead: string }) {
  return (
    <div className="flex flex-col gap-1.5 text-center sm:text-start">
      <span aria-hidden className="mx-auto mb-1 hidden h-[52px] w-[52px] items-center justify-center rounded-2xl bg-accent/10 text-accent dark:text-gold sm:mx-0 sm:flex">
        <DevicesIcon className="h-6 w-6" />
      </span>
      <h2 id={id} className="font-display text-[22px] font-bold leading-8 sm:text-3xl sm:leading-10">
        {title}
      </h2>
      <p className="text-[15px] leading-relaxed text-muted sm:text-base">{lead}</p>
    </div>
  );
}

/** الكود كـ ٦ خانات، والمسافة في النص عشان يتقري بسهولة */
function CodeBoxes({ code, active = -1 }: { code: string; active?: number }) {
  return (
    <div dir="ltr" className="flex justify-center gap-1.5 sm:justify-start sm:gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          className={`grid h-[52px] w-11 place-items-center rounded-xl border bg-raised text-2xl font-bold tabular-nums sm:h-[60px] sm:w-12 sm:text-[28px] ${
            i === active ? "border-2 border-accent shadow-[0_0_0_4px_rgb(var(--c-accent)/0.12)]" : "border-line-strong"
          } ${i === 2 ? "me-2.5" : ""}`}
        >
          {code[i] ?? ""}
        </span>
      ))}
    </div>
  );
}

function Qr({ text }: { text: string }) {
  const path = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { d, n };
  }, [text]);
  return (
    <div className="mx-auto w-fit rounded-[20px] border border-line bg-white p-3.5 sm:mx-0">
      <svg viewBox={`0 0 ${path.n} ${path.n}`} className="block h-[190px] w-[190px] sm:h-[240px] sm:w-[240px]" shapeRendering="crispEdges" role="img" aria-label="QR">
        <path d={path.d} fill="#123227" />
      </svg>
    </div>
  );
}

function Share({ titleId, onJoined, onEnter }: { titleId: string; onJoined: (d: SyncData | null) => void; onEnter: () => void }) {
  const { t, toArabicDigits: ar, en } = useL();
  const { linked } = useSync();
  const [pair, setPair] = useState<{ g: string; code: string; expiresAt: number } | null>(null);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(Date.now());
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setPair(null);
    setErr("");
    createPair()
      .then((p) => alive && setPair(p))
      .catch((e) => alive && setErr(e instanceof Error ? e.message : t("تعذّر إنشاء الكود")));
    return () => {
      alive = false;
    };
  }, [nonce, t]);

  const expired = !!pair && now >= pair.expiresAt;
  useEffect(() => {
    if (!pair || expired) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    let busy = false;
    const poll = window.setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const s = await pairStatus(pair.code, pair.g);
        if (s.joined) {
          window.clearInterval(poll);
          onJoined(await adoptGroup(pair.g).catch(() => null));
        }
      } finally {
        busy = false;
      }
    }, 2500);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [pair, expired, onJoined]);

  const left = pair ? Math.max(0, Math.ceil((pair.expiresAt - now) / 1000)) : 0;
  const mmss = `${ar(Math.floor(left / 60))}:${ar(left % 60).padStart(2, ar(0))}`;
  const url = pair ? `${window.location.origin}${en ? "/en" : ""}/link?c=${pair.code}` : "";

  return (
    <div className="flex flex-col gap-5 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-10">
      <div className="flex flex-col gap-5">
        <Head
          id={titleId}
          title={linked ? t("اربط جهاز كمان") : t("اربط أجهزتك")}
          lead={t("مفضلتك وقوايمك وختمتك ومكان وقوفك في كل تلاوة، تبقى واحدة على كل أجهزتك. من غير حساب ولا باسوورد.")}
        />
        <ol className="hidden flex-col gap-2.5 text-[15px] sm:flex">
          <li className="flex gap-2.5">
            <b className="text-gold-soft">{ar(1)}</b>
            {t("افتح الموقع على جهازك التاني")}
          </li>
          <li className="flex gap-2.5">
            <b className="text-gold-soft">{ar(2)}</b>
            {t("صوّر الـ QR بالكاميرا، أو من «اربط أجهزتك ← عندي كود» اكتب الكود")}
          </li>
        </ol>
        <div className="order-last flex flex-col items-center gap-2 sm:order-none sm:items-start">
          <span className="text-[13px] text-muted">{t("أو اكتب الكود ده على الجهاز التاني")}</span>
          {err ? (
            <p className="text-sm text-[#C2554D]">{err}</p>
          ) : expired ? (
            <div className="flex flex-col items-center gap-2 sm:items-start">
              <p className="text-sm text-muted">{t("الكود خلصت مدته.")}</p>
              <button type="button" onClick={() => setNonce((n) => n + 1)} className={sec}>
                {t("كود جديد")}
              </button>
            </div>
          ) : (
            <>
              <CodeBoxes code={pair?.code ?? ""} />
              <span className="text-[13px] text-muted" aria-live="polite">
                {pair ? (
                  <>
                    {t("صالح لمدة")} <b className="tabular-nums text-gold-soft">{mmss}</b> · {t("مستنيين الجهاز التاني…")}
                  </>
                ) : (
                  t("بنجهّز الكود…")
                )}
              </span>
            </>
          )}
        </div>
        <button type="button" onClick={onEnter} className={`${sec} order-last w-full sm:order-none sm:w-fit sm:border-0 sm:px-0 sm:text-accent sm:hover:bg-transparent dark:sm:text-gold`}>
          {t("عندي كود من جهاز تاني")}
          <span aria-hidden className="hidden sm:inline">›</span>
        </button>
      </div>
      {pair && !expired && !err ? <Qr text={url} /> : <div className="mx-auto h-[218px] w-[218px] rounded-[20px] bg-fg/5 sm:h-[268px] sm:w-[268px]" />}
    </div>
  );
}

function Enter({ titleId, onJoined, onBack }: { titleId: string; onJoined: (d: SyncData | null) => void; onBack: () => void }) {
  const { t } = useL();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const submit = async (c = code) => {
    if (c.length !== 6 || busy) return;
    setBusy(true);
    setErr("");
    try {
      onJoined(await joinWithCode(c));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("تعذّر الربط"));
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <button type="button" onClick={onBack} className="w-fit text-sm text-muted hover:text-text">
        → {t("رجوع")}
      </button>
      <Head id={titleId} title={t("اكتب الكود اللي ظاهر على جهازك التاني")} lead={t("٦ أرقام، من «اربط أجهزتك» على الجهاز التاني.")} />
      {/* حقل واحد مخفي فوق الخانات: الكيبورد والنسخ واللصق وملء الكود التلقائي بيشتغلوا عادي */}
      <label className="relative block cursor-text">
        <span className="sr-only">{t("الكود")}</span>
        <input
          ref={input}
          value={code}
          onChange={(e) => {
            const c = e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 6);
            setCode(c);
            setErr("");
            if (c.length === 6) submit(c);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          dir="ltr"
          className="absolute inset-0 z-10 w-full opacity-0"
          aria-invalid={!!err}
        />
        <CodeBoxes code={code} active={busy ? -1 : Math.min(code.length, 5)} />
      </label>
      {err && (
        <p role="alert" className="text-center text-sm text-[#C2554D] sm:text-start">
          {err}
        </p>
      )}
      <button type="submit" disabled={code.length !== 6 || busy} className={`${pri} w-full`}>
        {busy ? t("بنربط…") : t("اربط")}
      </button>
      <p className="text-center text-[13px] text-muted sm:text-start">{t("أو صوّر الـ QR اللي على الجهاز التاني بكاميرا الموبايل.")}</p>
    </form>
  );
}

function Done({ titleId, data, onClose }: { titleId: string; data: SyncData | null; onClose: () => void }) {
  const { t, toArabicDigits: ar } = useL();
  const s = data ? summarize(data) : null;
  const rows = s
    ? [
        { t: t("المفضلة"), n: s.fav },
        { t: t("قوايم التشغيل"), n: s.lists },
        { t: t("أماكن الوقوف"), n: s.prog },
        { t: t("سور الختمة"), n: s.khatma },
      ].filter((r) => r.n > 0)
    : [];
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <span aria-hidden className="grid h-[72px] w-[72px] place-items-center rounded-full bg-accent text-[34px] text-accent-ink">
        ✓
      </span>
      <div className="flex flex-col gap-1.5">
        <h2 id={titleId} className="font-display text-2xl font-bold">
          {t("الجهازين اتربطوا")}
        </h2>
        <p className="text-[15px] leading-relaxed text-muted">{t("جمعنا اللي على الجهازين مع بعض، ومفيش حاجة ضاعت. أي تغيير بعد كده هيظهر على التاني لوحده.")}</p>
      </div>
      {rows.length > 0 && (
        <ul className="w-full rounded-2xl border border-line bg-raised px-4">
          {rows.map((r) => (
            <li key={r.t} className="flex items-center justify-between border-b border-line py-3 text-[15px] last:border-0">
              <span>{r.t}</span>
              <b className="text-accent dark:text-gold">{ar(r.n)}</b>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onClose} className={`${pri} w-full`}>
        {t("تمام")}
      </button>
    </div>
  );
}

function Manage({ titleId, onAdd, onClose }: { titleId: string; onAdd: () => void; onClose: () => void }) {
  const { t, toArabicDigits: ar } = useL();
  const { devices, me, lastSync, refresh } = useSync();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const ago = (ms: number) => {
    const m = Math.max(0, Math.round((Date.now() - ms) / 60_000));
    if (m < 1) return t("دلوقتي");
    if (m < 60) return t("من {n} دقيقة", { n: ar(m) });
    const h = Math.round(m / 60);
    if (h < 24) return t("من {n} ساعة", { n: ar(h) });
    return t("من {n} يوم", { n: ar(Math.round(h / 24)) });
  };
  const list = Object.entries(devices).sort(([a], [b]) => (a === me ? -1 : b === me ? 1 : 0));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h2 id={titleId} className="font-display text-2xl font-bold">
          {t("أجهزتك المربوطة")}
        </h2>
        <p className="flex items-center gap-2 text-sm text-[#2E7D5B] dark:text-[#6FCF97]">
          <span aria-hidden className="h-2 w-2 rounded-full bg-current" />
          {t("متزامن")} {lastSync ? `· ${t("آخر مزامنة")} ${ago(lastSync)}` : ""}
        </p>
      </div>
      <ul className="rounded-2xl border border-line bg-raised px-4">
        {list.length === 0 && <li className="py-3 text-sm text-muted">{t("بنجيب الأجهزة…")}</li>}
        {list.map(([id, d]) => (
          <li key={id} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
            <span aria-hidden className="text-xl">
              {/آيفون|أندرويد/.test(d.name) ? "📱" : "💻"}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-semibold">{id === me ? `${t("الجهاز ده")} · ${d.name}` : d.name}</span>
              <span className="text-xs text-muted">{id === me ? t("دلوقتي") : `${t("آخر ظهور")} ${ago(d.seen)}`}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button type="button" onClick={onAdd} className={`${sec} flex-1`}>
          {t("اربط جهاز كمان")}
        </button>
        {confirm ? (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await leave();
              onClose();
            }}
            className={`${btn} flex-1 bg-[#B3443C] text-white hover:bg-[#9C3A33]`}
          >
            {t("أيوه، فك الربط")}
          </button>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className={`${btn} flex-1 border border-[#E8C9C2] text-[#B3443C] hover:bg-[#B3443C]/5 dark:border-[#B3443C]/40 dark:text-[#E58A82]`}>
            {t("فك الربط")}
          </button>
        )}
      </div>
      {confirm && <p className="text-center text-[13px] text-muted">{t("الجهاز ده هيبطّل يتزامن، وكل حاجة عليه هتفضل زي ما هي.")}</p>}
    </div>
  );
}
