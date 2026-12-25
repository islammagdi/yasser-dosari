import Link from "@/lib/i18n/nav";
import { makeL, type Lang } from "@/lib/i18n";
import { LangSwitch, TranslateIcon } from "./LangSwitch";
import { Logo } from "./Logo";
import { NotificationsButton } from "./NotificationsButton";
import { FEEDBACK_URL, INSTAGRAM, WHATSAPP_CHANNEL, feedbackHref } from "@/lib/site";

/**
 * الفوتر: كل حاجة في النص (زي مواقع التلاوات الكلاسيكية): اسم الشيخ المخطوط كبير،
 * وتحته اللقب، واللينكات في سطر واحد بخط تحتها، وفي الآخر سطر التنويه.
 */
const link = "flex min-h-11 items-center underline decoration-fg/25 decoration-1 underline-offset-[10px] transition-colors hover:text-text hover:decoration-gold";

export function SiteFooter({ lang }: { lang: Lang }) {
  const { t } = makeL(lang);
  return (
    <footer className="border-t border-fg/10">
      <div className="mx-auto flex max-w-page flex-col items-center gap-6 px-4 pb-[calc(8rem+var(--tabbar))] pt-16 text-center sm:px-6">
        <Link href="/" aria-label={t("الرئيسية")}>
          <Logo label={t("الشيخ ياسر الدوسري")} className="block h-16 w-64 sm:h-20 sm:w-80" />
        </Link>
        <p className="font-display text-xl text-gold-soft sm:text-2xl">{t("إمام وخطيب المسجد الحرام")}</p>

        {/* شعار الموقع: هادي ومن غير ما يزاحم حاجة. بالعربي دايمًا، وفي النسخة الإنجليزي معناه تحته */}
        <figure className="flex flex-col items-center gap-1.5 py-2">
          <span aria-hidden className="h-px w-16 bg-gradient-to-l from-transparent via-gold/50 to-transparent" />
          <blockquote lang="ar" dir="rtl" className="font-display text-2xl leading-loose text-text/85 sm:text-[28px]">
            إِنَّمَا الإنسانُ أثَرٌ، فَأَحْسِنُوا أَثَرَكُمْ
          </blockquote>
          <figcaption className="text-sm text-muted">{t("وكل استماع هنا أثرٌ طيب نرجو أن يبقى.")}</figcaption>
        </figure>

        <nav aria-label={t("روابط الموقع")} className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[15px] text-text/80">
          <Link href="/about" className={link}>
            {t("عن الموقع")}
          </Link>
          <Link href="/contact" className={link}>
            {t("تواصل معنا")}
          </Link>
          <Link href="/faq" className={link}>
            {t("الأسئلة الشائعة")}
          </Link>
          <Link href="/about#sources" className={link}>
            {t("المصادر")}
          </Link>
          <NotificationsButton label={t("الإشعارات")} sheet up align="start" className={`${link} gap-1.5`} />
          <Link href="/transfer" className={link}>
            {t("نقل بياناتي")}
          </Link>
          <Link href="/about#privacy" className={link}>
            {t("سياسة الخصوصية")}
          </Link>
          <a href={feedbackHref} {...(FEEDBACK_URL ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={`${link} font-semibold text-gold-soft`}>
            {t("اقترح تحسينًا")}
          </a>
          <LangSwitch className={`${link} gap-1.5`}>
            <TranslateIcon className="h-4 w-4" />
          </LangSwitch>
        </nav>

        <div className="flex items-center gap-3">
          <a
            href={INSTAGRAM.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("إنستجرام")}
            className="glass-card flex h-12 w-12 items-center justify-center rounded-full text-text/80 transition-colors hover:border-gold/50 hover:text-gold"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </a>
          <a
            href={WHATSAPP_CHANNEL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("قناة واتساب")}
            className="glass-card flex h-12 w-12 items-center justify-center rounded-full text-text/80 transition-colors hover:border-gold/50 hover:text-gold"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3a.5.5 0 0 0 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3Z" />
            </svg>
          </a>
        </div>

        <p className="max-w-xl text-sm leading-7 text-muted">{t("موقع تطوعي غير رسمي، لا يتبع الشيخ ولا أي جهة رسمية. وهدفه هو تجميع تلاوات الشيخ في مكان واحد وليس الربح.")}</p>
      </div>
    </footer>
  );
}
