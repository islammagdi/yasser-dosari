"use client";

import { useEffect, useRef } from "react";

/**
 * زرار الرجوع بتاع الموبايل (أو سحبة الرجوع) بيقفل اللي مفتوح فوق الصفحة (المشغّل الكبير، الشيتات، القوايم)
 * بدل ما يرجع صفحة أو يخرج من التطبيق.
 * لما الحاجة تتفتح بنزوّد خطوة في السجل لنفس الصفحة، والرجوع بيشيلها ويقفل آخر حاجة اتفتحت بس.
 * ولو اتقفلت من زرارها، بنشيل الخطوة دي من السجل لوحدنا (إلا لو الزائر راح لصفحة تانية من جوّاها).
 */
type Entry = { id: string; close: () => void; popped: boolean };
const stack: Entry[] = [];
let ignore = 0;
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener(
    "popstate",
    (e) => {
      if (ignore > 0) {
        ignore--;
        e.stopImmediatePropagation();
        return;
      }
      const top = stack.pop();
      if (!top) return;
      top.popped = true;
      e.stopImmediatePropagation();
      top.close();
    },
    true,
  );
}

export function useBackClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    listen();
    const entry: Entry = { id: Math.random().toString(36).slice(2), close: () => closeRef.current(), popped: false };
    stack.push(entry);
    try {
      window.history.pushState({ ...(window.history.state ?? {}), ydLayer: entry.id }, "");
    } catch {
      /* السجل مش متاح */
    }
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      if (entry.popped) return;
      // اتقفلت من زرارها: نشيل خطوتها لو لسه احنا عليها (لو الزائر راح لصفحة تانية منها نسيبها)
      window.setTimeout(() => {
        if (window.history.state?.ydLayer === entry.id) {
          ignore++;
          window.history.back();
        }
      }, 0);
    };
  }, [open]);
}
