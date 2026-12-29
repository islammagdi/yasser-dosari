"use client";

import { useL } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import { enablePush, pushState, type PushState } from "@/lib/push/client";
import { PushPopupHint } from "./PushPopupHint";

/**
 * كارت «نبّهني أول ما الصلاة تبدأ» في صفحة الجدول.
 * زائر الجدول جاي عشان يعرف الشيخ هيصلي إمتى، فالإشعار مع رابط البث هو أنسب حاجة نعرضها عليه.
 * التفعيل بضغطة واحدة (من غير قايمة)، وبعدها الكارت بيقول إنه مفعّل.
 * away: الشيخ مش في الجدول دلوقتي، فالتنبيه بيتقال إنه «أول ما يرجع».
 */
export function ImamateAlerts({ away = false }: { away?: boolean }) {
  const { t } = useL();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    pushState().then(setState).catch(() => setState("unsupported"));
  }, []);

  // المتصفح مش بيدعم الإشعارات: التقويم تحت كفاية
  if (state === null || state === "unsupported") return null;

  const enable = async () => {
    setBusy(true);
    setError("");
    try {
      setState(await enablePush());
    } catch {
      setError(t("تعذّر تغيير الإعداد الآن. حاول مرة أخرى."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="alerts-title" className="glass-card flex flex-col gap-4 rounded-3xl border border-gold/30 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-start gap-4">
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gold/15 text-gold">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill={state === "on" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
        </span>
        <div className="flex flex-col gap-1">
          <h2 id="alerts-title" className="font-display text-2xl font-bold text-gold-soft">
            {state === "on"
              ? away
                ? t("هيوصلك تنبيه أول ما الشيخ يرجع للإمامة")
                : t("هيوصلك تنبيه أول ما الصلاة تبدأ")
              : away
                ? t("نبّهني أول ما الشيخ يرجع للإمامة")
                : t("نبّهني أول ما الصلاة تبدأ")}
          </h2>
          <p className="max-w-xl leading-7 text-muted">
            {state === "needs-install"
              ? t("على الآيفون، تعمل الإشعارات بعد تثبيت الموقع: اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية»، وافتح الموقع من الأيقونة الجديدة.")
              : state === "denied"
                ? t("الإشعارات محظورة لهذا الموقع من إعدادات المتصفح. فعّلها من الإعدادات ثم عُد إلى هنا.")
                : away
                  ? t("إشعار على جوالك أول ما الشيخ يؤم في الحرم من جديد، فيه رابط البث المباشر. ومعاه كل تلاوة جديدة تنزل على الموقع.")
                  : t("إشعار على جوالك أول ما الشيخ يبدأ الصلاة في الحرم، فيه رابط البث المباشر. ومعاه كل تلاوة جديدة تنزل على الموقع.")}
          </p>
          {state === "on" && <PushPopupHint />}
          {error && <p className="text-sm text-[#E5636B]">{error}</p>}
        </div>
      </div>
      {state === "off" && (
        <button
          type="button"
          disabled={busy}
          onClick={enable}
          className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-accent px-6 text-[15px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? t("جارٍ التفعيل…") : t("فعّل التنبيه")}
        </button>
      )}
    </section>
  );
}
