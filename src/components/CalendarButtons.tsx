"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";

type Platform = "apple" | "android" | "other";

const primary =
  "inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-[15px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover";
const secondary =
  "inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-[15px] font-semibold text-gold-soft transition-colors hover:border-gold/50";

/**
 * أزرار الاشتراك في تقويم الإمامة حسب الجهاز:
 * - آيفون وماك: webcal:// بيفتح تطبيق التقويم ويشترك (المواعيد الجديدة بتنزل لوحدها).
 * - أندرويد: مفيش تطبيق بيفهم webcal، فالاشتراك الحقيقي من تقويم Google، وملف .ics للإضافة مرة واحدة.
 * - غير كده (ويندوز وغيره): الاتنين، وwebcal بيفتح Outlook لو موجود.
 */
export function CalendarButtons({ google, webcal, feed }: { google: string; webcal: string; feed: string }) {
  const { t } = useL();
  const [platform, setPlatform] = useState<Platform>("other");

  useEffect(() => {
    const ua = navigator.userAgent;
    // الآيباد الجديد بيقول إنه ماك، وده كويس: الاتنين تقويم Apple
    if (/iPhone|iPad|iPod|Macintosh/.test(ua)) setPlatform("apple");
    else if (/Android/i.test(ua)) setPlatform("android");
  }, []);

  const googleBtn = (cls: string) => (
    <a href={google} target="_blank" rel="noopener noreferrer" className={cls}>
      {t("تقويم Google")}
    </a>
  );
  const appleBtn = (cls: string) => (
    <a href={webcal} className={cls}>
      {platform === "apple" ? t("تقويم الآيفون") : t("Apple أو Outlook")}
    </a>
  );
  const fileBtn = (cls: string) => (
    <a href={feed} download="imamate.ics" className={cls}>
      {t("تحميل ملف التقويم")}
    </a>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        {platform === "apple" ? (
          <>
            {appleBtn(primary)}
            {googleBtn(secondary)}
          </>
        ) : platform === "android" ? (
          <>
            {googleBtn(primary)}
            {fileBtn(secondary)}
          </>
        ) : (
          <>
            {googleBtn(primary)}
            {appleBtn(secondary)}
          </>
        )}
      </div>
      {platform === "android" && (
        <p className="text-sm leading-6 text-muted">
          {t("على أندرويد، تقويم Google بيضيف المواعيد الجديدة لوحده. الملف بيضيف المواعيد المعلنة دلوقتي بس، لو بتستخدم تقويم تاني زي سامسونج.")}
        </p>
      )}
    </div>
  );
}

/** رابط الاشتراك لأي تطبيق تقويم تاني: زرار نسخ بدل ما الرابط يظهر مكسور على سطرين */
export function CopyFeed({ feed }: { feed: string }) {
  const { t } = useL();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(feed);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("", feed);
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm font-semibold text-gold-soft transition-colors hover:border-gold/50"
    >
      {copied ? t("تم النسخ ✓") : t("نسخ الرابط")}
    </button>
  );
}
