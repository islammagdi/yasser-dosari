"use client";

import { useEffect } from "react";
import Link from "@/lib/i18n/nav";
import { useL } from "@/lib/i18n/client";

/**
 * لو صفحة وقعت بخطأ: الخطأ بيفضل جوه الصفحة دي بس.
 * من غير الملف ده Next كان بيشيل الموقع كله، ومعاه المشغّل، فالتلاوة اللي شغّالة كانت بتقف.
 */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useL();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <h1 className="font-display text-3xl font-bold">{t("حصلت مشكلة في الصفحة دي")}</h1>
      <p className="text-muted">{t("التلاوة اللي شغّالة مكمّلة عادي. جرّب تفتح الصفحة تاني.")}</p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="flex min-h-11 items-center rounded-full bg-accent px-6 font-semibold text-accent-ink hover:bg-accent-hover"
        >
          {t("حاول مرة أخرى")}
        </button>
        <Link href="/" className="flex min-h-11 items-center rounded-full border border-line px-6 font-semibold hover:bg-fg/5">
          {t("العودة إلى الرئيسية")}
        </Link>
      </div>
    </div>
  );
}
