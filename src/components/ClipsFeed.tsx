"use client";

import { createPortal } from "react-dom";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@/lib/i18n/nav";
import { useFavorites } from "@/lib/useFavorites";
import { addSeenClip, seenClipIds, useHistory } from "@/lib/useHistory";
import { usePlayer } from "./PlayerProvider";
import { HeartIcon } from "./icons";
import { lockScroll } from "@/lib/scrollLock";
import { track } from "@/lib/stats/track";
import { mediaFailed, mediaUrl, onPrimary, useMediaFallback } from "@/lib/media";
import { INSTAGRAM, shareUrl } from "@/lib/site";
import { FollowCard, useFollowCard } from "./ClipsFollowCard";

export interface FeedClip {
  id: string;
  title: string;
  description?: string;
  video: string;
  poster?: string;
  /** التصنيف (بادج فوق العنوان)، والضغط عليه بيفلتر المقتطفات */
  tag?: string;
  /** التسجيل الكامل اللي المقطع منه */
  full?: { href: string; title: string };
}

/** اسم الموقع المكتوب على المقطع: الدومين من غير www */
const SITE = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").host.replace(/^www\./, "");
  } catch {
    return "yasser-dosari.vercel.app";
  }
})();

/** أقصى وقت لتجهيز ملف الفيديو قبل ما نعتبره فشل (بدل ما الزرار يفضل يلف للأبد) */
const FETCH_TIMEOUT = 60_000;

/**
 * بيجيب ملف الفيديو كـ File (للمشاركة على الحالة والتنزيل)، مع نسبة التحميل ووقت أقصى.
 * onProgress بياخد رقم من 0 لـ 100، أو -1 لو السيرفر مقالش حجم الملف.
 */
