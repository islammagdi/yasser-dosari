"use client";

import { useEffect, useState } from "react";

/** اسم الزائر عشان الرئيسية تكلّمه باسمه: بيتحفظ على جهازه بس، ومبيتبعتش لأي سيرفر */
const KEY = "yd-name";
const EVENT = "yd-name";

export function readName(): string {
  try {
    return (localStorage.getItem(KEY) ?? "").trim();
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  const v = name.replace(/\s+/g, " ").trim().slice(0, 24);
  try {
    if (v) localStorage.setItem(KEY, v);
    else localStorage.removeItem(KEY);
  } catch {
    /* التخزين مقفول: الاسم هيفضل للزيارة دي بس */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: v }));
  return v;
}

/** null لحد ما الصفحة تفتح على الجهاز (عشان السيرفر ميعرفش الاسم) */
export function useUserName(): [string | null, (v: string) => void] {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    setName(readName());
    const on = (e: Event) => setName((e as CustomEvent<string>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return [name, (v: string) => setName(saveName(v))];
}
