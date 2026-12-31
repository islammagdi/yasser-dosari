"use client";

import { useEffect } from "react";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const CHECK_EVERY = 60_000;
const AWAY_RELOAD = 5 * 60_000;

/**
 * لما تحديث جديد ينزل والتطبيق مفتوح، الملفات القديمة بتتشال من السيرفر، فالتنقل بيبقى تقيل
 * وبيعمل إعادة تحميل في نص الطريق. هنا بنعرف إن فيه تحديث، ونعمل إعادة تحميل واحدة نضيفة في وقت مناسب:
 * - رجعت للتطبيق بعد ٥ دقايق أو أكتر: بيتحدّث علطول (زي ما يكون فتحته من جديد).
 * - غير كده: أول دوسة على لينك جوه الموقع بتفتح الصفحة الجديدة بالنسخة الجديدة مرة واحدة.
 * والصوت لو شغّال بيكمّل من نفس الثانية بعد التحميل (المشغّل بيعمل كده لوحده).
 */
export function VersionWatch() {
  useEffect(() => {
    if (!BUILD || process.env.NODE_ENV !== "production") return;
    let stale = false;
    let last = 0;
    let hiddenAt = 0;

    const check = async () => {
      if (stale || Date.now() - last < CHECK_EVERY) return stale;
      last = Date.now();
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        const { build } = (await res.json()) as { build?: string };
        if (build && build !== BUILD) stale = true;
      } catch {
        /* مفيش نت: نشوف المرة الجاية */
      }
      return stale;
    };

    const onVis = async () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const away = hiddenAt && Date.now() - hiddenAt > AWAY_RELOAD;
      if ((await check()) && away) window.location.reload();
    };

    const onClick = (e: MouseEvent) => {
      if (!stale || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith("/admin")) return;
      if (url.pathname === window.location.pathname && url.hash) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.assign(url.href);
    };

    const timer = window.setInterval(() => void check(), 10 * CHECK_EVERY);
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("click", onClick, true);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  return null;
}
