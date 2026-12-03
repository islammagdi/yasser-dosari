"use client";

import Link from "next/link";
import { useState } from "react";
import type { LibraryGroup } from "@/lib/admin/library";

const COLORS: Record<string, string> = { fard: "#E7CD94", taraweeh: "#6FA88E", lectures: "#D9A06B", mushaf: "#B9C9EA", rare: "#C79BD1" };
const n = (v: number) => v.toLocaleString("ar-EG");

/** دونت المكتبة: دوسة على أي قسم بتظهر تقسيمه جنبه */
export function LibraryCard({ groups, total }: { groups: LibraryGroup[]; total: number }) {
  const sorted = [...groups].sort((a, b) => b.count - a.count);
  const [sel, setSel] = useState(sorted.find((g) => g.parts.length)?.slug ?? sorted[0]?.slug);
  const picked = groups.find((g) => g.slug === sel);
  const R = 70;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  const partMax = Math.max(1, ...(picked?.parts.map((p) => p.count) ?? [1]));

  return (
    <section className="flex flex-col gap-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">مكتبة التلاوات</h2>
        <Link href="/admin/recordings?tab=all" className="text-xs font-semibold text-gold">
          افتح التسجيلات ›
        </Link>
      </div>
      <div className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)] md:items-center">
        <div className="relative mx-auto h-[200px] w-[200px]">
          <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label={`${n(total)} تلاوة: ${sorted.map((g) => `${g.label} ${g.count}`).join("، ")}`}>
            <circle cx="100" cy="100" r={R} fill="none" stroke="rgb(255 255 255 / .05)" strokeWidth="18" />
            {sorted.map((g) => {
              const len = total ? (g.count / total) * C : 0;
              const el = (
                <circle
                  key={g.slug}
                  cx="100"
                  cy="100"
                  r={R}
                  fill="none"
                  stroke={COLORS[g.slug] ?? "#A3B1A9"}
                  strokeWidth={g.slug === sel ? 24 : 18}
                  strokeDasharray={`${Math.max(0, len - 2)} ${C}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 100 100)"
                  className="cursor-pointer transition-[stroke-width]"
                  onClick={() => setSel(g.slug)}
                />
              );
              offset += len;
              return el;
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <b className="text-3xl font-bold tabular-nums">{n(total)}</b>
            <span className="text-xs text-muted">تلاوة على الموقع</span>
          </div>
        </div>
        <ul className="flex flex-col gap-1">
          {sorted.map((g) => (
            <li key={g.slug}>
              <button
                type="button"
                onClick={() => setSel(g.slug)}
                aria-pressed={g.slug === sel}
                className={`grid w-full grid-cols-[12px_minmax(0,1fr)_auto_44px] items-center gap-3 rounded-xl px-3 py-2 text-start text-sm transition-colors ${
                  g.slug === sel ? "bg-fg/[.06]" : "hover:bg-fg/[.03]"
                }`}
              >
                <span className="h-3 w-3 rounded-full" style={{ background: COLORS[g.slug] }} />
                <span className="truncate">{g.label}</span>
                <b className="tabular-nums">{n(g.count)}</b>
                <span className="text-end text-xs text-muted">{n(pct(g.count))}٪</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {picked && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <b className="text-sm">
              {picked.label} {picked.partsTitle}
            </b>
            <span className="text-xs text-muted">دوس على أي قسم يظهر تقسيمه هنا</span>
          </div>
          {picked.parts.length ? (
            <div className="flex flex-wrap gap-2">
              {picked.parts.map((p) => (
                <div key={p.label} className="flex min-w-[104px] flex-1 flex-col gap-1.5 rounded-2xl bg-ink/60 px-3 py-2.5">
                  <b className="text-lg tabular-nums">{n(p.count)}</b>
                  <span className="h-1 rounded-full bg-fg/[.06]">
                    <span className="block h-full rounded-full" style={{ width: `${(p.count / partMax) * 100}%`, background: COLORS[picked.slug] }} />
                  </span>
                  <span className="truncate text-xs text-muted">{p.label}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">القسم ده ملوش تقسيم.</p>
          )}
        </div>
      )}
    </section>
  );
}
