"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export interface NavGroup {
  title?: string;
  items: { href: string; label: string; badge?: number; badgeTone?: "gold" | "red" }[];
}

/**
 * القايمة الجانبية للوحة. على الكمبيوتر ثابتة على اليمين، وعلى الموبايل بتفتح من زرار القايمة فوق.
 */
export function AdminNav({ groups, logout }: { groups: NavGroup[]; logout: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // الصفحة اتغيرت: نقفل القايمة على الموبايل
  useEffect(() => setOpen(false), [path]);

  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));
  const current = groups.flatMap((g) => g.items).find((i) => active(i.href));

  const list = (
    <nav aria-label="أقسام اللوحة" className="flex flex-col gap-0.5 text-sm">
      {groups.map((g, i) => (
        <div key={g.title ?? i} className="flex flex-col gap-0.5">
          {g.title && <span className="px-3 pb-1 pt-3 text-[11px] font-semibold text-[#5E6E66]">{g.title}</span>}
          {g.items.map((it) => {
            const on = active(it.href);
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-9 items-center justify-between gap-2 rounded-xl px-3 transition-colors ${
                  on ? "bg-gold/[.14] font-semibold text-gold-soft" : "text-[#C9D2CD] hover:bg-fg/[.04] hover:text-text"
                }`}
              >
                {it.label}
                {!!it.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      it.badgeTone === "red" ? "bg-[#E5636B] text-[#fff]" : "bg-gold/[.18] text-gold-soft"
                    }`}
                  >
                    {it.badge.toLocaleString("ar-EG")}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const brand = (
    <Link href="/admin" className="flex flex-col gap-0.5 px-3">
      <span className="font-ruqaa text-2xl leading-tight text-gold-soft">ياسر الدوسري</span>
      <span className="text-xs text-muted">لوحة التحكم</span>
    </Link>
  );

  const footer = (
    <div className="mt-auto flex flex-col border-t border-line px-3 pt-3 text-sm">
      <a href="/" target="_blank" rel="noreferrer" className="flex min-h-9 items-center text-[#C9D2CD] hover:text-text">
        افتح الموقع ↗
      </a>
      {logout}
    </div>
  );

  return (
    <>
      {/* الكمبيوتر */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-3 overflow-y-auto border-e border-line px-3 py-5 lg:flex">
        {brand}
        {list}
        {footer}
      </aside>

      {/* الموبايل: شريط فوق فيه اسم الصفحة وزرار القايمة */}
      <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-ink/90 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="admin-drawer"
          className="flex min-h-11 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-semibold"
        >
          <span aria-hidden>☰</span> القايمة
        </button>
        <span className="truncate text-sm font-semibold text-gold-soft">{current?.label ?? "لوحة التحكم"}</span>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="أقسام اللوحة">
          <button type="button" aria-label="إغلاق القايمة" onClick={() => setOpen(false)} className="absolute inset-0 bg-[#050A08]/60" />
          <aside id="admin-drawer" className="absolute inset-y-0 start-0 flex w-[min(300px,85vw)] flex-col gap-4 overflow-y-auto border-e border-line bg-ink px-3 py-6">
            {brand}
            {list}
            {footer}
          </aside>
        </div>
      )}
    </>
  );
}
