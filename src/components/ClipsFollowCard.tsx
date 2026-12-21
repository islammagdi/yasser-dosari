"use client";

import { useL } from "@/lib/i18n/client";
import { useEffect, useRef, useState } from "react";
import { enablePush, pushState, type PushState } from "@/lib/push/client";
import { INSTAGRAM, WHATSAPP_CHANNEL } from "@/lib/site";
import { track } from "@/lib/stats/track";

const DISMISS_KEY = "yd-follow-card";
/** لو قفله أو تابع، منعرضوش تاني قبل أسبوعين */
const DISMISS_DAYS = 14;
/** بعد كام مقطع يظهر */
const AFTER = 4;

/**
 * الكارت بيظهر مرة واحدة بعد ما الزائر يقلّب في ٤ مقاطع مختلفة:
 * اللي وصل لكده عاجبه المحتوى، فده أنسب وقت نطلب منه يتابع.
 */
export function useFollowCard(active: number) {
  const seen = useRef(new Set<number>());
  const shown = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (shown.current) return;
    seen.current.add(active);
    if (seen.current.size < AFTER) return;
    shown.current = true;
    try {
      const at = Number(localStorage.getItem(DISMISS_KEY));
      if (at && Date.now() - at < DISMISS_DAYS * 86_400_000) return;
    } catch {
      /* تجاهل */
    }
    setOpen(true);
  }, [active]);

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* تجاهل */
    }
  };
  return { open, close };
}

export function FollowCard({ onClose }: { onClose: () => void }) {
  const { t } = useL();
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  /** الزرار بيظهر بس للي إشعاراته مقفولة، وبعد ما يفعّلها بيفضل ظاهر بعلامة ✓ */
  const [turnedOn, setTurnedOn] = useState(false);

  useEffect(() => {
    pushState().then(setPush).catch(() => setPush("unsupported"));
  }, []);

  const turnOn = async () => {
    setBusy(true);
    try {
      const s = await enablePush();
      setPush(s);
      if (s === "on") setTurnedOn(true);
    } catch {
      /* تجاهل: الزرار بيفضل زي ما هو */
    } finally {
      setBusy(false);
    }
  };

  const btn = "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-[15px] font-semibold transition-transform active:scale-[.97]";

  return (
    <div
      role="dialog"
      aria-label={t("تابعنا")}
      className="absolute inset-x-0 bottom-[calc(var(--tabbar)+0.75rem)] z-30 mx-auto w-full max-w-md px-3 xl:bottom-6"
    >
      <div className="clip-glass relative flex flex-col gap-3 rounded-3xl p-4 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("إغلاق")}
          className="absolute end-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-[#F6F1E6]/70 hover:text-[#F6F1E6]"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        <div className="flex flex-col gap-1 pe-10">
          <p className="text-[17px] font-bold leading-6">{t("عاجباك المقاطع؟ 🤍")}</p>
          <p className="text-sm leading-6 text-[#F6F1E6]/75">{t("تابعنا علشان يوصلك كل مقطع جديد للشيخ أول ما ينزل.")}</p>
        </div>
        <div className="flex gap-2">
          <a
            href={INSTAGRAM.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track({ type: "follow_ig" });
              onClose();
            }}
            className={`${btn} bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white`}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
            {t("إنستجرام")}
          </a>
          <a
            href={WHATSAPP_CHANNEL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track({ type: "follow_wa" });
              onClose();
            }}
            className={`${btn} bg-[#25D366] text-[#0B2A17]`}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z" />
            </svg>
            {t("قناة واتساب")}
          </a>
        </div>
        {(push === "off" || turnedOn) && (
          <button
            type="button"
            disabled={busy || push === "on"}
            onClick={turnOn}
            className={`${btn} border border-[#E7CD94]/40 text-[#E7CD94] disabled:opacity-80`}
          >
            {push === "on" ? t("✓ الإشعارات شغّالة") : busy ? t("لحظة…") : t("🔔 فعّل الإشعارات")}
          </button>
        )}
      </div>
    </div>
  );
}
