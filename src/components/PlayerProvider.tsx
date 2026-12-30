"use client";

import { useL } from "@/lib/i18n/client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Recording } from "@/types";

import { markSurahListened } from "@/lib/useKhatma";
import { getProgressTime, saveProgress } from "@/lib/useProgress";
import { addListened } from "@/lib/useHistory";
import { playbackUrl } from "@/lib/offline";
import { mediaFailed, mediaUrl, onPrimary, toFallback } from "@/lib/media";
import { usePlayerSync } from "@/lib/playerSync";
import { track } from "@/lib/stats/track";
import { markRadioSeen } from "@/lib/useRadioSeen";
import { useListenHeat } from "@/lib/heat";
const STORAGE_KEY = "yd-player-v1";
/** مواعيد إعادة المحاولة لو التحميل وقع (بالملّي ثانية): حوالي دقيقتين في المجموع */
/** علامة في الـ sessionStorage: الصوت كان شغّال لحظة ما الصفحة اتقفلت (عشان نكمّل بعد إعادة التحميل) */
const RESUME_KEY = "yd-resume-play";
/** العلامة صالحة قد إيه: إعادة تحميل الصفحة بتاخد ثواني، ومش عايزين نشغّل لوحدنا لو رجع بعد مدة */
const RESUME_MS = 20_000;
const RETRY_DELAYS = [1500, 3000, 6000, 10_000, 20_000, 30_000, 45_000];
/** @deprecated السرعة اتشالت من الواجهة */
export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

interface PlayerContextValue {
  current: Recording | null;
  queue: Recording[];
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  rate: number;
  error: string | null;
  /** بعد خطأ تحميل: نحمّل الملف تاني ونكمّل من نفس الثانية */
  retry: () => void;
  playQueue: (items: Recording[], startIndex: number, startAt?: number) => void;
  /** مكان التلاوة الحالية في قايمة الاستماع */
  queueIndex: number;
  /** تشغيل تلاوة من قايمة الاستماع بمكانها */
  playFromQueue: (i: number) => void;
  /** تغيير ترتيب قايمة الاستماع (التلاوات الجاية بس، الحالية مبتتحركش) */
  moveInQueue: (from: number, to: number) => void;
  /** شيل تلاوة جاية من قايمة الاستماع */
  removeFromQueue: (i: number) => void;
  /** «شغّلها بعد اللي شغّال»: تدخل قايمة الاستماع بعد الحالية على طول (ولو مفيش حاجة شغالة بتشتغل) */
  playNext: (r: Recording) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (sec: number) => void;
  skip: (deltaSec: number) => void;
  setRate: (rate: number) => void;
  /** تكرار التلاوة الحالية: ٠ = من غير تكرار، رقم = عدد مرات التشغيل كلها، Infinity = بلا حد */
  repeat: number;
  /** مرات التكرار الباقية بعد المرة الحالية */
  repeatLeft: number;
  setRepeat: (times: number) => void;
  volume: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  sleep: SleepTimer;
  setSleepTimer: (value: number | "end" | null) => void;
  /** الإذاعة: اسم القناة الشغّالة، أو null لو التشغيل عادي */
  radio: string | null;
  /** تشغيل الإذاعة: تلاوات عشوائية من المجموعة دي ورا بعض من غير توقف */
  startRadio: (pool: Recording[], channel: string) => void;
  /** التلاوة اللي ظاهرة شغالة في تاب تاني من الموقع، والتحكم هنا بيتبعت لها */
  elsewhere: boolean;
}

/** خلط عشوائي (Fisher–Yates) */
function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * قايمة جديدة: أي تشغيل من برّه القايمة (صفحة، بحث، الإذاعة) بيبدأ قايمة من الأول.
 * التلاوة اللي اتداس عليها أول واحدة، وبعدها اللي بعدها بس؛ اللي قبلها مبتدخلش «اتسمع» لإنها ما اتسمعتش.
 * و«اتسمع» بيتملى بعد كده من اللي بيخلص وإنت بتسمع.
 */
function freshQueue(items: Recording[], startIndex: number) {
  return { queue: items.slice(startIndex), index: 0 };
}

/** دفعة تلاوات جديدة للإذاعة، من غير ما تتكرر تلاوة اتسمعت قريب */
function radioBatch(pool: Recording[], recent: Recording[], size = 12): Recording[] {
  const avoid = new Set(recent.slice(-Math.min(recent.length, Math.floor(pool.length / 2))).map((r) => r.id));
  const fresh = shuffled(pool.filter((r) => !avoid.has(r.id)));
  return (fresh.length ? fresh : shuffled(pool)).slice(0, size);
}

/** تايمر الإيقاف: بعد عدد دقايق، أو مع نهاية التلاوة الحالية */
/** مؤقت النوم: الصوت بيوطّى في آخر دقيقة */
const SLEEP_FADE_MS = 60_000;

export type SleepTimer = { kind: "minutes"; until: number } | { kind: "end" } | null;

