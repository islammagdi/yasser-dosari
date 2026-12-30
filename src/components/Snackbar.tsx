"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { ToastAction } from "@/lib/toast";
import { usePlayer } from "./PlayerProvider";

/**
 * رسالة عايمة تحت (snackbar): مبتزقش الصفحة، بتقعد فوق المشغّل الصغير والتابات،
 * وبتختفي لوحدها بعد ٦ ثواني أو بزرار القفل.
 */
export function Snackbar({
  message,
  tone = "error",
  action,
  onClose,
}: {
  message: string | null;
  tone?: "error" | "info";
  /** زرار صغير للخطوة اللي بعدها (افتح المحفوظات، افتح القايمة…) */
  action?: ToastAction;
  onClose: () => void;
}) {
  const { t } = useL();
  const p = usePlayer();
  const [shown, setShown] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  // نافذة مفتوحة من تحت (قايمة الخيارات مثلًا): الرسالة تطلع فوق عشان متغطيش اللي جواها
  const [top, setTop] = useState(false);

  useEffect(() => {
    if (message) {
      setTop(!!document.querySelector('[aria-modal="true"]'));
      setShown(message);
      setLeaving(false);
      // اللي فيها زرار بتقعد أطول شوية عشان يلحق يدوس
      const id = setTimeout(() => setLeaving(true), action ? 6000 : 3500);
      return () => clearTimeout(id);
    }
    if (shown) setLeaving(true);
  }, [message]); // eslint-disable-line react-hooks/exhaustive-deps

  // بعد حركة الخروج: نشيلها ونبلّغ الصفحة
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => {
      setShown(null);
      setLeaving(false);
      onClose();
    }, 220);
    return () => clearTimeout(id);
  }, [leaving, onClose]);

  if (!shown || typeof document === "undefined") return null;
  const error = tone === "error";
  return createPortal(
    <div
      role={error ? "alert" : "status"}
      style={top ? { top: "calc(env(safe-area-inset-top) + 0.75rem)" } : { bottom: `calc(var(--tabbar) + ${p.current ? "5.75rem" : "0.75rem"})` }}
      className={`${leaving ? "snack-out" : "snack-in"} fixed inset-x-3 z-[80] mx-auto flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold leading-6 shadow-float ${top ? "" : "md:bottom-6"} ${
        error ? "border-[#E5636B]/40 bg-[#3A1418] text-[#FFD9DC]" : "border-gold/30 bg-[#1C2A24] text-[#F4EEE1]"
      }`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className={`h-5 w-5 flex-none ${error ? "text-[#E5636B]" : "text-gold"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" />
        {error ? <path d="M12 7.5v5.5M12 16.5v.01" /> : <path d="m8 12.5 3 3 5-6" />}
      </svg>
      <span className="flex-1">{shown}</span>
      {action &&
        (action.href ? (
          <Link
            href={action.href}
            onClick={() => {
              action.onClick?.();
              setLeaving(true);
            }}
            className={`flex-none rounded-full px-2.5 py-1.5 text-[13px] font-bold ${error ? "text-[#FFD9DC]" : "text-gold"}`}
          >
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              action.onClick?.();
              setLeaving(true);
            }}
            className={`flex-none rounded-full px-2.5 py-1.5 text-[13px] font-bold ${error ? "text-[#FFD9DC]" : "text-gold"}`}
          >
            {action.label}
          </button>
        ))}
      <button type="button" onClick={() => setLeaving(true)} aria-label={t("إغلاق")} className="-me-2.5 grid h-11 w-11 flex-none place-items-center rounded-full opacity-80">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>,
    document.body,
  );
}
