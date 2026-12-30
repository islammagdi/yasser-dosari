"use client";

import { toast } from "@/lib/toast";
import { useCallback, useEffect, useState } from "react";

const KEY = "yd-favorites-v1";
const EVENT = "yd-favorites-change";

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** من غير رسالة (لزرار «تراجع») */
function toggleRaw(id: string) {
  const current = read();
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* التخزين مش متاح */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** المفضلة محفوظة في المتصفح، ومتزامنة بين أي كومبوننت بيستخدمها */
export function useFavorites() {
  const [ids, setIds] = useState<string[]>([]);
  // false لحد ما نقرا التخزين أول مرة، عشان منعرضش "المفضلة فاضية" غلط
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => {
      setIds(read());
      setReady(true);
    };
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = useCallback((id: string) => {
    const current = read();
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* التخزين مش متاح */
    }
    setIds(next);
    window.dispatchEvent(new Event(EVENT));
    // النتيجة snackbar تحت، ومعاها زرار للمفضلة لما تتضاف (المقتطفات ids بتبدأ بـ clip-)
    const en = document.documentElement.lang === "en";
    const added = next.includes(id);
    const clip = id.startsWith("clip-");
    toast(
      added
        ? en
          ? "Added to favorites"
          : clip
            ? "المقطع اتحفظ في المفضلة"
            : "اتضافت للمفضلة"
        : en
          ? "Removed from favorites"
          : "اتشالت من المفضلة",
      added
        ? { action: { label: en ? "Favorites" : "المفضلة", href: "/favorites" } }
        : { action: { label: en ? "Undo" : "تراجع", onClick: () => toggleRaw(id) } },
    );
  }, []);

  const isFavorite = useCallback((id: string) => ids.includes(id), [ids]);

  return { ids, ready, isFavorite, toggle };
}