// ---------- مشغّل يوتيوب (IFrame Player API) ----------
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  cueVideoById(o: { videoId: string; startSeconds?: number }): void;
}
interface YTPlayerOptions {
  width: string;
  height: string;
  videoId: string;
  playerVars: Record<string, number>;
  events: { onReady: () => void; onStateChange: (e: { data: number }) => void };
}
declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, opts: YTPlayerOptions) => YTPlayer };
    onYouTubeIframeAPIReady?: () => void;
  }
}
const YT_PLAYING = 1;
const YT_BUFFERING = 3;
const YT_ENDED = 0;

let ytApi: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  ytApi ??= new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return ytApi;
}

/** واجهة موحّدة للتحكم، سواء الصوت أو يوتيوب */
interface Media {
  play(): void;
  pause(): void;
  paused(): boolean;
  time(): number;
  duration(): number;
  seek(sec: number): void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

/** خيارات تايمر الإيقاف: بيستخدمها الشريط الصغير والمشغّل الكبير */
export const SLEEP_OPTIONS: { value: number | "end"; label: string }[] = [
  { value: 15, label: "بعد ١٥ دقيقة" },
  { value: 30, label: "بعد ٣٠ دقيقة" },
  { value: 45, label: "بعد ٤٥ دقيقة" },
  { value: 60, label: "بعد ساعة" },
  { value: "end", label: "مع نهاية التلاوة" },
];

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside <PlayerProvider>");
  return ctx;
}

