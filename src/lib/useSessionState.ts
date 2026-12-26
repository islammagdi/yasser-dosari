"use client";

import { useEffect, useRef, useState } from "react";

/**
 * زي useState بس بيفتكر القيمة طول الزيارة (sessionStorage): لما تفتح تلاوة وترجع،
 * الليستة بترجع على نفس السنة/الشهر/الليلة بدل ما تبدأ من الأول.
 * أول رسم بيبقى بالقيمة الأصلية (زي السيرفر)، وبعدين بترجع المحفوظة.
 */
export function useSessionState<T>(key: string, initial: T, valid: (v: T) => boolean = () => true) {
  const [value, setValue] = useState<T>(initial);
  const restored = useRef(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw != null) {
        const v = JSON.parse(raw) as T;
        if (valid(v)) setValue(v);
      }
    } catch {
      /* تخزين مقفول أو قيمة بايظة */
    }
    restored.current = true;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!restored.current) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* مش مهم */
    }
  }, [key, value]);
  return [value, setValue] as const;
}
