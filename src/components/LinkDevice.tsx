"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { joinWithCode } from "@/lib/sync/client";
import { summarize } from "@/lib/sync/data";
import { useSync } from "./SyncProvider";

/** صفحة الـ QR: بتربط الجهاز على طول بالكود اللي في الرابط */
export function LinkDevice() {
  const { t, toArabicDigits: ar } = useL();
  const code = useSearchParams().get("c") ?? "";
  const { open } = useSync();
  const [state, setState] = useState<{ kind: "busy" } | { kind: "ok"; rows: { t: string; n: number }[] } | { kind: "err"; msg: string }>({ kind: "busy" });
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    if (!/^\d{6}$/.test(code)) {
      setState({ kind: "err", msg: t("الرابط ده ناقص. اطلب كود جديد من الجهاز التاني.") });
      return;
    }
    joinWithCode(code)
      .then((d) => {
        const s = d ? summarize(d) : null;
        const rows = s
          ? [
              { t: t("المفضلة"), n: s.fav },
              { t: t("قوايم التشغيل"), n: s.lists },
              { t: t("أماكن الوقوف"), n: s.prog },
            ].filter((r) => r.n > 0)
          : [];
        setState({ kind: "ok", rows });
        // الكود اتستخدم: نشيله من شريط العنوان
        window.history.replaceState(null, "", window.location.pathname);
      })
      .catch((e) => setState({ kind: "err", msg: e instanceof Error ? e.message : t("تعذّر الربط") }));
  }, [code, t]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-5 py-10 text-center">
      {state.kind === "busy" && <p className="text-lg text-muted">{t("بنربط الجهاز ده…")}</p>}
      {state.kind === "ok" && (
        <>
          <span aria-hidden className="grid h-[72px] w-[72px] place-items-center rounded-full bg-accent text-[34px] text-accent-ink">
            ✓
          </span>
          <h1 className="font-display text-3xl font-bold">{t("الجهازين اتربطوا")}</h1>
          <p className="text-muted">{t("جمعنا اللي على الجهازين مع بعض، ومفيش حاجة ضاعت. أي تغيير بعد كده هيظهر على التاني لوحده.")}</p>
          {state.rows.length > 0 && (
            <ul className="w-full rounded-2xl border border-line bg-raised px-4">
              {state.rows.map((r) => (
                <li key={r.t} className="flex justify-between border-b border-line py-3 last:border-0">
                  <span>{r.t}</span>
                  <b className="text-accent dark:text-gold">{ar(r.n)}</b>
                </li>
              ))}
            </ul>
          )}
          <Link href="/playlists" className="flex min-h-12 w-full items-center justify-center rounded-full bg-accent font-semibold text-accent-ink">
            {t("افتح قوايمي")}
          </Link>
        </>
      )}
      {state.kind === "err" && (
        <>
          <h1 className="font-display text-2xl font-bold">{t("مقدرناش نربط الجهاز")}</h1>
          <p role="alert" className="text-muted">
            {state.msg}
          </p>
          <button type="button" onClick={() => open("enter")} className="flex min-h-12 w-full items-center justify-center rounded-full bg-accent font-semibold text-accent-ink">
            {t("اكتب الكود بإيدك")}
          </button>
        </>
      )}
    </div>
  );
}