interface Saved {
  queue: Recording[];
  index: number;
  time: number;
  rate: number;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { t, recTitle, recSubtitle } = useL();
  const audioRef = useRef<HTMLAudioElement>(null);
  const ytMountRef = useRef<HTMLDivElement>(null);
  const ytRef = useRef<YTPlayer | null>(null);
  const [queue, setQueue] = useState<Recording[]>([]);
  const [index, setIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRateState] = useState(1);
  const [repeat, setRepeatState] = useState(0);
  const [repeatLeft, setRepeatLeftState] = useState(0);
  const repeatLeftRef = useRef(0);
  const setLeft = useCallback((n: number) => {
    repeatLeftRef.current = n;
    setRepeatLeftState(n);
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  // للتوطية في آخر مؤقت النوم: نرجّع الصوت لقيمته بعدها
  const volumeRef = useRef(1);
  volumeRef.current = volume;
  const [sleep, setSleep] = useState<SleepTimer>(null);
  const [radio, setRadio] = useState<string | null>(null);
  const radioPool = useRef<Recording[]>([]);
  const radioRef = useRef<string | null>(null);
  radioRef.current = radio;
  /** مكان البداية: الإذاعة بتبدأ كل تلاوة من أولها، والتشغيل العادي بيكمّل من آخر مكان */
  const startOf = (r: Recording) => (r.clip ? r.clip.start : radioRef.current ? 0 : getProgressTime(r.id));
  const resumeAt = useRef<number | null>(null);
  const autoplay = useRef(false);
  /** محاولات إعادة التحميل لو الاتصال قطع في نص التلاوة */
  const retriesRef = useRef(0);

  const current = index >= 0 ? queue[index] ?? null : null;
  /** المستمع عايز الصوت يشتغل؟ (بيتلغي لما هو يوقّف بنفسه أو التايمر يوقّف) — للمراقبة تحت */
  const wantPlayRef = useRef(false);
  const currentIdRef = useRef<string | undefined>(undefined);
  currentIdRef.current = current?.id;

  // الإحصائيات: تشغيل واحد لكل تسجيل في الزيارة (الإيقاف والاستكمال مش بيتحسبوا تاني)
  const playedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!isPlaying || !current || playedRef.current.has(current.id)) return;
    playedRef.current.add(current.id);
    track({ type: "play", id: current.id, title: current.title });
  }, [isPlaying, current]);
  const isYouTube = Boolean(current?.youtubeId);
  // «الأكتر سماعًا»: الحتت اللي بتتسمع من التلاوة بتتبعت مجمّعة للإحصائيات (lib/heat)
  useListenHeat(audioRef, current && !current.youtubeId ? current.id : undefined);
  // لوحة الفيديو: مقفولة يعني الفيديو واقف (يوتيوب مش بيسمح بتشغيل فيديو مستخبي)
  const [videoClosed, setVideoClosed] = useState(true);
  const videoOpen = isYouTube && !videoClosed;

  const media = useCallback((): Media | null => {
    if (current?.youtubeId) {
      const p = ytRef.current;
      if (!p) return null;
      return {
        play: () => {
          setVideoClosed(false);
          p.playVideo();
        },
        pause: () => p.pauseVideo(),
        paused: () => ![YT_PLAYING, YT_BUFFERING].includes(p.getPlayerState()),
        time: () => p.getCurrentTime(),
        duration: () => p.getDuration(),
        seek: (s) => p.seekTo(s, true),
      };
    }
    const a = audioRef.current;
    if (!a || !current?.audioUrl) return null;
    return {
      play: () => {
        wantPlayRef.current = true;
        // الملف ما اتحمّلش قبل كده (النت كان قاطع لحظة التحميل): المتصفح مش بيحاول تاني لوحده،
        // فبنحمّله من جديد ونكمّل من نفس المكان، بدل ما زرار التشغيل ميعملش حاجة لحد ما الصفحة تتعمل refresh
        if (a.error || a.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
          setError(null);
          setIsLoading(true);
          retriesRef.current = 0;
          resumeAt.current = a.currentTime || lastProgress.current.time || resumeAt.current;
          a.load();
        }
        void a.play().catch(() => setIsPlaying(false));
      },
      pause: () => a.pause(),
      paused: () => a.paused,
      time: () => a.currentTime,
      duration: () => a.duration || 0,
      seek: (s) => {
        a.currentTime = s;
      },
    };
  }, [current]);

  // استرجاع آخر تلاوة ووقتها (من غير تشغيل تلقائي)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Saved;
      if (!Array.isArray(saved.queue) || !saved.queue[saved.index]) return;
      setQueue(saved.queue);
      setIndex(saved.index);
      // السرعة اتشالت من المشغّل (مش مناسبة للقرآن): أي سرعة قديمة محفوظة بترجع ١×
      setRateState(1);
      resumeAt.current = saved.time || 0;
      // الصفحة اتحمّلت من جديد والتلاوة كانت شغّالة (تحديث للموقع خلّى التنقل يعيد تحميل الصفحة):
      // نكمّل التشغيل من نفس الثانية بدل ما الصوت يقف
      const resume = sessionStorage.getItem(RESUME_KEY);
      sessionStorage.removeItem(RESUME_KEY);
      if (resume && Date.now() - Number(resume) < RESUME_MS) autoplay.current = true;
    } catch {
      /* تخزين تالف أو غير متاح — نبدأ من الصفر */
    }
  }, []);

  // «السجل»: التلاوة بتتسجل لما تتسمع فعلًا (عدّاد ثواني التشغيل الحقيقي، مش مكان المؤشر)،
  // ٣٠ ثانية، أو نصها لو أقصر من دقيقة. مرة واحدة لكل تشغيل للتلاوة.
  const heardRef = useRef<{ id: string | null; sec: number; done: boolean }>({ id: null, sec: 0, done: false });
  useEffect(() => {
    if (!current || !isPlaying || isLoading) return;
    const id = setInterval(() => {
      const h = heardRef.current;
      if (h.id !== current.id) heardRef.current = { id: current.id, sec: 0, done: false };
      const now = heardRef.current;
      if (now.done) return;
      now.sec += 1;
      const len = current.clip?.end ? current.clip.end - current.clip.start : current.durationSec || duration || 0;
      const need = len > 0 && len < 60 ? Math.max(3, len / 2) : 30;
      if (now.sec >= need) {
        now.done = true;
        addListened(current);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [current, isPlaying, isLoading, duration]);

  // حفظ التقدّم: كل ٥ ثواني وهو شغّال، وعلطول لما الصفحة تستخبى أو تتقفل.
  // (قبل كده الحفظ كان بيستنى الوقت يثبت، فوهو شغّال مكانش بيتحفظ خالص، ولو المتصفح قفل الصفحة الوقت كان بيضيع)
  const saveRef = useRef<() => void>(() => {});
  saveRef.current = () => {
    if (!current) return;
    const a = audioRef.current;
    const time = !current.youtubeId && a && a.currentSrc ? a.currentTime : currentTime;
    const dur = !current.youtubeId && a && Number.isFinite(a.duration) ? a.duration : duration;
    try {
      const data: Saved = { queue, index, time, rate };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      // مكان كل تلاوة لوحدها، عشان "أكمل الاستماع"
      if (!radio) saveProgress(current, time, dur);
    } catch {
      /* تجاهل */
    }
  };
  useEffect(() => {
    const t = window.setTimeout(() => saveRef.current(), 800);
    return () => window.clearTimeout(t);
  }, [queue, index, rate, current?.id, radio, isPlaying]);
  useEffect(() => {
    if (!isPlaying) return;
    const t = window.setInterval(() => saveRef.current(), 5000);
    return () => window.clearInterval(t);
  }, [isPlaying]);
  useEffect(() => {
    const save = () => saveRef.current();
    const onVis = () => {
      if (document.visibilityState === "hidden") save();
      // رجعنا للصفحة: الوقت اللي على الشاشة يلحق الصوت (كان متوقف عن التحديث وهي مستخبية)
      else if (audioRef.current?.currentSrc) setCurrentTime(audioRef.current.currentTime);
    };
    // الصفحة بتتقفل أو بتتحمّل من جديد والصوت شغّال: علامة للصفحة الجاية في نفس التاب تكمّل التشغيل
    const onHide = () => {
      save();
      const a = audioRef.current;
      try {
        if (a && !a.paused && a.currentSrc) sessionStorage.setItem(RESUME_KEY, String(Date.now()));
      } catch {
        /* تجاهل */
      }
    };
    // الصفحة رجعت زي ما هي من الكاش بتاع زرار الرجوع (من غير إعادة تحميل): العلامة ملهاش لازمة
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      try {
        sessionStorage.removeItem(RESUME_KEY);
      } catch {
        /* تجاهل */
      }
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  // نهاية التسجيل (مشتركة بين الصوت ويوتيوب). في ref عشان يوتيوب يشوف آخر نسخة منها
  const next = useCallback(() => {
    if (index + 1 >= queue.length) return;
    autoplay.current = true;
    resumeAt.current = startOf(queue[index + 1]);
    setIndex(index + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, queue]);

  // الإذاعة: قبل ما القايمة تخلص بنزوّد دفعة تلاوات جديدة، فالتشغيل مبيقفش أبدًا
  useEffect(() => {
    if (!radio || !radioPool.current.length || index < queue.length - 3) return;
    setQueue((q) => [...q, ...radioBatch(radioPool.current, q)]);
  }, [radio, index, queue.length]);
  const handleEnded = () => {
    // مقطع من الورد خلص: الكارت بيسمع الحدث ده ويعلّم الورد
    if (current?.clip?.tag) window.dispatchEvent(new CustomEvent("yd-clip-ended", { detail: current.clip.tag }));
    // تلاوة اتسمعت لآخرها (مش الإذاعة): أحسن وقت نسأل فيه عن الإشعارات
    else if (current && !radio) window.dispatchEvent(new CustomEvent("yd-rec-ended", { detail: current.id }));
    // تايمر "نهاية التلاوة": نقف هنا ومنكمّلش على اللي بعدها
    if (sleep?.kind === "end") {
      wantPlayRef.current = false;
      setSleep(null);
      setIsPlaying(false);
    } else if (repeatLeftRef.current > 0) {
      // التكرار: نرجع لأول التلاوة ونشغّلها تاني
      if (repeatLeftRef.current !== Infinity) setLeft(repeatLeftRef.current - 1);
      const m = media();
      if (m) {
        const from = current?.clip?.start ?? 0;
        clipEndedRef.current = false;
        m.seek(from);
        m.play();
        setCurrentTime(from);
      }
    } else if (index < queue.length - 1) next();
    else setIsPlaying(false);
  };
  const endedRef = useRef(handleEnded);
  endedRef.current = handleEnded;
  // عشان نهاية المقطع متتنادىش أكتر من مرة قبل ما اللي بعده يحمّل
  const clipEndedRef = useRef(false);
  useEffect(() => {
    clipEndedRef.current = false;
  }, [current]);

  // تلاوة جديدة: التكرار بيتلغي (كان للتلاوة اللي قبلها)
  useEffect(() => {
    setRepeatState(0);
    setLeft(0);
  }, [current?.id, setLeft]);

  // تحميل التسجيل لما يتغيّر
  useEffect(() => {
    const audio = audioRef.current;
    if (!current) return;
    setError(null);
    const start = resumeAt.current ?? 0;
    setCurrentTime(start);
    setDuration(current.durationSec ?? 0);

    // ---- يوتيوب ----
    if (current.youtubeId) {
      // اللوحة تفتح لما المستخدم يشغّل، ومش لما الصفحة تسترجع آخر تلاوة
      setVideoClosed(!autoplay.current);
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      const videoId = current.youtubeId;
      let cancelled = false;
      setIsLoading(true);
      loadYouTubeApi().then(() => {
        if (cancelled || !window.YT || !ytMountRef.current) return;
        resumeAt.current = null;
        if (ytRef.current) {
          const opts = { videoId, startSeconds: start };
          if (autoplay.current) ytRef.current.loadVideoById(opts);
          else ytRef.current.cueVideoById(opts);
          return;
        }
        ytRef.current = new window.YT.Player(ytMountRef.current, {
          width: "100%",
          height: "100%",
          videoId,
          playerVars: { autoplay: autoplay.current ? 1 : 0, start: Math.floor(start), playsinline: 1, rel: 0 },
          events: {
            onReady: () => setIsLoading(false),
            onStateChange: (e) => {
              if (e.data === YT_PLAYING) {
                setIsPlaying(true);
                setIsLoading(false);
              } else if (e.data === YT_BUFFERING) setIsLoading(true);
              else if (e.data === YT_ENDED) endedRef.current();
              else setIsPlaying(false);
            },
          },
        });
      });
      return () => {
        cancelled = true;
      };
    }

    // ---- صوت ----
    ytRef.current?.stopVideo();
    if (!audio) return;
    if (!current.audioUrl) {
      audio.removeAttribute("src");
      audio.load();
      setIsPlaying(false);
      setError(t("التسجيل ده لسه مش متاح."));
      return;
    }
    retriesRef.current = 0;
    audio.src = playbackUrl(mediaUrl(current.audioUrl));
    audio.playbackRate = rate;
    if (autoplay.current) {
      audio.play().catch(() => setIsPlaying(false));
    }
    // الدومين الأساسي ممكن ميردّش خالص (DNS بعض النتات): لو مفيش أي حاجة اتحملت في ١٠ ثواني نجرّب الاحتياطي
    const src = audio.src;
    const slow = window.setTimeout(() => {
      if (audio.src === src && audio.readyState === 0 && wantPlayRef.current) toBackupRef.current();
    }, 10_000);
    return () => window.clearTimeout(slow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  // متابعة الختمة: السورة بتتحسب لما المستمع يوصل لـ ٩٠٪ منها.
  // يوتيوب من هنا؛ الصوت من onTimeUpdate تحت (عشان يشتغل حتى والشاشة مقفولة)
  useEffect(() => {
    if (isYouTube && current?.category === "mushaf" && current.surah && duration > 0 && currentTime / duration >= 0.9) {
      markSurahListened(current.surah);
    }
  }, [isYouTube, current, currentTime, duration]);

  // يوتيوب مش بيبعت تحديث للوقت فبنسأله كل نص ثانية وهو شغّال
  useEffect(() => {
    if (!isYouTube || !isPlaying) return;
    const t = window.setInterval(() => {
      const p = ytRef.current;
      if (!p) return;
      setCurrentTime(p.getCurrentTime());
      const d = p.getDuration();
      if (d) setDuration(d);
    }, 500);
    return () => window.clearInterval(t);
  }, [isYouTube, isPlaying]);

  // السرعة والصوت للاتنين
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
    ytRef.current?.setPlaybackRate(rate);
  }, [rate, isLoading]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
      audio.muted = muted;
    }
    const p = ytRef.current;
    if (p) {
      p.setVolume(Math.round(volume * 100));
      if (muted) p.mute();
      else p.unMute();
    }
  }, [volume, muted, isLoading]);

  /** startAt: ثانية معيّنة (رابط مشاركة أو آية). من غيرها بنكمّل من آخر مكان وقف عنده */
  const playQueue = useCallback((items: Recording[], startIndex: number, startAt?: number) => {
    const target = items[startIndex];
    if (!target) return;
    // أي تشغيل عادي بيقفل الإذاعة
    radioRef.current = null;
    setRadio(null);
    // نفس التسجيل؟ يبقى toggle
    const m = media();
    const sameClip = (target.clip?.tag ?? "") === (current?.clip?.tag ?? "");
    if (current && target.id === current.id && m) {
      if (sameClip) {
        if (m.paused()) m.play();
        else {
          wantPlayRef.current = false;
          m.pause();
        }
        return;
      }
      // نفس الملف بس مقطع تاني (الورد): مفيش تحميل جديد، فبنقفز للبداية بإيدينا
      const h = freshQueue(items, startIndex);
      setQueue(h.queue);
      setIndex(h.index);
      m.seek(startAt ?? target.clip?.start ?? 0);
      m.play();
      return;
    }
    autoplay.current = true;
    resumeAt.current = startAt ?? (target.clip ? target.clip.start : getProgressTime(target.id));
    const h = freshQueue(items, startIndex);
    setQueue(h.queue);
    setIndex(h.index);
  }, [current, media]);

  const playFromQueue = useCallback((i: number) => {
    if (i === index || !queue[i]) return;
    autoplay.current = true;
    resumeAt.current = startOf(queue[i]);
    setIndex(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, queue]);

  const startRadio = useCallback((pool: Recording[], channel: string) => {
    const playable = pool.filter((r) => r.audioUrl && !r.youtubeId && !r.clip);
    if (!playable.length) return;
    radioPool.current = playable;
    radioRef.current = channel;
    markRadioSeen();
    setRadio(channel);
    autoplay.current = true;
    resumeAt.current = 0;
    const batch = radioBatch(playable, []);
    // أول تلاوة لازم تختلف عن الشغّالة دلوقتي، وإلا مش هتتحمّل من جديد
    if (batch.length > 1 && batch[0].id === currentIdRef.current) batch.push(batch.shift()!);
    // الإذاعة قايمة جديدة هي كمان، واللي بتشغّله بيدخل «اتسمع» طول ما هي شغالة
    const h = freshQueue(batch, 0);
    setQueue(h.queue);
    setIndex(h.index);
  }, []);

  const moveInQueue = useCallback((from: number, to: number) => {
    // اللي فات والحالية ثابتين: الترتيب بيتغيّر في الجاي بس، فمكان الحالية مبيتغيّرش
    if (from === to || from <= index || to <= index) return;
    setQueue((q) => {
      if (!q[from] || to >= q.length) return q;
      const nq = [...q];
      const [item] = nq.splice(from, 1);
      nq.splice(to, 0, item);
      return nq;
    });
  }, [index]);

  const removeFromQueue = useCallback((i: number) => {
    if (i <= index) return;
    setQueue((q) => q.filter((_, k) => k !== i));
  }, [index]);

  const playNext = useCallback((r: Recording) => {
    if (!current) return playQueue([r], 0);
    if (r.id === current.id) return;
    setQueue((q) => {
      // لو كانت جاية في القايمة بتتنقل لأول الجاي بدل ما تتكرر
      const nq = q.filter((x, k) => k <= index || x.id !== r.id);
      nq.splice(index + 1, 0, r);
      return nq;
    });
  }, [current, index, playQueue]);

  const toggle = useCallback(() => {
    const m = media();
    if (!m) return;
    autoplay.current = true;
    if (m.paused()) m.play();
    else {
      wantPlayRef.current = false;
      m.pause();
    }
  }, [media]);

  const prev = useCallback(() => {
    const m = media();
    // زي أي مشغّل: لو عدّى ٥ ثواني، "السابق" بيرجع لأول التسجيل
    if (m && m.time() > 5) {
      m.seek(0);
      setCurrentTime(0);
      return;
    }
    if (index <= 0) return;
    autoplay.current = true;
    resumeAt.current = startOf(queue[index - 1]);
    setIndex(index - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media, index, queue]);

  const seek = useCallback((sec: number) => {
    const m = media();
    if (!m || !Number.isFinite(sec)) return;
    const s = Math.max(0, Math.min(sec, m.duration() || sec));
    m.seek(s);
    setCurrentTime(s);
  }, [media]);

  const skip = useCallback((delta: number) => {
    const m = media();
    if (m) seek(m.time() + delta);
  }, [media, seek]);

  const setRate = useCallback((r: number) => setRateState(r), []);
  const setRepeat = useCallback((times: number) => {
    setRepeatState(times);
    setLeft(times === Infinity ? Infinity : Math.max(0, times - 1));
  }, [setLeft]);

  /** إغلاق لوحة الفيديو = إيقاف التلاوة */
  const closeVideo = useCallback(() => {
    ytRef.current?.pauseVideo();
    setVideoClosed(true);
  }, []);

  // احتياط: لو الفيديو اشتغل واللوحة مقفولة، نوقّفه
  useEffect(() => {
    if (isYouTube && videoClosed && isPlaying) ytRef.current?.pauseVideo();
  }, [isYouTube, videoClosed, isPlaying]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(Math.max(0, Math.min(1, v)));
    if (v > 0) setMuted(false);
  }, []);
  const toggleMute = useCallback(() => setMuted((m) => !m), []);

  // تايمر الإيقاف بالدقايق
  const setSleepTimer = useCallback((value: number | "end" | null) => {
    if (value === null) setSleep(null);
    else if (value === "end") setSleep({ kind: "end" });
    else setSleep({ kind: "minutes", until: Date.now() + value * 60_000 });
  }, []);

  // آخر دقيقة: الصوت بيوطّى شوية بشوية لحد ما يقف (عشان النايم ميصحاش على وقفة مفاجئة)
  useEffect(() => {
    if (sleep?.kind !== "minutes") return;
    const el = audioRef.current;
    let fade = 0;
    const startFade = window.setTimeout(() => {
      const audio = audioRef.current;
      const from = audio ? audio.volume : 1;
      const t0 = Date.now();
      const span = Math.min(SLEEP_FADE_MS, Math.max(1, sleep.until - t0));
      fade = window.setInterval(() => {
        const k = Math.max(0, 1 - (Date.now() - t0) / span);
        if (audioRef.current) audioRef.current.volume = from * k;
      }, 250);
    }, Math.max(0, sleep.until - Date.now() - SLEEP_FADE_MS));
    const t = window.setTimeout(() => {
      window.clearInterval(fade);
      wantPlayRef.current = false;
      audioRef.current?.pause();
      ytRef.current?.pauseVideo();
      // الصوت يرجع زي ما كان للمرة الجاية
      if (audioRef.current) audioRef.current.volume = volumeRef.current;
      setSleep(null);
    }, Math.max(0, sleep.until - Date.now()));
    return () => {
      window.clearTimeout(startFade);
      window.clearTimeout(t);
      window.clearInterval(fade);
      // المؤقت اتلغى أو اتغيّر وسط التوطية: الصوت يرجع
      if (el) el.volume = volumeRef.current;
    };
  }, [sleep]);

  // التحكم من شاشة القفل وسماعات البلوتوث (للصوت؛ يوتيوب له تحكمه الخاص)
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: recTitle(current),
      artist: t("الشيخ ياسر الدوسري"),
      album: recSubtitle(current) ?? "",
    });
    const ms = navigator.mediaSession;
    ms.setActionHandler("play", toggle);
    ms.setActionHandler("pause", toggle);
    ms.setActionHandler("nexttrack", index < queue.length - 1 ? next : null);
    ms.setActionHandler("previoustrack", prev);
    ms.setActionHandler("seekbackward", () => skip(-10));
    ms.setActionHandler("seekforward", () => skip(10));
  }, [current, toggle, next, prev, skip, index, queue.length, recTitle, recSubtitle, t]);

  // ---- لو الصوت قطع لوحده ----
  const lastProgress = useRef({ time: 0, at: 0 });
  const recoverTimer = useRef<number | undefined>(undefined);
  /** نحمّل الملف تاني ونكمّل من نفس الثانية */
  const recover = useCallback((at: number, delay: number) => {
    const a = audioRef.current;
    if (!a) return;
    window.clearTimeout(recoverTimer.current);
    setIsLoading(true);
    setError(null);
    recoverTimer.current = window.setTimeout(() => {
      if (!a.currentSrc && !a.src) return;
      resumeAt.current = at || a.currentTime || lastProgress.current.time || resumeAt.current;
      lastProgress.current = { time: resumeAt.current ?? 0, at: Date.now() };
      a.load();
      if (wantPlayRef.current) a.play().catch(() => setIsPlaying(false));
    }, delay);
  }, []);

  const retry = useCallback(() => {
    retriesRef.current = 0;
    wantPlayRef.current = true;
    autoplay.current = true;
    recover(audioRef.current?.currentTime ?? 0, 0);
  }, [recover]);

  /**
   * الملف على الدومين الأساسي وما اتحمّلش: نجيبه من الرابط الاحتياطي ونكمّل من نفس الثانية.
   * بيرجّع false لو مفيش احتياطي (الملف أصلًا من مكان تاني أو محفوظ من غير نت).
   */
  const toBackup = useCallback((): boolean => {
    const a = audioRef.current;
    if (!a || !navigator.onLine || !onPrimary(a.src)) return false;
    const alt = toFallback(a.src);
    if (!alt) return false;
    mediaFailed();
    resumeAt.current = a.currentTime || resumeAt.current;
    a.src = alt;
    if (wantPlayRef.current) a.play().catch(() => setIsPlaying(false));
    return true;
  }, []);
  const toBackupRef = useRef(toBackup);
  toBackupRef.current = toBackup;

  // النت رجع وإحنا واقفين بسبب انقطاع: نكمّل علطول من غير ما نستنى المحاولة الجاية
  useEffect(() => {
    const onOnline = () => {
      const a = audioRef.current;
      if (a && wantPlayRef.current && !isYouTube && (a.error || a.readyState < 3)) recover(a.currentTime, 300);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [isYouTube, recover]);

  // مراقبة: المستمع عايز يسمع والصوت "شغّال" بس الوقت واقف بقاله ٢٠ ثانية من غير أي خطأ
  // (بيحصل في الموبايل لما النت يقطع ويرجع: المتصفح بيفضل مستني للأبد). نحمّل من نفس المكان
  useEffect(() => {
    if (!current?.audioUrl || current.youtubeId) return;
    const t = window.setInterval(() => {
      const a = audioRef.current;
      if (!a || !wantPlayRef.current || a.ended || a.paused) return;
      const { time, at } = lastProgress.current;
      if (Math.abs(a.currentTime - time) > 0.5) {
        lastProgress.current = { time: a.currentTime, at: Date.now() };
        return;
      }
      if (at && Date.now() - at > 20_000) {
        lastProgress.current = { time: a.currentTime, at: Date.now() };
        recover(a.currentTime, 0);
      }
    }, 5000);
    lastProgress.current = { time: 0, at: Date.now() };
    return () => window.clearInterval(t);
  }, [current?.audioUrl, current?.youtubeId, current?.id, recover]);

  // ---- التابات التانية ----
  const { remote, send } = usePlayerSync({
    local: { current, queue, index, isPlaying, duration, rate, radio },
    actions: { toggle, next, prev, seek, skip, playFromQueue, removeFromQueue, moveInQueue, setRate },
    getTime: () => media()?.time() ?? currentTime,
    pauseLocal: () => {
      const m = media();
      if (m && !m.paused()) {
        wantPlayRef.current = false;
        m.pause();
      }
    },
  });

  const value = useMemo<PlayerContextValue>(() => {
    const base: PlayerContextValue = {
      current, queue, isPlaying, isLoading, currentTime, duration, rate, error, retry,
      playQueue, queueIndex: index, playFromQueue, moveInQueue, removeFromQueue, playNext, toggle, next, prev, seek, skip, setRate, repeat, repeatLeft, setRepeat,
      volume, muted, setVolume, toggleMute, sleep, setSleepTimer, radio, startRadio, elsewhere: false,
    };
    if (!remote) return base;
    // فيه تاب تاني هو اللي شغّال: نعرض اللي فيه، وأزرار التحكم بتتبعت له.
    // التشغيل من برّه (playQueue/startRadio) بيفضل هنا: بيبدأ التشغيل في التاب ده والتاني يقف
    return {
      ...base,
      elsewhere: true,
      current: remote.rec,
      queue: remote.queue,
      queueIndex: remote.index,
      isPlaying: remote.isPlaying,
      isLoading: false,
      error: null,
      currentTime: remote.time,
      duration: remote.duration,
      rate: remote.rate,
      radio: remote.radio,
      toggle: () => send({ cmd: "toggle" }),
      next: () => send({ cmd: "next" }),
      prev: () => send({ cmd: "prev" }),
      seek: (s) => send({ cmd: "seek", arg: s }),
      skip: (d) => send({ cmd: "skip", arg: d }),
      playFromQueue: (i) => send({ cmd: "playFromQueue", arg: i }),
      removeFromQueue: (i) => send({ cmd: "removeFromQueue", arg: i }),
      moveInQueue: (a, b) => send({ cmd: "moveInQueue", arg: [a, b] }),
      setRate: (r) => send({ cmd: "setRate", arg: r }),
    };
  }, [remote, send, radio, startRadio, current, queue, isPlaying, isLoading, currentTime, duration, rate, error, retry, playQueue, index, playFromQueue, moveInQueue, removeFromQueue, playNext, toggle, next, prev, seek, skip, setRate, repeat, repeatLeft, setRepeat, volume, muted, setVolume, toggleMute, sleep, setSleepTimer]);

  return (
    <PlayerContext.Provider value={value}>
      {children}

      {/* لوحة "يُشغَّل الآن" لتسجيلات يوتيوب: الفيديو لازم يفضل ظاهر (٢٠٠px على الأقل) طول ما هو شغّال */}
      <section
        aria-label={t("فيديو التلاوة")}
        aria-hidden={!videoOpen}
        className={
          videoOpen
            ? "glass fixed bottom-[calc(5rem+var(--tabbar))] start-3 z-40 rounded-2xl border border-fg/10 p-1.5 shadow-float md:bottom-[calc(4.25rem+var(--tabbar))] xl:bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:start-6 md:w-[420px] md:rounded-b-none md:rounded-t-3xl md:border-b-0 md:p-0"
            : "pointer-events-none fixed bottom-0 left-0 -z-10 w-[min(420px,100vw)] opacity-0"
        }
      >
        {/* الموبايل: مربع صغير في الركن بأقل مقاس يوتيوب بيسمح بيه، والعنوان موجود أصلًا في المشغّل تحت */}
        <div className="flex items-center justify-end gap-2 md:justify-between md:px-4 md:pb-2 md:pt-3">
          <span className="hidden min-w-0 items-center gap-2 text-xs text-muted md:flex">
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            
            {t("يُشغَّل الآن من يوتيوب")}
          </span>
          <button
            type="button"
            onClick={closeVideo}
            tabIndex={videoOpen ? 0 : -1}
            aria-label={t("إغلاق الفيديو وإيقاف التلاوة")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-fg/10 hover:text-text md:h-10 md:w-10"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {/* يوتيوب بيشترط إن المشغّل ميقلش عن ٢٠٠×٢٠٠، فسايبين هامش بسيط فوقه */}
        <div className="h-[224px] w-[224px] overflow-hidden rounded-xl bg-black md:mx-4 md:aspect-video md:h-auto md:w-auto md:rounded-2xl">
          <div ref={ytMountRef} />
        </div>
        <div className="hidden flex-col gap-0.5 px-4 pb-4 pt-3 md:flex">
          <p className="truncate font-semibold">{current && recTitle(current)}</p>
          {current && recSubtitle(current) && <p className="truncate text-sm text-muted">{recSubtitle(current)}</p>}
        </div>
      </section>

      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={() => {
          wantPlayRef.current = true;
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsLoading(true)}
        onCanPlay={() => setIsLoading(false)}
        onPlaying={() => {
          retriesRef.current = 0;
          setIsLoading(false);
        }}
        onLoadedMetadata={(e) => {
          const a = e.currentTarget;
          if (Number.isFinite(a.duration)) setDuration(a.duration);
          if (resumeAt.current) {
            a.currentTime = resumeAt.current;
            resumeAt.current = null;
          }
        }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          const t = a.currentTime;
          lastProgress.current = { time: t, at: Date.now() };
          // الصفحة مستخبية (الشاشة مقفولة أو تطبيق تاني): مفيش داعي نرسم الموقع كله ٤ مرات في الثانية.
          // ده كان بيصرف بطارية ومعالج، وأندرويد ممكن يقفل الصفحة بسببه فالصوت يقف
          if (document.visibilityState === "visible") setCurrentTime(t);
          if (current?.category === "mushaf" && current.surah && a.duration > 0 && t / a.duration >= 0.9) {
            markSurahListened(current.surah);
          }
          // نهاية المقطع (الورد بالأجزاء): بنعتبره خلص زي نهاية الملف
          const end = current?.clip?.end;
          if (end && t >= end && !clipEndedRef.current) {
            clipEndedRef.current = true;
            endedRef.current();
          }
        }}
        onEnded={() => endedRef.current()}
        onError={(e) => {
          const a = e.currentTarget;
          // النت قطع أو السيرفر وقف في نص التلاوة: بنحمّل تاني ونكمّل من نفس الثانية.
          // بنحاول لحد ~دقيقتين (النت في الموبايل بيقطع ثواني كتير وانت ماشي)، ولو النت رجع بنحاول علطول
          // لو الملف موقعش وهو في أوله (ممكن يكون مش موجود أصلًا) بنحاول مرتين بس، عشان منسيبش الزائر مستني
          // الدومين الأساسي مش واصل: الاحتياطي الأول قبل ما نعيد المحاولة على نفس الرابط
          if (toBackup()) return;
          // التلاوة متحمّلة من غير تشغيل (آخر تلاوة اتسمعت) والتحميل المبدئي فشل: منطلّعش رسالة خطأ،
          // ولما الزائر يدوس تشغيل بنحمّلها من جديد (play فوق)
          if (!wantPlayRef.current && a.currentTime === 0) {
            setIsLoading(false);
            return;
          }
          const maxRetries = a.currentTime > 0 ? RETRY_DELAYS.length : 2;
          if (current?.audioUrl && (a.currentTime > 0 || wantPlayRef.current) && retriesRef.current < maxRetries) {
            recover(a.currentTime, RETRY_DELAYS[retriesRef.current++]);
            return;
          }
          if (current?.audioUrl) {
            setIsLoading(false);
            setIsPlaying(false);
            // من غير نت: التلاوة هتكمّل لوحدها أول ما النت يرجع (onOnline فوق)
            setError(
              navigator.onLine
                ? t("التسجيل مفتحش. اتأكد من النت وجرّب تاني.")
                : t("مفيش إنترنت، والتلاوة دي مش محفوظة على جهازك. هتكمّل لوحدها أول ما النت يرجع."),
            );
          }
        }}
      />
    </PlayerContext.Provider>
  );
}