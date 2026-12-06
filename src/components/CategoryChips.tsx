"use client";

import { useEffect, useRef } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { CATEGORIES } from "@/lib/categories";

/**
 * تاب «التلاوات» على الموبايل: كبسولات الأقسام فوق الصفحة عشان تتنقّل بينها
 * (بدل لوحة الأقسام اللي كانت بتطلع من الشريط). على الديسكتوب الأقسام في الهيدر.
 */
export function CategoryChips({ active }: { active: string }) {
  const { t } = useL();
  const ref = useRef<HTMLAnchorElement>(null);
  // الكبسولة المختارة تبان حتى لو في آخر الشريط.
  // بين أقواس: كروم الجديد بيرجّع Promise من scrollIntoView، وReact بيعتبر أي حاجة راجعة من الـ effect دالة تنضيف
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);
  const items = [...CATEGORIES.map((c) => ({ href: `/${c.slug}`, key: c.slug, label: c.title })), { href: "/surah", key: "surah", label: "التلاوات بالسور" }];
  return (
    <nav aria-label={t("التلاوات")} className="-mx-4 -mt-2 mb-5 xl:hidden">
      <ul className="flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((c) => {
          const on = c.key === active;
          return (
            <li key={c.key} className="flex-none">
              <Link
                ref={on ? ref : undefined}
                href={c.href}
                aria-current={on ? "page" : undefined}
                className={`flex h-10 items-center whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition-colors ${
                  on ? "bg-accent text-[#fff] dark:text-accent-ink" : "border border-line bg-surface text-text hover:border-gold/50"
                }`}
              >
                {t(c.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
