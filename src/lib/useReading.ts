"use client";

import { useCallback, useEffect, useState } from "react";

const KEY = "yd-reading-v1";
const EVENT = "yd-reading-change";

/** أحجام خط القراءة (بالـ rem)، والافتراضي التالت */
export const READING_SIZES = [1.35, 1.6, 1.85, 2.15, 2.5, 2.9] as const;
const DEFAULT_SIZE = 2;

export interface Bookmark {
  surah: number;
  ayah: number;
}

interface Saved {
  /** آخر سورة اتفتحت للقراءة */
  last?: number;
  /** آخر مكان وقف عنده الزائر وهو بيقرا (بيتحفظ لوحده مع السكرول) */
  lastAt?: Bookmark;
  /** فهرس في READING_SIZES */
  size?: number;
  /** العلامة اللي الزائر حطها بنفسه على آية */
  bookmark?: Bookmark;
  /** لون صفحة القراءة: داكن (زي الموقع) أو فاتح بلون الورق */
  theme?: ReadingTheme;
}

export type ReadingTheme = "dark" | "light";

const validSurah = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 114;

function read(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved;
    const b = v.bookmark;
    const a = v.lastAt;
    return {
      lastAt: a && validSurah(a.surah) && Number.isInteger(a.ayah) && a.ayah >= 1 ? { surah: a.surah, ayah: a.ayah } : undefined,
      last: validSurah(v.last) ? v.last : undefined,
      size: Number.isInteger(v.size) && v.size! >= 0 && v.size! < READING_SIZES.length ? v.size : undefined,
      bookmark: b && validSurah(b.surah) && Number.isInteger(b.ayah) && b.ayah >= 1 ? { surah: b.surah, ayah: b.ayah } : undefined,
      theme: v.theme === "light" ? "light" : undefined,
    };
  } catch {
    return {};
  }
}

function write(patch: Partial<Saved>, silent = false) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    /* التخزين مش متاح */
  }
  if (!silent) window.dispatchEvent(new Event(EVENT));
}

/** آخر آية وصلها الزائر وهو بيقرا. من غير حدث، عشان صفحة القراءة متترسمش تاني مع كل سكرول */
export function saveReadingSpot(surah: number, ayah: number) {
  write({ last: surah, lastAt: { surah, ayah } }, true);
}

/** القراءة: آخر سورة، والعلامة، وحجم الخط، محفوظين على الجهاز */
export function useReading() {
  const [saved, setSaved] = useState<Saved>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setSaved(read());
    sync();
    setReady(true);
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const size = saved.size ?? DEFAULT_SIZE;
  const setLast = useCallback((surah: number) => write({ last: surah }), []);
  const setSize = useCallback((i: number) => write({ size: Math.min(READING_SIZES.length - 1, Math.max(0, i)) }), []);
  /** null = شيل العلامة */
  const setBookmark = useCallback((b: Bookmark | null) => write({ bookmark: b ?? undefined }), []);

  const setTheme = useCallback((t: ReadingTheme) => write({ theme: t === "light" ? "light" : undefined }), []);

  return { ready, last: saved.last, lastAt: saved.lastAt, size, bookmark: saved.bookmark, theme: saved.theme ?? "dark", setLast, setSize, setBookmark, setTheme };
}