async function fetchFile(c: FeedClip, onProgress?: (pct: number) => void): Promise<File> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
  try {
    const res = await fetch(mediaUrl(c.video), { signal: ctrl.signal });
    if (!res.ok) throw new Error("fetch failed");
    const total = Number(res.headers.get("content-length")) || 0;
    let blob: Blob;
    if (res.body && onProgress) {
      const reader = res.body.getReader();
      const parts: BlobPart[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.byteLength;
        onProgress(total ? Math.min(99, Math.round((got / total) * 100)) : -1);
      }
      blob = new Blob(parts, { type: res.headers.get("content-type") || "video/mp4" });
    } else {
      blob = await res.blob();
    }
    const ext = c.video.split(".").pop()?.split("?")[0] || "mp4";
    return new File([blob], `مقتطف-${c.id}.${ext}`, { type: blob.type || "video/mp4" });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * «مقتطفات»: شاشة كاملة بتتقلّب لفوق ولتحت زي الريلز.
 * المقطع اللي قدامك بس هو اللي بيشتغل، وأول ضغطة على الصوت بتفضل لكل المقاطع.
 */
/** خلط عشوائي (Fisher–Yates) */
function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** المقاطع اللي الزائر شافها على الجهاز ده (السجل): اللي ما اتشافش بيظهر الأول */
const readSeen = seenClipIds;
const markSeen = addSeenClip;

/**
 * طريقة التشغيل لما المقطع يخلص (زرار واحد بيلف بين التلاتة، فمفيش تعارض):
 * auto = ينقل للي بعده، repeat = يعيد نفسه، once = يقف.
 */
export type PlayMode = "auto" | "repeat" | "once";
const MODE_KEY = "yd-clips-mode";
/** المفتاح القديم: اللي كان مفعّل «التالي لوحده» يفضل على التلقائي */
const AUTONEXT_KEY = "yd-clips-autonext";
const NEXT_MODE: Record<PlayMode, PlayMode> = { auto: "repeat", repeat: "once", once: "auto" };

function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function ClipsFeed({
  clips: all,
  startId,
  tag,
  tags = [],
  only,
}: {
  clips: FeedClip[];
  startId?: string;
  tag?: string;
  tags?: string[];
  /**
   * جاي من المفضلة (?fav=1) أو من السجل (?from=history): السحب بيعدّي على المقاطع دي بس
   * بنفس ترتيبها، وفوق زرار يرجّعك للصفحة اللي جيت منها
   */
  only?: "fav" | "history";
}) {
  const { t } = useL();
  const favs = useFavorites();
  const hist = useHistory();
  const router = useRouter();
  const source = useMemo(() => {
    if (!only) return all;
    if (only === "fav") {
      if (!favs.ready) return null;
      const saved = new Set(favs.ids);
      const list = all.filter((c) => saved.has(c.id));
      return list.length ? list : all;
    }
    if (!hist.ready) return null;
    // السجل: الأحدث مشاهدة الأول
    const byId = new Map(all.map((c) => [c.id, c]));
    const list = hist.clips.flatMap((h) => byId.get(h.id) ?? []);
    return list.length ? list : all;
    // السجل بيتغيّر وإنت بتتفرج (كل مقطع بيتسجّل)، فبناخده مرة واحدة أول ما يجهز
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, only, favs.ready, favs.ids, hist.ready]);
  /**
   * الترتيب العشوائي بيتعمل هنا في المتصفح، مع كل فتحة للتاب.
   * لو اتعمل في السيرفر بس، الـ Next بيحتفظ بالصفحة في الذاكرة شوية (Router Cache)،
   * فالرجوع للتاب من الهيدر كان بيرجّع نفس الترتيب.
   * لو الرابط فيه مقطع معيّن (مشاركة أو «مقطع اليوم») بيفضل هو الأول، والباقي عشوائي.
   */
  const [clips, setClips] = useState<FeedClip[] | null>(null);
  useEffect(() => {
    if (!source) return;
    const first = source.find((c) => c.id === startId);
    const rest = source.filter((c) => c !== first);
    // من المفضلة أو السجل: بنفس ترتيبهم، من غير خلط
    if (only) return setClips([...(first ? [first] : []), ...rest]);
    const seen = new Set(readSeen());
    // اللي ما اتشافش الأول (عشوائي)، وبعده اللي اتشاف (عشوائي برضه)
    setClips([...(first ? [first] : []), ...shuffle(rest.filter((c) => !seen.has(c.id))), ...shuffle(rest.filter((c) => seen.has(c.id)))]);
    // startId مقصود إنه ميعيدش الخلط: الرابط بيتحدّث وإنت بتقلّب
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  // المقطع اللي بعده مبيبدأش يتحمّل غير لما اللي قدامك يبقى جاهز، عشان ميتقاسموش سرعة النت
  const [activeReady, setActiveReady] = useState(false);
  useEffect(() => setActiveReady(false), [active]);
  const [muted, setMuted] = useState(true);
  const player = usePlayer();
  const [mode, setMode] = useState<PlayMode>("repeat");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if (saved === "auto" || saved === "repeat" || saved === "once") setMode(saved);
      else if (localStorage.getItem(AUTONEXT_KEY) === "1") setMode("auto");
    } catch {
      /* تجاهل */
    }
  }, []);
  const cycleMode = useCallback(() => {
    setMode((m) => {
      const next = NEXT_MODE[m];
      try {
        localStorage.setItem(MODE_KEY, next);
      } catch {
        /* تجاهل */
      }
      return next;
    });
  }, []);

  /** نروح لمقطع معيّن (الأسهم، أو «التالي تلقائي») */
  const go = useCallback((i: number) => {
    const el = box.current?.children[i] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // الكيبورد على الكمبيوتر: ↓/↑ (أو PageDown/PageUp) بين المقاطع، المسافة تشغيل/إيقاف، M للصوت
  useEffect(() => {
    if (!clips) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        go(Math.min(active + 1, clips.length - 1));
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        go(Math.max(active - 1, 0));
      } else if (e.key === " " && tag !== "BUTTON" && tag !== "A") {
        e.preventDefault();
        const vid = box.current?.children[active]?.querySelector("video");
        if (!vid) return;
        if (vid.paused) vid.play().catch(() => {});
        else vid.pause();
      } else if (e.key === "m" || e.key === "M" || e.key === "ن") {
        setMuted((m) => !m);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clips, active, go]);

  // أول ما الصفحة تفتح: لو الرابط فيه مقطع معيّن (?c=...) ننزل عليه
  // المقطع اللي في الرابط بقى أول واحد بعد الخلط، فمفيش داعي ننزل عليه

  // المقطع الظاهر في الشاشة هو "النشط"، والرابط بيتحدّث عشان المشاركة
  useEffect(() => {
    const root = box.current;
    if (!root || !clips) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio > 0.6) {
            const i = Number((e.target as HTMLElement).dataset.index);
            setActive(i);
            const url = new URL(window.location.href);
            url.searchParams.set("c", clips[i].id);
            window.history.replaceState(null, "", url);
          }
        }
      },
      { root, threshold: [0.6] },
    );
    Array.from(root.children).forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [clips]);

  // الصفحة واخدة الشاشة كلها: السكرول بتاع الموقع ورا يتقفل
  useEffect(() => lockScroll(), []);

  // بعد ٤ مقاطع: كارت «تابعنا» (إنستجرام وقناة الواتساب والإشعارات)
  const follow = useFollowCard(active);

  // لو فيه تلاوة شغالة في المشغّل، تقف أول ما مقطع يشتغل بصوت
  const pausePlayer = useCallback(() => {
    if (player.isPlaying) player.toggle();
  }, [player]);

  if (source && !source.length) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <p className="font-display text-3xl font-bold">{t("مقتطفات")}</p>
        <p className="text-muted">{t("المقاطع القصيرة جاية قريب إن شاء الله.")}</p>
        <Link href="/" className="mt-2 min-h-11 rounded-full bg-accent px-6 py-2.5 font-semibold text-accent-ink">
          
          {t("الرئيسية")}
        </Link>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[45] bg-[#0E1F19] font-sans text-[#F6F1E6]">
      {/* شريط فوق (زي التصميم): التصنيفات على اليمين («الكل» + الأكتر استخدامًا)، وكتم الصوت على الشمال */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-[#0A1612]/60 to-transparent px-4 pb-8 pt-[calc(0.875rem+env(safe-area-inset-top))]">
        {only ? (
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push(only === "fav" ? "/favorites" : "/history"))}
            className="clip-glass pointer-events-auto flex h-[40px] items-center gap-1.5 rounded-full pe-4 ps-3 text-[13px] font-bold"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
            {t(only === "fav" ? "المفضلة" : "السجل")}
          </button>
        ) : (
        <nav aria-label={t("تصنيفات المقتطفات")} className="clip-glass pointer-events-auto flex min-w-0 overflow-x-auto rounded-full p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[null, ...tags].map((x) => {
            const on = (x ?? undefined) === tag;
            return (
              <Link
                key={x ?? "all"}
                href={x ? `/clips?tag=${encodeURIComponent(x)}` : "/clips"}
                aria-current={on ? "page" : undefined}
                className={`flex h-[34px] flex-none items-center whitespace-nowrap rounded-full px-3.5 text-[13px] ${on ? "bg-[#F4EEE1]/95 font-bold text-[#0F2A21]" : "font-semibold text-[#F4EEE1]/85"}`}
              >
                {x ?? t("الكل")}
              </Link>
            );
          })}
        </nav>
        )}
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? t("تشغيل الصوت") : t("كتم الصوت")}
          className="clip-glass pointer-events-auto flex h-11 w-11 flex-none items-center justify-center rounded-full"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
            {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />}
          </svg>
        </button>
      </div>

      {/* لحد ما الترتيب يتخلط (لحظة): شاشة سودا بدل ما يظهر الترتيب القديم ويتبدّل */}
      <div ref={box} className="h-[100dvh] snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {clips?.map((c, i) => (
          <ClipSlide
            key={c.id}
            clip={c}
            index={i}
            active={i === active}
            near={Math.abs(i - active) <= 1}
            showPoster={Math.abs(i - active) <= 3}
            preload={i === active ? "auto" : i === active + 1 && activeReady ? "auto" : "metadata"}
            onReady={i === active ? () => setActiveReady(true) : undefined}
            muted={muted}
            onUnmute={() => setMuted(false)}
            onPlaySound={pausePlayer}
            mode={mode}
            onCycleMode={cycleMode}
            onEnded={() => go(i + 1)}
          />
        ))}
      </div>
      {follow.open && <FollowCard onClose={follow.close} />}
    </div>
  );
}

