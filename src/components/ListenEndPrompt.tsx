"use client";

import { useL } from "@/lib/i18n/client";
import { usePathname } from "@/lib/i18n/nav";
import { useEffect, useState } from "react";
import { enablePush, pushState, type PushState } from "@/lib/push/client";
import { PushPopupHint } from "./PushPopupHint";

const DISMISS_KEY = "yd-end-prompt-dismissed";
/** لو قال «مش دلوقتي»، منسألوش تاني قبل أسبوعين */
const DISMISS_DAYS = 14;

/**
 * بعد ما تلاوة تخلص لآخرها: «عايز يوصلك إشعار بكل تلاوة جديدة؟» بزرار واحد.
 * اللي سمع تلاوة كاملة هو أكتر حد ممكن يرجع، فده أنسب وقت نسأله.
 * مبيظهرش لو الإشعارات شغالة أو مقفولة من المتصفح أو مش مدعومة، ولا في لوحة التحكم.
 */
export function ListenEndPrompt() {
  const { t } = useL();
  const pathname = usePathname();
  const [state, setState] = useState<PushState | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const onEnd = async () => {
      try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        if (at && Date.now() - at < DISMISS_DAYS * 86_400_000) return;
      } catch {
        /* تجاهل */
      }
      const s = await pushState().catch(() => "unsupported" as PushState);
      setState(s);
      if (s === "off" || s === "needs-install") setOpen(true);
    };
    window.addEventListener("yd-rec-ended", onEnd);
    return () => window.removeEventListener("yd-rec-ended", onEnd);
  }, []);

  if (!open || pathname.startsWith("/admin")) return null;

  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* تجاهل */
    }
  };

  const enable = async () => {
    setBusy(true);
    setMsg("");
    try {
      const s = await enablePush();
      setState(s);
      if (s === "on") setMsg("done");
      else if (s === "denied") setMsg(t("الإشعارات مقفولة من إعدادات المتصفح. فعّلها من الإعدادات وارجع هنا."));
    } catch {
      setMsg(t("تعذّر التفعيل دلوقتي. حاول تاني."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      role="dialog"
      aria-labelledby="end-prompt-title"
      className="glass fixed inset-x-3 z-50 mx-auto flex max-w-md flex-col gap-3 rounded-3xl border border-gold/30 p-4 shadow-float"
      style={{ bottom: "calc(var(--tabbar) + 5.5rem)" }}
    >
      <div className="flex items-start gap-3 pe-8">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold/15 text-gold">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
        </span>
        <div className="flex flex-col gap-1">
          <p id="end-prompt-title" className="font-semibold">
            {msg === "done" ? t("✓ الإشعارات اتفعّلت.") : t("عايز يوصلك إشعار بكل تلاوة جديدة من الحرم؟")}
          </p>
          <p className="text-sm leading-6 text-muted">
            {state === "needs-install"
              ? t("على الآيفون: ثبّت الموقع على الشاشة الرئيسية الأول (زرار المشاركة ثم «إضافة إلى الشاشة الرئيسية»)، عشان يوصلك كل جديد بإشعار.")
              : msg && msg !== "done"
                ? msg
                : msg === "done"
                  ? t("هيوصلك إشعار بكل تلاوة جديدة، وأول ما الشيخ يبدأ الصلاة في الحرم.")
                  : t("إشعار واحد أول ما الشيخ يبدأ الصلاة في الحرم، ومع كل تلاوة جديدة تنزل على الموقع.")}
          </p>
        </div>
      </div>
      {msg === "done" && <PushPopupHint compact />}
      {state === "off" && msg !== "done" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={enable}
            disabled={busy}
            className="min-h-11 flex-1 rounded-full bg-accent px-5 font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {busy ? t("لحظة…") : t("فعّل الإشعارات")}
          </button>
          <button type="button" onClick={dismiss} className="min-h-11 rounded-full border border-line-strong px-5 text-sm font-semibold text-muted hover:text-text">
            {t("مش دلوقتي")}
          </button>
        </div>
      )}
      <button type="button" onClick={msg === "done" ? () => setOpen(false) : dismiss} aria-label={t("إخفاء")} className="absolute end-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-fg/5 hover:text-text">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </aside>
  );
}
