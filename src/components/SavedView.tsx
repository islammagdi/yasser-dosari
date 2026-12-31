"use client";

import { useEffect, useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import { formatSize, useOffline } from "@/lib/offline";
import { PlaylistDetail } from "./PlaylistDetail";

/**
 * المحفوظات: نفس شكل صفحة القايمة (الغلاف فوق، والتشغيل والعشوائي والفلاتر)،
 * والأحدث حفظًا فوق، وX في الصف بتشيل التلاوة من الجهاز.
 */
export function SavedView() {
  const { t, lang } = useL();
  const off = useOffline();
  const [ready, setReady] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone);
    setReady(true);
  }, []);

  const items = useMemo(() => [...off.items].sort((a, b) => b.savedAt.localeCompare(a.savedAt)).map((x) => x.rec), [off.items]);

  const top = ios && items.length > 0 && (
    <p className="rounded-2xl border border-gold/40 bg-gold/5 p-4 text-sm leading-7">
      {t("على الآيفون: ضيف الموقع للشاشة الرئيسية من زرار المشاركة، علشان المتصفح ميمسحش المحفوظ لو مفتحتش الموقع فترة.")}
    </p>
  );

  return (
    <PlaylistDetail
      saved={{ items, ready, top: top || undefined, size: off.totalSize ? formatSize(off.totalSize, lang === "en" ? "en" : "ar") : undefined }}
    />
  );
}
