"use client";

import { useSessionState } from "./useSessionState";
import { useEffect, useState } from "react";
import type { Category, Recording } from "@/types";

/**
 * تسجيلات سنة واحدة من قسم كبير (الفروض والتراويح): أحدث سنة جاية مع الصفحة،
 * والسنين القديمة بتتجاب من /api/years لما الزائر يفتحها، ومرة واحدة بس.
 */
export function useYearItems(category: Category, years: number[], first: Recording[]) {
  // السنة بتتفتكر طول الزيارة: تفتح تلاوة وترجع تلاقي نفس السنة
  const [year, setYear] = useSessionState<number | null>(`yd-${category}-year`, years[0] ?? null, (v) => v != null && years.includes(v));
  const [byYear, setByYear] = useState<Record<number, Recording[]>>(() => (years[0] != null ? { [years[0]]: first } : {}));

  useEffect(() => {
    if (year == null || byYear[year]) return;
    let alive = true;
    fetch(`/api/years/${category}/${year}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => alive && setByYear((m) => ({ ...m, [year]: d.items ?? [] })))
      .catch(() => alive && setByYear((m) => ({ ...m, [year]: [] })));
    return () => {
      alive = false;
    };
  }, [category, year, byYear]);

  return { year, setYear, items: year != null ? byYear[year] : undefined };
}
