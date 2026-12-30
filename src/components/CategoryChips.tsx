"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { SearchIcon } from "./icons";

/** الكبسولات زي التصميم: الخطب والدروس كل واحدة لوحدها (نفس قسم lectures بفلتر النوع) */
const CHIPS = [
  { key: "fard", href: "/fard", label: "الفروض" },
  { key: "taraweeh", href: "/taraweeh", label: "التراويح" },
  { key: "mushaf", href: "/mushaf", label: "المصحف المرتل" },
  { key: "khutbah", href: "/lectures?type=khutbah", label: "الخطب" },
  { key: "lesson", href: "/lectures?type=lesson", label: "الدروس" },
  { key: "rare", href: "/rare", label: "النادرة" },
  // المقتطفات ليها تاب لوحدها في الشريط اللي تحت، فمش هنا
] as const;

/**
 * رأس تاب «التلاوات» على الموبايل: «التلاوات» وزرار البحث، وتحتهم كبسولات الأقسام.
 * على الديسكتوب الأقسام في الهيدر.
 */
export function CategoryChips({ active }: { active: string }) {
  // useSearchParams لازم يبقى جوه Suspense في الصفحات اللي بتتبني مسبقًا
  return (
    <Suspense fallback={<Chips active={active} type={null} />}>
      <WithType active={active} />
    </Suspense>
  );
}

function WithType({ active }: { active: string }) {
  return <Chips active={active} type={useSearchParams()?.get("type") ?? null} />;
}

function Chips({ active, type }: { active: string; type: string | null }) {
  const { t } = useL();
  const current = active === "lectures" ? (type === "lesson" ? "lesson" : "khutbah") : active;
  const ref = useRef<HTMLAnchorElement>(null);
  // الكبسولة المختارة تبان حتى لو في آخر الشريط.
  // بنحرّك الشريط نفسه بس (مش scrollIntoView): scrollIntoView كان بيحرّك الصفحة كلها بالعرض كمان،
  // فالصفحة تفضل مزقوقة لجنب والتابات اللي تحت بعيدة لحد ما تعمل ريفريش
  useEffect(() => {
    const el = ref.current;
    const bar = el?.closest("ul");
    if (!el || !bar) return;
    const r = el.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    bar.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: "auto" });
  }, [current]);

  return (
    <div className="-mx-4 -mt-2 mb-[18px] flex flex-col gap-2 xl:hidden">
      <div className="flex items-center justify-between px-4 pt-2">
        <p className="text-2xl font-bold leading-8">{t("التلاوات")}</p>
        <Link
          href="/search"
          aria-label={t("بحث في كل التلاوات")}
          className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[13px] text-muted"
        >
          <SearchIcon className="h-[18px] w-[18px] text-text" />
          {t("سورة، صلاة، تاريخ…")}
        </Link>
      </div>
      <nav aria-label={t("التلاوات")}>
        <ul className="flex gap-2 overflow-x-auto px-4 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {CHIPS.map((c) => {
            const on = c.key === current;
            return (
              <li key={c.key} className="flex-none">
                <Link
                  ref={on ? ref : undefined}
                  href={c.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex h-[38px] items-center whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition-colors ${
                    on ? "bg-accent text-[#fff] dark:text-accent-ink" : "border border-line bg-surface text-text"
                  }`}
                >
                  {t(c.label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