function ClipSlide({
  clip,
  index,
  active,
  near,
  showPoster,
  preload,
  onReady,
  muted,
  onUnmute,
  onPlaySound,
  mode,
  onCycleMode,
  onEnded,
}: {
  clip: FeedClip;
  index: number;
  active: boolean;
  near: boolean;
  /** صورة الغلاف بتتحمّل للمقاطع القريبة بس (مش كل المقاطع مرة واحدة، فالفيديو ياخد سرعة النت كلها) */
  showPoster: boolean;
  preload: "auto" | "metadata";
  onReady?: () => void;
  muted: boolean;
  onUnmute: () => void;
  onPlaySound: () => void;
  mode: PlayMode;
  onCycleMode: () => void;
  onEnded: () => void;
}) {
  const { t, en } = useL();
  const v = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState<"share" | "download" | null>(null);
  // نسبة تجهيز الملف للمشاركة/التحميل (-1 = شغال بس الحجم مش معروف)
  const [pct, setPct] = useState<number | null>(null);
  // المقطع بيحمّل (النت بطيء): نوضّح إنه شغال بدل شاشة واقفة
  const [buffering, setBuffering] = useState(false);
  /**
   * المتصفح مبيسمحش بفتح قايمة المشاركة غير بعد ضغطة "طازة". لو تجهيز الملف خد وقت،
   * الضغطة الأصلية بتنتهي والمشاركة بتترفض من غير أي رسالة (ده اللي كان بيخلي الزرار ميعملش حاجة).
   * فبنحتفظ بالملف ونطلب ضغطة تانية: «جاهز، اضغط للمشاركة».
   */
  const [ready, setReady] = useState<"file" | "link" | null>(null);
  const fileRef = useRef<File | null>(null);
  const [note, setNote] = useState("");
  const [more, setMore] = useState(false);
  // قلب الضغطتين: بيظهر مكان الصباع، والـ key بيخلّي كل ضغطتين يعملوا قلب جديد
  const [heart, setHeart] = useState<{ x: number; y: number; key: number } | null>(null);
  const fav = useFavorites();
  const favKey = clip.id; // المفضلة نفس قايمة التلاوات، والـ id بيبدأ بـ clip-
  const saved = fav.isFavorite(favKey);
  const lastTap = useRef(0);
  // شريط التقدّم
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  // لو الدومين الأساسي واقع، الروابط بتتحوّل للاحتياطي (lib/media) والصفحة بتعيد الرسم
  useMediaFallback();
  const videoSrc = mediaUrl(clip.video);

  // المقطع النشط بس بيشتغل، واللي بيسيب الشاشة بيرجع لأوله
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (active) {
      track({ type: "clip_view", id: clip.id, title: clip.title });
      // لسه مفيش كفاية من الفيديو يشتغل بيه: نبين إنه بيحمّل من الأول
      setBuffering(el.readyState < 3);
      el.play().then(() => setPaused(false)).catch(() => setPaused(true));
      // اتشاف: لو فضل قدامه ٣ ثواني
      const seenTimer = window.setTimeout(() => markSeen(clip.id), 3000);
      // الدومين الأساسي ممكن ميردّش خالص في بعض النتات (الدايرة بتلف للأبد): بعد ٨ ثواني من غير أي حاجة نقلب للاحتياطي
      const slowTimer = window.setTimeout(() => {
        const cur = v.current;
        if (cur && cur.readyState < 2 && navigator.onLine && onPrimary(cur.currentSrc || cur.src)) mediaFailed();
      }, 8000);
      return () => {
        window.clearTimeout(seenTimer);
        window.clearTimeout(slowTimer);
      };
    } else {
      el.pause();
      el.currentTime = 0;
      setBuffering(false);
      setReady(null);
    }
    // الإحصائيات مع تغيّر المقطع النشط بس
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (active && !muted) onPlaySound();
  }, [active, muted, onPlaySound]);

  const flash = (t: string) => {
    setNote(t);
    window.setTimeout(() => setNote(""), 2200);
  };

  // ضغطة: تشغيل/إيقاف (أو تشغيل الصوت أول مرة). ضغطتين: حفظ في المفضلة زي الريلز
  const onTap = (e?: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      // زي انستجرام: الضغطتين بيحفظوا بس، ومش بيشيلوا من المفضلة
      if (!saved) {
        fav.toggle(favKey);
        flash(t("اتحفظ في المفضلة"));
      }
      const box = e?.currentTarget.closest("section")?.getBoundingClientRect();
      const x = e && box ? e.clientX - box.left : (box?.width ?? 0) / 2;
      const y = e && box ? e.clientY - box.top : (box?.height ?? 0) / 2;
      setHeart({ x, y, key: now });
      window.setTimeout(() => setHeart((h) => (h?.key === now ? null : h)), 900);
      lastTap.current = 0;
      return;
    }
    lastTap.current = now;
    window.setTimeout(() => {
      if (lastTap.current !== now) return;
      const el = v.current;
      if (!el) return;
      if (muted) return onUnmute();
      if (el.paused) el.play().then(() => setPaused(false));
      else {
        el.pause();
        setPaused(true);
      }
    }, 300);
  };

  const pageUrl = () => shareUrl(`${window.location.origin}${en ? "/en" : ""}/clips?c=${clip.id}`);
  /** النص اللي بيتبعت مع المقطع: العنوان والرابط واسم الحساب، عشان اللي يشوف الحالة يوصل للموقع ولإنستجرام */
  const shareText = () => `${clip.title}\n${pageUrl()}\n${t("📲 تابعنا على إنستجرام: @{x}", { x: INSTAGRAM.handle })}`;

  const getFile = async () => {
    if (fileRef.current) return fileRef.current;
    setPct(0);
    try {
      const f = await fetchFile(clip, setPct);
      fileRef.current = f;
      return f;
    } finally {
      setPct(null);
    }
  };

  const shareLink = async () => {
    if (navigator.share) {
      await navigator.share({ title: clip.title, text: shareText() });
      track({ type: "clip_share", id: clip.id });
    } else {
      await navigator.clipboard.writeText(pageUrl());
      flash(t("اتنسخ الرابط"));
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl());
      flash(t("اتنسخ الرابط"));
      track({ type: "clip_share", id: clip.id });
    } catch {
      flash(t("تعذّر النسخ"));
    }
  };

  /** بيفتح قايمة المشاركة بالملف. لازم يتنادى من ضغطة مباشرة (مفيش await قبله) */
  const shareFile = async (file: File) => {
    await navigator.share({ files: [file], title: clip.title, text: shareText() });
    track({ type: "clip_share", id: clip.id });
  };

  const isAbort = (err: unknown) => (err as Error)?.name === "AbortError";
  const isNotAllowed = (err: unknown) => (err as Error)?.name === "NotAllowedError";

  // المشاركة: ملف الفيديو نفسه (عشان يتحط حالة واتساب)، ولو المتصفح مش بيدعم الملفات نشارك الرابط
  const share = async () => {
    setReady(null);
    const canFiles = typeof navigator.canShare === "function";
    // الملف متجهّز قبل كده: نفتح المشاركة على طول وإحنا لسه في نفس الضغطة
    if (fileRef.current && navigator.canShare?.({ files: [fileRef.current] })) {
      try {
        await shareFile(fileRef.current);
      } catch (err) {
        if (!isAbort(err)) flash(t("تعذّرت المشاركة، جرّب تاني"));
      }
      return;
    }
    if (!canFiles) {
      try {
        await shareLink();
      } catch {
        /* المستخدم قفل المشاركة */
      }
      return;
    }
    setBusy("share");
    const startedAt = Date.now();
    try {
      const file = await getFile();
      if (!navigator.canShare?.({ files: [file] })) {
        setReady("link");
        return;
      }
      // لو التجهيز كان سريع نجرب نفتح المشاركة على طول، غير كده نطلب ضغطة تانية
      if (Date.now() - startedAt > 4000) {
        setReady("file");
        return;
      }
      try {
        await shareFile(file);
      } catch (err) {
        if (isNotAllowed(err)) setReady("file");
        else if (!isAbort(err)) flash(t("تعذّرت المشاركة، جرّب تاني"));
      }
    } catch (err) {
      // النت فصل أو الملف خد وقت أكتر من اللازم: نعرض مشاركة الرابط بدل ما الزرار يفضل يلف
      flash(isAbort(err) ? t("النت بطيء، الفيديو مخلصش تحميل") : t("تعذّر تجهيز الفيديو"));
      setReady("link");
    } finally {
      setBusy(null);
    }
  };

  /** الضغطة التانية بعد ما الملف يجهز */
  const shareReady = async () => {
    const kind = ready;
    setReady(null);
    try {
      if (kind === "file" && fileRef.current) await shareFile(fileRef.current);
      else await shareLink();
    } catch (err) {
      if (!isAbort(err)) flash(t("تعذّرت المشاركة، جرّب تاني"));
    }
  };

  const download = async () => {
    setBusy("download");
    try {
      const file = await getFile();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      track({ type: "clip_download", id: clip.id });
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      flash(t("اتحمّل على جهازك"));
    } catch (err) {
      flash((err as Error)?.name === "AbortError" ? t("النت بطيء، الفيديو مخلصش تحميل") : t("تعذّر التحميل دلوقتي"));
    } finally {
      setBusy(null);
    }
  };

  const act = "flex flex-col items-center gap-1 text-[11px] font-semibold leading-[14px] [text-shadow:0_1px_2px_rgb(0_0_0/0.5)]";
  const actIcon = "flex h-12 w-12 items-center justify-center rounded-full bg-[#0F1412]/35 backdrop-blur-[6px] transition-colors";
  const modeInfo: Record<PlayMode, { label: string; aria: string }> = {
    auto: { label: t("تلقائي"), aria: t("بيكمّل على اللي بعده: دوس علشان يكرر المقطع") },
    repeat: { label: t("تكرار"), aria: t("بيكرر المقطع: دوس علشان يقف بعده") },
    once: { label: t("مقطع واحد"), aria: t("بيقف بعد المقطع: دوس علشان يكمّل على اللي بعده") },
  };
  const spinner = (
    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
  );

  return (
    <section data-index={index} aria-label={clip.title} className="relative flex h-[100dvh] snap-start snap-always items-center justify-center overflow-hidden">
      <video
        ref={v}
        src={near ? videoSrc : undefined}
        poster={showPoster ? mediaUrl(clip.poster) : undefined}
        muted={muted}
        loop={mode === "repeat"}
        playsInline
        preload={near ? preload : "none"}
        onWaiting={() => active && setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onPlay={() => active && setPaused(false)}
        onPause={() => active && setPaused(true)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => active && setTime(e.currentTarget.currentTime)}
        onEnded={() => active && mode === "auto" && onEnded()}
        onError={(e) => {
          // الدومين الأساسي مش واصل: كل المقاطع تتحوّل للاحتياطي
          const src = e.currentTarget.currentSrc || e.currentTarget.src;
          if (navigator.onLine && onPrimary(src)) mediaFailed();
        }}
        onCanPlayThrough={() => {
          setBuffering(false);
          onReady?.();
        }}
        onClick={onTap}
        className="h-full w-full touch-manipulation select-none object-contain"
      />

      {(paused || muted) && active && (
        <button
          type="button"
          onClick={onTap}
          className="clip-glass absolute left-1/2 top-1/2 z-10 touch-manipulation -translate-x-1/2 -translate-y-1/2 rounded-full px-5 py-3 text-sm font-semibold"
        >
          {muted ? t("اضغط لتشغيل الصوت 🔊") : t("▶ تشغيل")}
        </button>
      )}
      {active && buffering && !paused && (
        <span aria-label={t("جاري التحميل")} role="status" className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-12 w-12 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
      )}
      {ready && (
        <button
          type="button"
          onClick={shareReady}
          className="absolute inset-x-6 top-1/2 z-30 mx-auto max-w-xs -translate-y-1/2 rounded-2xl bg-[#E7CD94] px-5 py-4 text-center text-base font-bold text-[#1A1408] shadow-xl"
        >
          {ready === "file" ? t("الفيديو جاهز، دوس وحطّه على حالتك") : t("دوس علشان تشارك لينك المقطع")}
        </button>
      )}
      {heart && (
        <span key={heart.key} aria-hidden className="clip-heart pointer-events-none absolute z-20" style={{ left: heart.x, top: heart.y }}>
          <HeartIcon filled className="h-24 w-24 text-[#E7CD94] drop-shadow-[0_4px_16px_rgba(0,0,0,0.45)]" />
        </span>
      )}

      {/* الجزء اللي تحت (زي التصميم): الأزرار عمود على اليمين، والكلام جنبها، وتحتهم «استمع للمقطع الكامل» وشريط التقدّم */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#060A08]/[.92] via-[#060A08]/60 to-transparent pb-[calc(var(--tabbar)+var(--fab-lift))] pt-40">
        <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 pb-3">
          <div className="flex items-end gap-3">
            <div className="pointer-events-auto flex flex-none flex-col items-center gap-4">
              <button type="button" onClick={() => fav.toggle(favKey)} aria-pressed={saved} aria-label={saved ? t("إزالة من المفضلة") : t("حفظ في المفضلة")} className={`${act} ${saved ? "text-[#E7CD94]" : ""}`}>
                <span className={actIcon}>
                  <HeartIcon filled={saved} className={`h-[26px] w-[26px] ${saved ? "text-[#E7CD94]" : ""}`} />
                </span>
                {t("المفضلة")}
              </button>
              <button type="button" onClick={share} disabled={!!busy} aria-label={t("مشاركة على حالة واتساب")} className={act}>
                <span className={actIcon}>
                  {busy === "share" ? (
                    pct !== null && pct >= 0 ? <span className="text-xs font-bold tabular-nums">{pct}%</span> : spinner
                  ) : (
                    <svg aria-hidden viewBox="0 0 24 24" className="h-[26px] w-[26px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="18" cy="5.5" r="2.5" />
                      <circle cx="6" cy="12" r="2.5" />
                      <circle cx="18" cy="18.5" r="2.5" />
                      <path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" />
                    </svg>
                  )}
                </span>
                {t("شارك")}
              </button>
              <button type="button" onClick={download} disabled={!!busy} aria-label={t("تحميل")} className={act}>
                <span className={actIcon}>
                  {busy === "download" ? (
                    pct !== null && pct >= 0 ? <span className="text-xs font-bold tabular-nums">{pct}%</span> : spinner
                  ) : (
                    <svg aria-hidden viewBox="0 0 24 24" className="h-[26px] w-[26px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />
                    </svg>
                  )}
                </span>
                {t("حمّل")}
              </button>
              <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-label={t("المزيد")} className={act}>
                <span className={actIcon}>
                  <svg aria-hidden viewBox="0 0 24 24" className="h-[26px] w-[26px]" fill="currentColor">
                    <circle cx="12" cy="5" r="1.8" />
                    <circle cx="12" cy="12" r="1.8" />
                    <circle cx="12" cy="19" r="1.8" />
                  </svg>
                </span>
                {t("المزيد")}
              </button>
            </div>

            <div className="pointer-events-auto flex min-w-0 flex-1 flex-col gap-2.5 pb-1">
              <h2
                className={
                  /[\uFD3E\uFD3F]|[\u064B-\u0652]/.test(clip.title)
                    ? "font-quran text-2xl leading-[2] [text-shadow:0_2px_12px_rgba(0,0,0,.5)] [text-wrap:pretty]"
                    : "text-xl font-bold leading-8 [text-shadow:0_2px_12px_rgba(0,0,0,.5)] [text-wrap:pretty]"
                }
              >
                {clip.title}
              </h2>
              {clip.tag && (
                <Link
                  href={`/clips?tag=${encodeURIComponent(clip.tag)}&c=${clip.id}`}
                  aria-label={t("كل مقاطع «{x}»", { x: clip.tag })}
                  className="self-start text-[13px] font-bold leading-[18px] text-[#E7CD94]"
                >
                  {clip.tag}
                </Link>
              )}
              {(clip.full || clip.description) && (
                <p className="line-clamp-2 text-xs leading-4 text-[#F4EEE1]/75">{clip.full ? t("من {x}", { x: clip.full.title }) : clip.description}</p>
              )}
            </div>
          </div>

          {clip.full && (
            <Link href={clip.full.href} className="clip-glass pointer-events-auto flex h-11 items-center gap-2.5 rounded-[14px] px-3 text-[13px] font-semibold">
              <span className="flex-1">{t("استمع للمقطع الكامل")}</span>
              <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 6-6 6 6 6" />
              </svg>
            </Link>
          )}
          {note && <p className="text-sm text-[#E7CD94]">{note}</p>}
          <span className="sr-only">{SITE}</span>
        </div>

        {/* شريط التقدّم: خط رفيع بعرض الشاشة فوق التابات، وتقدر تسحبه */}
        <div dir="ltr" className="pointer-events-auto relative h-[3px]">
          {active && dur > 0 ? (
            <input
              type="range"
              min={0}
              max={dur}
              step={0.1}
              value={Math.min(time, dur)}
              onChange={(e) => {
                const el = v.current;
                const to = Number(e.target.value);
                setTime(to);
                if (el) el.currentTime = to;
              }}
              aria-label={t("التقدّم في المقطع")}
              aria-valuetext={`${fmtTime(time)} / ${fmtTime(dur)}`}
              className="clip-progress clip-progress-thin absolute inset-x-0 -top-[7px] w-full"
              style={{ "--pct": `${(Math.min(time, dur) / dur) * 100}%` } as React.CSSProperties}
            />
          ) : (
            <span className="absolute inset-0 bg-white/20" />
          )}
        </div>
      </div>

      {more && (
        <ClipMoreSheet
          onClose={() => setMore(false)}
          onCopy={() => {
            setMore(false);
            copyLink();
          }}
          onWhatsapp={() => {
            setMore(false);
            share();
          }}
          mode={mode}
          modeLabel={modeInfo[mode].label}
          onCycleMode={onCycleMode}
        />
      )}
    </section>
  );
}

/** «المزيد» في المقتطف: حالة واتساب، نسخ الرابط، وطريقة التشغيل */
function ClipMoreSheet({
  onClose,
  onCopy,
  onWhatsapp,
  mode,
  modeLabel,
  onCycleMode,
}: {
  onClose: () => void;
  onCopy: () => void;
  onWhatsapp: () => void;
  mode: PlayMode;
  modeLabel: string;
  onCycleMode: () => void;
}) {
  const { t } = useL();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const row = "flex h-[54px] w-full items-center gap-3 px-1 text-start text-[15px] font-semibold";
  const ico = "grid h-9 w-9 flex-none place-items-center rounded-xl bg-[#F4EEE1]/[0.08] text-[#E7CD94]";
  // على الـ body: الفيد نفسه طبقة لوحده، فلو اللوحة جواه التابات بتغطيها
  return createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={t("المزيد")}>
      <button type="button" aria-label={t("إغلاق")} onClick={onClose} className="absolute inset-0 bg-black/55" />
      <div className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-[26px] border-t border-white/10 bg-[#15211C] px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2.5 text-[#F4EEE1]">
        <span aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20" />
        <button type="button" onClick={onWhatsapp} className={row}>
          <span className={ico}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1z" />
              <path d="M9 8.6c0 3.5 2.9 6.4 6.4 6.4l1-1.6-2-1-1 .9c-1-.5-2-1.5-2.6-2.6l.9-1-1-2z" />
            </svg>
          </span>
          {t("حالة واتساب")}
        </button>
        <button type="button" onClick={onCopy} className={`${row} border-t border-white/[0.08]`}>
          <span className={ico}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
              <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
            </svg>
          </span>
          {t("انسخ الرابط")}
        </button>
        <button type="button" onClick={onCycleMode} className={`${row} border-t border-white/[0.08]`}>
          <span className={ico}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              {mode === "auto" ? (
                <>
                  <path d="M5 5.5v13l9-6.5z" />
                  <path d="M18 5.5v13" />
                </>
              ) : mode === "repeat" ? (
                <>
                  <path d="M17 3l3 3-3 3" />
                  <path d="M4 12V9a3 3 0 0 1 3-3h13" />
                  <path d="M7 21l-3-3 3-3" />
                  <path d="M20 12v3a3 3 0 0 1-3 3H4" />
                </>
              ) : (
                <path d="M7 4.5v15l12-7.5z" />
              )}
            </svg>
          </span>
          <span className="flex-1">{t("طريقة التشغيل")}</span>
          <span className="text-[13px] font-normal text-[#F4EEE1]/65">{modeLabel}</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
