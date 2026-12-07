"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { FEEDBACK_URL, feedbackHref } from "@/lib/site";
import { LangSwitch } from "./LangSwitch";
import { NotificationsButton } from "./NotificationsButton";
import { ThemeToggle } from "./ThemeToggle";
import { useSync } from "./SyncProvider";

/**
 * الإعدادات (من الترس في «مكتبتي»): مجموعات صغيرة، كل سطر بيعمل حاجة موجودة فعلًا في الموقع.
 * العرض (المظهر واللغة)، الإشعارات، الأجهزة، عن الموقع.
 */
export function SettingsView() {
  const { t } = useL();
  const sync = useSync();
  const row = "flex min-h-14 w-full items-center gap-3 px-4 text-start text-[15px] font-semibold";
  const shareSite = async () => {
    const url = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
      } catch {
        /* اتقفلت */
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        /* تجاهل */
      }
    }
  };

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <div className="flex items-center gap-2">
        <Link href="/library" aria-label={t("رجوع")} className="grid h-11 w-11 place-items-center rounded-full">
          <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </Link>
        <h1 className="font-display text-3xl font-bold">{t("الإعدادات")}</h1>
      </div>

      <Group title={t("العرض")}>
        <ThemeToggle withLabel className={`${row} border-b border-line`} />
        <LangSwitch className={row}>
          <span aria-hidden className="text-gold">
            ⟷
          </span>
        </LangSwitch>
      </Group>

      <Group title={t("الإشعارات")}>
        <div className="p-3">
          <NotificationsButton sheet label={t("إشعارات الموقع")} className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-1 text-[15px] font-semibold" />
        </div>
      </Group>

      <Group title={t("الأجهزة")}>
        <button type="button" onClick={() => sync.open(sync.linked ? "manage" : "share")} className={`${row} border-b border-line`}>
          <span className="flex-1">{sync.linked ? t("إدارة الأجهزة") : t("اربط جهاز")}</span>
          <Chevron />
        </button>
        <button type="button" onClick={() => sync.open("enter")} className={row}>
          <span className="flex-1">{t("عندي كود")}</span>
          <Chevron />
        </button>
      </Group>

      <Group title={t("عن الموقع")}>
        <Link href="/about" className={`${row} border-b border-line`}>
          <span className="flex-1">{t("عن الموقع")}</span>
          <Chevron />
        </Link>
        <button type="button" onClick={shareSite} className={`${row} border-b border-line`}>
          <span className="flex-1">{t("شارك الموقع")}</span>
          <Chevron />
        </button>
        <a href={feedbackHref} {...(FEEDBACK_URL ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={row}>
          <span className="flex-1">{t("اقترح تحسينًا")}</span>
          <Chevron />
        </a>
      </Group>

      <p className="text-center text-xs text-muted">dosari-quran.com</p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-[13px] font-bold text-muted">{title}</h2>
      <div className="overflow-hidden rounded-[18px] border border-line bg-surface">{children}</div>
    </section>
  );
}

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-none text-muted ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 6-6 6 6 6" />
  </svg>
);
