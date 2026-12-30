"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * الوضع (غامق/فاتح) والموسم بيتحطوا على <html> بسكريبت قبل أول رسم.
 * أحيانًا وانت بتتنقل لصفحة أول مرة تفتحها (أو صفحة «غير موجودة») React بيعيد رسم <html> من غيرهم،
 * فالصفحة تطلع فاتحة وانت مختار الغامق. هنا بنرجّعهم بعد كل تنقّل (نفس السكريبتات بالظبط، ومفيش ضرر لو اتعادت).
 */
export function KeepHtmlState({ scripts }: { scripts: string[] }) {
  const path = usePathname();
  useEffect(() => {
    const run = () => {
      for (const s of scripts) {
        try {
          new Function(s)();
        } catch {
          /* زي السكريبت الأصلي: لو وقع الصفحة تكمّل */
        }
      }
    };
    run();
    // مرة كمان بعد ما React يخلص رسم الصفحة الجديدة
    const t = window.setTimeout(run, 120);
    return () => window.clearTimeout(t);
  }, [path, scripts]);
  return null;
}
