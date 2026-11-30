"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Recording } from "@/types";

/**
 * مزامنة المشغّل بين تابات الموقع المفتوحة في نفس المتصفح (BroadcastChannel، من غير سيرفر).
 *
 * - تلاوة واحدة بس في المرة: أول ما تاب يشغّل، بيبعت «claim» وأي تاب تاني شغال بيقف.
 * - التاب اللي شغّل آخر حاجة هو «القائد»: بيبعت حالته (التلاوة، الوقت، القايمة) كل ثانية وهو شغال،
 *   وكل ٤ ثواني وهو واقف، عشان باقي التابات توريها في المشغّل بتاعها.
 * - أي تاب تاني يقدر يتحكم (تشغيل/إيقاف، التالي، التقديم…): بيبعت أمر، والقائد هو اللي بينفّذ.
 * - التاب اللي بيتقفل بيقول «bye»، ولو اتقفل فجأة الباقيين بيلاحظوا إن الحالة وقفت ييجي.
 *
 * التابات لازم تكون على نفس الدومين (المتصفح بيعزل كل دومين لوحده).
 */

const CHANNEL = "yd-player-v1";
/** القائد ساكت المدة دي: نعتبره اتقفل */
const STALE_MS = 10_000;

export type RemoteState = {
  from: string;
  rec: Recording;
  queue: Recording[];
  index: number;
  isPlaying: boolean;
  time: number;
  duration: number;
  rate: number;
  radio: string | null;
  /** إمتى وصلت (للتأكد إن القائد لسه موجود) */
  at: number;
};

type Cmd =
  | { cmd: "toggle" | "next" | "prev" }
  | { cmd: "seek" | "skip" | "playFromQueue" | "removeFromQueue" | "setRate"; arg: number }
  | { cmd: "moveInQueue"; arg: [number, number] };

type Msg =
  | { t: "hello"; from: string }
  | { t: "claim"; from: string }
  | { t: "bye"; from: string }
  | ({ t: "state" } & Omit<RemoteState, "at">)
  | ({ t: "cmd"; from: string; to: string } & Cmd);

export type SyncActions = {
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (s: number) => void;
  skip: (d: number) => void;
  playFromQueue: (i: number) => void;
  removeFromQueue: (i: number) => void;
  moveInQueue: (from: number, to: number) => void;
  setRate: (r: number) => void;
};

export type SyncLocal = {
  current: Recording | null;
  queue: Recording[];
  index: number;
  isPlaying: boolean;
  duration: number;
  rate: number;
  radio: string | null;
};

export function usePlayerSync({
  local,
  actions,
  getTime,
  pauseLocal,
}: {
  local: SyncLocal;
  actions: SyncActions;
  /** الوقت الحالي من الصوت نفسه (الـ state مبيتحدّثش والتاب مستخبي) */
  getTime: () => number;
  /** وقف التشغيل هنا من غير ما نلمس القايمة */
  pauseLocal: () => void;
}) {
  const [remote, setRemote] = useState<RemoteState | null>(null);
  const tab = useRef("");
  const chan = useRef<BroadcastChannel | null>(null);
  const leader = useRef(false);

  // أحدث نسخة من كل حاجة، عشان مستقبِل الرسايل (بيتعمل مرة واحدة) يشوفها
  const localRef = useRef(local);
  localRef.current = local;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const getTimeRef = useRef(getTime);
  getTimeRef.current = getTime;
  const pauseRef = useRef(pauseLocal);
  pauseRef.current = pauseLocal;

  const post = useCallback((m: Msg) => {
    try {
      chan.current?.postMessage(m);
    } catch {
      /* تاب بيتقفل */
    }
  }, []);

  const postState = useCallback(() => {
    const l = localRef.current;
    if (!leader.current || !l.current) return;
    post({
      t: "state",
      from: tab.current,
      rec: l.current,
      queue: l.queue,
      index: l.index,
      isPlaying: l.isPlaying,
      time: getTimeRef.current(),
      duration: l.duration,
      rate: l.rate,
      radio: l.radio,
    });
  }, [post]);

  // القناة: بتتفتح مرة واحدة
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    tab.current = Math.random().toString(36).slice(2);
    const c = new BroadcastChannel(CHANNEL);
    chan.current = c;
    c.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (!m || m.from === tab.current) return;
      switch (m.t) {
        case "hello":
          postState();
          break;
        case "claim":
          // تاب تاني بدأ يشغّل: نقف هنا ونبقى متفرجين
          leader.current = false;
          if (localRef.current.isPlaying) pauseRef.current();
          break;
        case "state": {
          // إحنا شغالين بنفسنا: مش هنعرض تاب تاني
          if (localRef.current.isPlaying && leader.current) break;
          const { t: _t, ...rest } = m;
          void _t;
          setRemote({ ...rest, at: Date.now() });
          break;
        }
        case "bye":
          setRemote((r) => (r?.from === m.from ? null : r));
          break;
        case "cmd": {
          if (m.to !== tab.current) break;
          const a = actionsRef.current;
          if (m.cmd === "toggle") a.toggle();
          else if (m.cmd === "next") a.next();
          else if (m.cmd === "prev") a.prev();
          else if (m.cmd === "seek") a.seek(m.arg);
          else if (m.cmd === "skip") a.skip(m.arg);
          else if (m.cmd === "playFromQueue") a.playFromQueue(m.arg);
          else if (m.cmd === "removeFromQueue") a.removeFromQueue(m.arg);
          else if (m.cmd === "setRate") a.setRate(m.arg);
          else if (m.cmd === "moveInQueue") a.moveInQueue(m.arg[0], m.arg[1]);
          // الرد بسرعة بالحالة الجديدة (بعد ما الـ state يتحدّث)
          window.setTimeout(postState, 150);
          break;
        }
      }
    };
    // تاب جديد: نسأل لو فيه حاجة شغالة
    post({ t: "hello", from: tab.current });
    const bye = () => {
      if (leader.current) post({ t: "bye", from: tab.current });
    };
    window.addEventListener("pagehide", bye);
    return () => {
      bye();
      window.removeEventListener("pagehide", bye);
      c.close();
      chan.current = null;
    };
  }, [post, postState]);

  // التشغيل بدأ هنا: إحنا القائد، وأي تاب تاني يقف
  useEffect(() => {
    if (!local.isPlaying) return;
    if (!leader.current) {
      leader.current = true;
      post({ t: "claim", from: tab.current });
    }
    setRemote(null);
  }, [local.isPlaying, post]);

  // القائد بيبعت حالته: فورًا مع أي تغيير، وبعدها كل ثانية وهو شغال (كل ٤ وهو واقف)
  const { current: cur, queue: q, index: idx, isPlaying: playing, duration: dur, rate: rt, radio: rd } = local;
  useEffect(() => {
    if (!leader.current || !cur) return;
    postState();
    const id = window.setInterval(postState, playing ? 1000 : 4000);
    return () => window.clearInterval(id);
  }, [cur, q, idx, playing, dur, rt, rd, postState]);

  // المتفرج: لو القائد سكت فترة، نعتبره اتقفل
  useEffect(() => {
    if (!remote) return;
    const id = window.setInterval(() => {
      setRemote((r) => (r && Date.now() - r.at > STALE_MS ? null : r));
    }, 3000);
    return () => window.clearInterval(id);
  }, [remote]);

  const send = useCallback(
    (c: Cmd) => {
      if (!remote) return;
      post({ t: "cmd", from: tab.current, to: remote.from, ...c } as Msg);
    },
    [remote, post],
  );

  return { remote, send };
}
