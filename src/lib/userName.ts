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
  void shareWithWorker(v);
  return v;
}

/** الـ service worker مبيقراش localStorage، فبنحط الاسم في كاش صغير عشان الإشعارات تنده عليه بيه */
export async function shareWithWorker(name = readName()) {
  try {
    if (!("caches" in window)) return;
    const c = await caches.open("yd-meta");
    if (name) await c.put("/__yd/name", new Response(name, { headers: { "content-type": "text/plain; charset=utf-8" } }));
    else await c.delete("/__yd/name");
  } catch {
    /* مش مهم: الإشعار هيوصل من غير اسم */
  }
}

/** أول زيارة بعد التحديث: بوب أب الترحيب بيظهر مرة واحدة بس */
const WELCOME_KEY = "yd-welcomed";
export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === "1";
  } catch {
    return true;
  }
}
export function markWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_KEY, "1");
  } catch {
    /* تخزين مقفول */
  }
}

/** null لحد ما الصفحة تفتح على الجهاز (عشان السيرفر ميعرفش الاسم) */
export function useUserName(): [string | null, (v: string) => void] {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    const n = readName();
    setName(n);
    // للمشتركين القدام: الاسم يوصل للإشعارات حتى لو اتكتب قبل التحديث ده
    if (n) void shareWithWorker(n);
    const on = (e: Event) => setName((e as CustomEvent<string>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return [name, (v: string) => setName(saveName(v))];
}
