"use client";

import { useEffect, useState, type RefObject } from "react";
import { track } from "@/lib/stats/track";

/**
 * «الأكتر سماعًا» زي يوتيوب: التلاوة بتتقسم ٥٠ حتة، وكل مستمع بيبعت الحتت اللي سمعها (مرة لكل حتة في الاستماع الواحد).
 * لو رجع لورا وسمع حتة تاني، بتتحسب تاني: كده الحتت اللي الناس بتعيدها بتعلى.
 * من غير أي بيانات عن المستمع: الأرقام مجمّعة لكل تلاوة بس.
 */
export const HEAT_BUCKETS = 50;
/** المنحنى مش بيظهر غير بعد العدد ده من مرات الاستماع، عشان مستمع واحد ميرسمش الشكل كله */
export const HEAT_MIN = 15;
/** التلاوات القصيرة جدًا ملهاش منحنى */
const MIN_SEC = 90;

export function useListenHeat(audioRef: RefObject<HTMLAudioElement | null>, id: string | undefined) {
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !id) return;
    const heard = new Set<number>();
    let pending: number[] = [];
    let first = true;
    let lastT = 0;
    const part = () =>
      Number.isFinite(a.duration) && a.duration >= MIN_SEC ? Math.min(HEAT_BUCKETS - 1, Math.floor((a.currentTime / a.duration) * HEAT_BUCKETS)) : -1;
    const onTime = () => {
      if (a.paused) return;
      const b = part();
      if (b < 0) return;
      if (!heard.has(b)) {
        heard.add(b);
        pending.push(b);
      }
      lastT = a.currentTime;
    };
    // رجع لورا: الحتت من مكانه الجديد لقدّام تتحسب تاني لو سمعها
    const onSeeked = () => {
      const b = part();
      if (b >= 0 && a.currentTime < lastT - 2) for (const x of [...heard]) if (x >= b) heard.delete(x);
      lastT = a.currentTime;
    };
    const flush = () => {
      if (!pending.length) return;
      track({ type: "heat", id, b: pending, ...(first && { s: 1 as const }) });
      first = false;
      pending = [];
    };
    const onHide = () => document.visibilityState === "hidden" && flush();
    const iv = window.setInterval(flush, 20_000);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("seeked", onSeeked);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      window.clearInterval(iv);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("seeked", onSeeked);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [audioRef, id]);
}

const cache = new Map<string, number[] | null>();

/** منحنى «الأكتر سماعًا» للتلاوة (٥٠ رقم من ٠ لـ ١)، أو null لو البيانات لسه قليلة */
export function useHeat(id: string | undefined): number[] | null {
  const [heat, setHeat] = useState<number[] | null>(() => (id ? cache.get(id) ?? null : null));
  useEffect(() => {
    if (!id) {
      setHeat(null);
      return;
    }
    if (cache.has(id)) {
      setHeat(cache.get(id) ?? null);
      return;
    }
    let alive = true;
    setHeat(null);
    fetch(`/api/heat?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { n?: number; b?: number[] } | null) => {
        const v = d && (d.n ?? 0) >= HEAT_MIN && Array.isArray(d.b) && d.b.length === HEAT_BUCKETS ? d.b : null;
        cache.set(id, v);
        if (alive) setHeat(v);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id]);
  return heat;
}
