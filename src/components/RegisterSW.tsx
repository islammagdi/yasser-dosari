"use client";

import { useEffect } from "react";

export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          // تجهيز الوضع بدون إنترنت: مرة واحدة كل جلسة عشان يتحدّث مع أي تحديث للموقع
          try {
            if (sessionStorage.getItem("yd-sw-warm")) return;
            sessionStorage.setItem("yd-sw-warm", "1");
          } catch {
            /* تجاهل */
          }
          // بعد ما الصفحة تفتح وتهدى (مش وقت الفتح نفسه)، ولغة الزائر بس: عشان أول فتحة تبقى أسرع
          const en = window.location.pathname === "/en" || window.location.pathname.startsWith("/en/");
          const go = () => reg.active?.postMessage({ type: "warm-offline", paths: en ? ["/en", "/en/saved"] : ["/", "/saved"] });
          const later = () => window.setTimeout(go, 8000);
          if (document.readyState === "complete") later();
          else window.addEventListener("load", later, { once: true });
        })
        .catch(() => {});
    }
  }, []);
  return null;
}