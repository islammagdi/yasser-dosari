"use client";

import { useEffect, useRef, useState } from "react";
import Link, { usePathname, useRouter } from "@/lib/i18n/nav";
import { useL } from "@/lib/i18n/client";
import { Icon } from "./EmptyState";
import { usePlayer } from "./PlayerProvider";

/**
 * شريط صغير تحت الشاشة (فوق المشغّل علطول) لما النت يقطع: بيقول إن المحفوظ على الجهاز شغّال ويوديك له.
 * ولما النت يرجع بيقول «رجع النت» ثانيتين ويختفي. على الموبايل والكمبيوتر.
 */
export function OfflineBar() {
  const { t } = useL();
  const [state, setState] = useState<"on" | "off" | "back">("on");
  const timer = useRef<number | undefined>(undefined);
  const path = usePathname();
  const router = useRouter();
  const hasPlayer = !!usePlayer().current;

  // فتح التطبيق على الرئيسية من غير نت: على المحفوظات علطول (مرة واحدة أول الفتح)
  useEffect(() => {
    if (!navigator.onLine && path === "/" && !sessionStorage.getItem("yd-offline-home")) {
      sessionStorage.setItem("yd-offline-home", "1");
      // push مش replace: الرئيسية تفضل تحتها، فالرجوع ميخرجش من التطبيق
      router.push("/saved");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const off = () => {
      window.clearTimeout(timer.current);
      setState("off");
    };
    const on = () => {
      setState((s) => (s === "off" ? "back" : "on"));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setState("on"), 2500);
    };
    if (!navigator.onLine) off();
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
      window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-0 z-[45] flex justify-center px-3 ${hasPlayer ? "bottom-[calc(var(--tabbar)+var(--fab-lift)+4.5rem)] md:bottom-[5.5rem]" : "bottom-[calc(var(--tabbar)+var(--fab-lift)+0.75rem)] md:bottom-4"}`}>
      {state === "off" && (
        <div className={`pointer-events-auto flex items-center gap-2 rounded-full border border-line-strong bg-raised/95 py-1.5 ps-3.5 ${path === "/saved" ? "pe-3.5" : "pe-1.5"} text-[13px] shadow-float backdrop-blur-xl`}>
          <Icon name="offline" className="h-4 w-4 flex-none text-gold-soft" />
          <span>{t("مفيش إنترنت · المحفوظ على جهازك شغّال")}</span>
          {path !== "/saved" && (
            <Link href="/saved" className="rounded-full bg-gold/15 px-3 py-1 font-semibold text-gold-soft">
              {t("المحفوظ")}
            </Link>
          )}
        </div>
      )}
      {state === "back" && (
        <div className="flex items-center gap-2 rounded-full border border-line-strong bg-raised/95 px-4 py-1.5 text-[13px] font-semibold text-gold-soft shadow-float backdrop-blur-xl">
          {t("رجع النت ✓")}
        </div>
      )}
    </div>
  );
}
