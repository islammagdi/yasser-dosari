"use client";

import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/components/PlayerProvider";

const ID_KEY = "yd-radio-id";
const BEAT_MS = 3 * 60_000;
const POLL_MS = 60_000;

/** رقم عشوائي للمتصفح ده بس، عشان نعدّه مرة واحدة (مش بيتربط بأي حاجة تانية) */
function listenerId(): string {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id || !/^[a-z0-9]{8,32}$/.test(id)) {
      id = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

function send(body: object) {
  const data = JSON.stringify(body);
  // sendBeacon بيوصل حتى لو الصفحة بتتقفل
  if (navigator.sendBeacon?.("/api/radio/live", new Blob([data], { type: "application/json" }))) return;
  fetch("/api/radio/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: data, keepalive: true }).catch(() => {});
}

/** إشارة «أنا بسمع» كل ٣ دقايق طول ما الإذاعة شغّالة، و«وقفت» لما تقف. بيتركّب مرة واحدة في الموقع */
export function RadioPresence() {
  const p = usePlayer();
  const channel = p.radio && p.isPlaying && !p.elsewhere ? p.radio : null;
  const last = useRef<string | null>(null);

  useEffect(() => {
    const id = listenerId();
    if (!id) return;
    const prev = last.current;
    if (!channel) {
      if (prev) send({ id, channel: prev, stop: true });
      last.current = null;
      return;
    }
    send({ id, channel, prev: prev ?? undefined });
    last.current = channel;
    const t = window.setInterval(() => send({ id, channel }), BEAT_MS);
    return () => window.clearInterval(t);
  }, [channel]);

  useEffect(() => {
    const bye = () => {
      const id = listenerId();
      if (last.current && id) send({ id, channel: last.current, stop: true });
    };
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, []);

  return null;
}

/** عدد المستمعين دلوقتي (كله ولكل قناة)، بيتحدّث كل دقيقة طول ما الصفحة ظاهرة */
export function useRadioLive(): { total: number; counts: Record<string, number> } | null {
  const [data, setData] = useState<{ total: number; counts: Record<string, number> } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/radio/live")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && typeof d.total === "number" && setData(d))
        .catch(() => {});
    };
    load();
    const t = window.setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return data;
}
