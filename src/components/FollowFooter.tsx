"use client";

import { useL } from "@/lib/i18n/client";
import { INSTAGRAM, WHATSAPP_CHANNEL } from "@/lib/site";

/**
 * آخر الرئيسية وآخر مكتبتي على الموبايل (فوتر الموقع مش ظاهر هناك):
 * إنستجرام وقناة الواتساب، وتحتهم جملة الأثر بنفس شكل الفوتر.
 */
export function FollowFooter({ className = "" }: { className?: string }) {
  const { t } = useL();
  return (
    <section aria-label={t("تابعنا")} className={`${className} flex flex-col items-center gap-5 border-t border-line pb-2 pt-7 text-center`}>
      <div className="flex gap-2.5">
        <a
          href={INSTAGRAM.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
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
          className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor">
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z" />
          </svg>
          {t("قناة واتساب")}
        </a>
      </div>
      <figure className="flex flex-col items-center gap-1.5">
        <span aria-hidden className="h-px w-16 bg-gradient-to-l from-transparent via-gold/50 to-transparent" />
        <blockquote lang="ar" dir="rtl" className="font-display text-[22px] leading-loose text-text/85">
          إِنَّمَا الإنسانُ أثَرٌ، فَأَحْسِنُوا أَثَرَكُمْ
        </blockquote>
        <figcaption className="text-[13px] text-muted">{t("وكل استماع هنا أثرٌ طيب نرجو أن يبقى.")}</figcaption>
      </figure>
    </section>
  );
}
