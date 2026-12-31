"use client";

import { ask } from "@/lib/confirm";
import { toast } from "@/lib/toast";
import { useEffect, useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import type { HomeCollection } from "@/lib/homeCollections";
import { useInProgress } from "@/lib/useProgress";
import { useFavorites } from "@/lib/useFavorites";
import { usePlaylists } from "@/lib/usePlaylists";
import { useOffline } from "@/lib/offline";
import { useWird } from "@/lib/useWird";
import { KHATMA_TYPES, khatmaName } from "@/lib/khatmaTypes";
import { usePlayer } from "./PlayerProvider";
import { TextCover } from "./TextCover";
import { CATEGORY_TONES } from "./libraryTones";
import { useLongPress, useRecordingMenu } from "./RecordingMenu";
import { WirdCard, buildQueue, editionOf, EDITION_KEY, MURATTAL } from "./WirdCard";
import { HeartIcon, PauseIcon, PlayIcon } from "./icons";
import { useUserName } from "@/lib/userName";
import { FollowFooter } from "./FollowFooter";

export const STAR = "M12 2.2l2.9 2.9h4v4L21.8 12l-2.9 2.9v4h-4L12 21.8l-2.9-2.9h-4v-4L2.2 12l2.9-2.9v-4h4z";
const TONES: Record<HomeCollection["tone"], string> = {
  emerald: "from-[#1E4A3C] to-[#0F2A21]",
  amber: "from-[#5C4416] to-[#2E220B]",
  navy: "from-[#2B2F5C] to-[#141633]",
  maroon: "from-[#5A1F33] to-[#2A0E18]",
};

const LIST_TONES = [CATEGORY_TONES.taraweeh, CATEGORY_TONES.mushaf, CATEGORY_TONES.lectures, "from-[#3E2A5C] to-[#1D1230]"];

export interface HomeClip {
  id: string;
  title: string;
  poster?: string;
}

/**
 * الرئيسية على الموبايل (زي التصميم)، بنسختين:
 * - زائر راجع (سمع حاجة قبل كده، أو عنده مفضلة/قوايم/ختمة): كمّل من حيث وقفت + الورد، أُضيف حديثًا، قوايمك، مقتطفات.
 * - زائر جديد: أُضيف حديثًا، ابدأ من هنا (تشكيلات جاهزة)، مقتطفات، ودعوة الختمة.
 * «مسار اليوم» (كارت الإمامة) بييجي فوق الاتنين، في باتش لوحده (now).
 */
export function HomeMobile({
  newest,
  collections,
  clips,
  wirdItems,
  now,
  daily,
}: {
  newest: Recording[];
  collections: (Omit<HomeCollection, "items"> & { items: Recording[] })[];
  clips: HomeClip[];
  wirdItems: Recording[];
  now?: React.ReactNode;
  /** تلاوة اليوم: كارت صغير تحت كارت آخر صلاة */
  daily?: React.ReactNode;
}) {
  const l = useL();
  const { t, en } = l;
  const recent = useInProgress(10).filter((e) => e.d > 0 && e.t < e.d - 5);
  const fav = useFavorites();
  const pl = usePlaylists();
  const w = useWird();
  const [mounted, setMounted] = useState(false);
  const [date, setDate] = useState("");
  useEffect(() => {
    setMounted(true);
    const d = new Date();
    try {
      const date = new Intl.DateTimeFormat(en ? "en-u-ca-islamic-umalqura" : "ar-SA-u-ca-islamic-umalqura", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(d);
      setDate(date);
    } catch {
      setDate("");
    }
  }, [en]);

  // زائر راجع: عنده أي أثر على الجهاز
  const returning = mounted && (recent.length > 0 || fav.ids.length > 0 || pl.lists.length > 0 || !!w.plan);

  return (
    <div className="-mx-4 -mt-6 flex flex-col gap-[30px]">
      <header className="flex items-center justify-between px-4 pb-0 pt-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="min-h-4 truncate text-xs font-semibold leading-4 text-gold">{date}</span>
          <Greeting />
        </div>
        <div className="flex gap-2">
          <Link href="/search" aria-label={t("بحث")} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface">
            <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </Link>
          <Link href="/settings" aria-label={t("الإعدادات")} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface">
            <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="17" r="2" />
            </svg>
          </Link>
        </div>
      </header>

      {/* بين الهيدر والكارت ١٦ زي التصميم (مش ٣٠ زي باقي السكاشن) */}
      {now && <div className="-mt-3.5">{now}</div>}
      {daily && <div className="-mt-4 empty:hidden">{daily}</div>}

      {returning ? (
        <>
          {(recent.length > 0 || (w.plan && !w.upcoming && !w.finished)) && (
            <section className="flex flex-col gap-3">
              {recent.length > 0 && (
                <>
                  <SectionHead title={t("كمّل من حيث وقفت")} link={{ href: "/history", label: t("السجل") }} />
                  <Rail>
                    {recent.map((e) => (
                      <RecCard key={e.rec.id} r={e.rec} queue={[e.rec]} at={e.t} progress={e.t / e.d} meta={en ? `${l.formatDuration(e.d - e.t)} left` : `باقي ${l.formatDuration(e.d - e.t)}`} />
                    ))}
                  </Rail>
                </>
              )}
              <WirdRow items={wirdItems} />
            </section>
          )}
          {/* الزائر الراجع اللي لسه مبدأش ختمة: نفس دعوة الختمة اللي بتظهر للزائر الجديد (كانت مختفية عنده) */}
          {!w.plan && <KhatmaInvite />}
          <Newest newest={newest} />
          <MyLists />
          <Clips clips={clips} />
          {/* الورد في حالاته التانية (ختمة رمضان الجاية، أو الختمة خلصت) بالكارت الكامل */}
          {w.plan && (w.upcoming || w.finished) && (
            <div className="px-4">
              <WirdCard items={wirdItems} />
            </div>
          )}
        </>
      ) : (
        <>
          <Newest newest={newest} />
          {collections.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionHead title={t("ابدأ من هنا")} link={{ href: "/fard", label: t("كل التلاوات") }} />
              <Rail>
                {collections.map((c) => (
                  <CollectionCard key={c.id} c={c} />
                ))}
              </Rail>
            </section>
          )}
          <Clips clips={clips} />
          {mounted && !w.plan && <KhatmaInvite />}
        </>
      )}
      {/* آخر حاجة: تابعنا وجملة الأثر (زي آخر مكتبتي) */}
      <FollowFooter className="mx-4" />
    </div>
  );
}

function SectionHead({ title, link }: { title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-end justify-between px-4">
      <h2 className="text-[19px] font-bold leading-[26px]">{title}</h2>
      {link && (
        <Link href={link.href} className="py-1.5 text-[13px] font-semibold leading-[18px] text-gold-soft">
          {link.label}
        </Link>
      )}
    </div>
  );
}

function Rail({ children }: { children: React.ReactNode }) {
  // overflow-y-hidden: الشريط بيتحرك يمين وشمال بس، من غير سكرول صغير لفوق وتحت جواه
  return <ul className="-my-1 flex snap-x gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</ul>;
}

/** كارت تلاوة في شريط: غلاف ١٤٠ (أو ١٢٠)، وعنوان سطرين، وسطر صغير */
function RecCard({ r, queue, at, progress, meta, size = 140 }: { r: Recording; queue: Recording[]; at?: number; progress?: number; meta?: string; size?: 120 | 140 }) {
  const l = useL();
  const p = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  const current = p.current?.id === r.id;
  const i = Math.max(0, queue.indexOf(r));
  return (
    <li className="relative flex-none snap-start" style={{ width: size }}>
      {/* الكارت بيودّي لصفحة التلاوة، وزرار التشغيل اللي على الغلاف بيشغّلها */}
      <Link
        href={`/${r.category}/${r.id}`}
        {...longPress(() => menu.open(r))}
        className="flex w-full select-none flex-col gap-2 text-start [-webkit-touch-callout:none]"
      >
        <span className="relative block">
          <TextCover recording={r} l={l} className="aspect-square w-full rounded-2xl" big={size === 140} />
          {progress != null && (
            <span aria-hidden className="absolute inset-x-2.5 bottom-2 h-[3px] rounded-sm bg-white/25">
              <span className="absolute inset-y-0 start-0 rounded-sm bg-[#E7CD94]" style={{ width: `${Math.min(100, progress * 100)}%` }} />
            </span>
          )}
        </span>
        <span className="flex flex-col gap-px">
          <span className="line-clamp-2 text-[13px] font-semibold leading-[18px]">{l.recTitle(r)}</span>
          {meta && <span className="truncate text-[11px] leading-[15px] text-muted">{meta}</span>}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => (current ? p.toggle() : p.playQueue(queue, i, at))}
        aria-label={`${current && p.isPlaying ? l.t("إيقاف مؤقت") : l.t("تشغيل")} ${l.recTitle(r)}`}
        className={`absolute end-2 top-2 grid h-10 w-10 place-items-center rounded-full shadow-float ${current ? "bg-[#E7CD94] text-[#1A1408]" : "bg-black/45 text-[#F4EEE1] backdrop-blur-sm"}`}
      >
        {current && p.isPlaying ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
      </button>
      {menu.node}
    </li>
  );
}

function Newest({ newest }: { newest: Recording[] }) {
  const l = useL();
  if (!newest.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <SectionHead title={l.t("أُضيف حديثًا")} link={{ href: "/new", label: l.t("الكل") }} />
      <Rail>
        {newest.map((r) => (
          <RecCard key={r.id} r={r} queue={newest} meta={[l.recSubtitle(r), l.formatDuration(r.durationSec)].filter(Boolean).join(" · ")} />
        ))}
      </Rail>
    </section>
  );
}

/** قوايمك: المفضلة، وقوايمه، والمحفوظ بدون نت (كروت ١٢٠) */
function MyLists() {
  const { t, recitationsLabel } = useL();
  const fav = useFavorites();
  const pl = usePlaylists();
  const off = useOffline();
  const cards: { key: string; href: string; title: string; meta: string; sub: string; word: React.ReactNode; tone: string; image?: string }[] = [];
  if (fav.ids.length) cards.push({ key: "fav", href: "/favorites", title: t("المفضلة"), meta: recitationsLabel(fav.ids.length), sub: t("قايمة"), word: <HeartIcon filled className="h-7 w-7" />, tone: "from-[#5A1F33] to-[#2A0E18]" });
  // كل قايمة بلون مختلف (زي التصميم)، بالترتيب: المفضلة نبيتي والمحفوظ أخضر، فالقوايم بتلف على الباقيين
  pl.lists.slice(0, 6).forEach((list, i) =>
    cards.push({
      key: list.id,
      href: `/playlists/${list.id}`,
      title: list.name,
      meta: list.items.length ? recitationsLabel(list.items.length) : t("لسه فاضية"),
      sub: t("قايمتي"),
      word: list.name.split(" ")[0],
      tone: LIST_TONES[i % LIST_TONES.length],
      image: list.cover,
    }),
  );
  if (off.items.length) cards.push({ key: "saved", href: "/saved", title: t("المحفوظ بدون نت"), meta: recitationsLabel(off.items.length), sub: t("بدون نت"), word: t("محفوظ"), tone: "from-[#1E4A3C] to-[#0F2A21]" });
  if (!cards.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <SectionHead title={t("قوايمك")} link={{ href: "/library", label: t("مكتبتي") }} />
      <Rail>
        {cards.map((c) => (
          <li key={c.key} className="w-[120px] flex-none snap-start">
            <Link href={c.href} className="flex flex-col gap-2">
              <span className={`relative flex aspect-square w-full flex-col justify-end overflow-hidden rounded-2xl bg-gradient-to-br p-2.5 shadow-float ${c.tone}`}>
                {c.image ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-transparent via-black/10 to-black/60" />
                  </>
                ) : (
                  <span aria-hidden className="pattern-stars pointer-events-none absolute inset-0 opacity-[0.16]" />
                )}
                <span className="relative text-[10px] font-semibold leading-[14px] text-[#E7CD94]">{c.sub}</span>
                {!c.image && <span className="relative truncate text-2xl leading-[1.15] text-[#F4EEE1] rtl:font-ruqaa ltr:font-bold">{c.word}</span>}
              </span>
              <span className="flex flex-col gap-px">
                <span className="line-clamp-2 text-[13px] font-semibold leading-[18px]">{c.title}</span>
                <span className="text-[11px] leading-[15px] text-muted">{c.meta}</span>
              </span>
            </Link>
          </li>
        ))}
      </Rail>
    </section>
  );
}

/**
 * «السلام عليكم، إسلام»: الكلام بيظهر كلمة كلمة كأن الموقع بيكلّمه.
 * لو لسه مقالش اسمه: زرار صغير «اسمك إيه؟» بيتحول لخانة، والاسم بيتحفظ على جهازه بس.
 */
function Greeting() {
  const { t, en } = useL();
  const [name, setName] = useUserName();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const words = [t("السلام عليكم"), ...(name ? [name] : [])];
  const edit = (v: string) => {
    setDraft(v);
    setEditing(true);
  };
  const done = () => {
    setName(draft);
    setEditing(false);
  };

  if (editing)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          done();
        }}
        className="flex h-8 items-center"
      >
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={done}
          maxLength={24}
          enterKeyHint="done"
          placeholder={t("اكتب اسمك")}
          aria-label={t("اسمك")}
          className="h-9 w-44 rounded-full border border-gold/50 bg-surface px-3.5 text-base font-semibold outline-none placeholder:font-normal placeholder:text-muted"
        />
      </form>
    );

  return (
    <div className="flex min-h-8 min-w-0 items-center gap-2">
      {name !== null && (
        <>
          <h1 className="min-w-0 truncate text-2xl font-bold leading-8">
            <button type="button" onClick={() => edit(name)} aria-label={name ? `${words.join("، ")}. ${t("غيّر اسمك")}` : undefined} className="text-start">
              {words.map((w, i) => (
                <span key={`${i}-${w}`} className={`word-in inline-block ${i ? "text-gold-soft" : ""}`} style={{ animationDelay: `${i * 280}ms` }}>
                  {w}
                  {i < words.length - 1 ? (en ? ",\u00a0" : "،\u00a0") : ""}
                </span>
              ))}
            </button>
          </h1>
          {!name && (
            <button
              type="button"
              onClick={() => edit("")}
              className="word-in relative flex-none rounded-full border border-line-strong px-3 py-1.5 text-xs font-semibold text-gold-soft after:absolute after:-inset-1.5"
              style={{ animationDelay: "420ms" }}
            >
              {t("اسمك إيه؟")}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function CollectionCard({ c }: { c: Omit<HomeCollection, "items"> & { items: Recording[] } }) {
  const { t, toArabicDigits, recitationsLabel } = useL();
  const p = usePlayer();
  const title = t(c.title, { y: c.year ? toArabicDigits(c.year) : "" });
  // التشكيلة دي هي اللي شغالة؟ (الحالية من ضمنها والقايمة نفس الطول)
  const playingFrom = !!p.current && p.queue.length === c.items.length && c.items.some((r) => r.id === p.current!.id);
  const playingThis = playingFrom && p.isPlaying;
  const inner = (
    <>
      <span className={`relative flex aspect-square w-full flex-col justify-end overflow-hidden rounded-2xl bg-gradient-to-br p-2.5 shadow-float ${TONES[c.tone]}`}>
        <span aria-hidden className="pattern-stars pointer-events-none absolute inset-0 opacity-[0.16]" />
        <span className="relative text-[10px] font-semibold leading-[14px] text-[#E7CD94]">{t("تشكيلة")}</span>
        <span className="relative line-clamp-2 text-xl leading-[1.15] text-[#F4EEE1] rtl:font-ruqaa ltr:font-bold">{t(c.word)}</span>
        {/* الضغط بيشغّل التشكيلة كلها على طول */}
        <span aria-hidden className="absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-[#E7CD94] text-[#2A1E08] shadow-float">
          {playingThis ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
        </span>
      </span>
      <span className="flex flex-col gap-px text-start">
        <span className="line-clamp-2 text-[13px] font-semibold leading-[18px]">{title}</span>
        <span className="text-[11px] leading-[15px] text-muted">{recitationsLabel(c.items.length)}</span>
      </span>
    </>
  );
  return (
    <li className="w-[120px] flex-none snap-start">
      <button
        type="button"
        onClick={() => (playingFrom ? p.toggle() : c.items.length && p.playQueue(c.items, 0))}
        aria-label={`${playingThis ? t("إيقاف مؤقت") : t("شغّل")} ${t(c.word)}`}
        className="flex w-full flex-col gap-2"
      >
        {inner}
      </button>
    </li>
  );
}

function Clips({ clips }: { clips: HomeClip[] }) {
  const { t } = useL();
  if (!clips.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <SectionHead title={t("مقتطفات")} link={{ href: "/clips", label: t("الكل") }} />
      <Rail>
        {clips.slice(0, 10).map((c) => (
          <li key={c.id} className="w-[112px] flex-none snap-start">
            <Link href={`/clips?c=${c.id}`} className="flex flex-col gap-1.5">
              <span className="relative block h-[180px] w-[112px] overflow-hidden rounded-2xl bg-gradient-to-b from-[#1E4A3C] to-[#0F2A21] shadow-float">
                {c.poster && (
                  // eslint-disable-next-line @next/next/no-img-element -- صورة المقطع من R2
                  <img src={c.poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                )}
                <span className="absolute bottom-2 end-2 grid h-7 w-7 place-items-center rounded-full bg-[#F4EEE1]/90 text-[#0F2A21]">
                  <PlayIcon className="h-3 w-3" />
                </span>
              </span>
              <span className="line-clamp-2 text-xs font-medium leading-4">{c.title}</span>
            </Link>
          </li>
        ))}
      </Rail>
    </section>
  );
}

/** وردك النهارده (لما الختمة شغالة): النجمة ورقم اليوم، والنصيب، وزرار تشغيل، وتحت شرط الختمة */
/** «اسمع ورد النهارده»: بيبني طابور نصيب اليوم من نسخة المصحف اللي الزائر اختارها (أو المرتل) */
export function useWirdListen(items: Recording[], portion: ReturnType<typeof useWird>["portion"]) {
  const p = usePlayer();
  const [loading, setLoading] = useState(false);
  const edition = useMemo(() => {
    try {
      return localStorage.getItem(EDITION_KEY);
    } catch {
      return null;
    }
  }, []);
  const bySurah = useMemo(() => {
    const editions = [...new Set(items.map(editionOf))];
    const chosen = edition && editions.includes(edition) ? edition : editions.includes(MURATTAL) ? MURATTAL : editions[0];
    const m = new Map<number, Recording>();
    for (const r of [...items].sort((a, b) => Number(editionOf(b) === chosen) - Number(editionOf(a) === chosen) || Number(!!a.youtubeId) - Number(!!b.youtubeId)))
      if (r.surah && !m.has(r.surah)) m.set(r.surah, r);
    return m;
  }, [items, edition]);
  const listen = async () => {
    if (!portion) return;
    setLoading(true);
    try {
      const q = await buildQueue(portion, bySurah);
      if (q.length) p.playQueue(q, 0);
    } finally {
      setLoading(false);
    }
  };
  return { listen, loading, bySurah };
}

function WirdRow({ items }: { items: Recording[] }) {
  const l = useL();
  const { t, toArabicDigits, portionLabel, portionRange, en } = l;
  const w = useWird();
  const { listen, loading } = useWirdListen(items, w.portion);
  if (!w.ready || !w.plan || w.upcoming || w.finished || !w.portion) return null;
  const plan = w.plan;
  const portion = w.portion;
  const done = w.doneCount;

  return (
    <div className="mx-4 flex flex-col gap-3 rounded-[22px] border border-line bg-surface bg-[linear-gradient(200deg,rgba(205,170,98,.12),transparent_55%)] p-3.5">
      <div className="flex items-center gap-3">
        <span className="relative grid h-[52px] w-[52px] flex-none place-items-center">
          <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-gold">
            <path d={STAR} fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
          <b className="relative text-lg text-gold-soft">{toArabicDigits(portion.index + 1)}</b>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[11px] font-semibold leading-[15px] text-gold">{w.doneToday && w.behind === 0 ? t("أتممت ورد اليوم") : t("وردك النهارده")}</span>
          <b className="truncate text-[17px] leading-6">{portionLabel(portion)}</b>
          <span className="truncate text-xs leading-4 text-muted">{portionRange(portion)}</span>
        </span>
        <button
          type="button"
          onClick={listen}
          disabled={loading}
          aria-label={t("اسمع ورد النهارده")}
          className="grid h-12 w-12 flex-none place-items-center rounded-full bg-accent text-[#fff] shadow-float disabled:opacity-60 dark:text-accent-ink"
        >
          <PlayIcon className="h-[18px] w-[18px]" />
        </button>
      </div>
      <KhatmaProgress days={plan.days} done={done} index={portion.index} />
    </div>
  );
}

/** «ختمتك»: شرطة لكل يوم في الخطة، واللي عليه الدور متحدد */
export function KhatmaProgress({ days, done, index, className = "pt-2.5" }: { days: number; done: number; index: number; className?: string }) {
  const { t, toArabicDigits, en } = useL();
  const w = useWird();
  const pct = Math.round((done / days) * 100);
  const unit = days === 30 ? (en ? "juz" : "جزء") : en ? "days" : "يوم";
  // إنهاء الختمة دي عشان يبدأ واحدة جديدة (أو بمدة تانية): بعد التأكيد، دعوة الختمة بتظهر مكانها
  const end = async () => {
    const plan = w.plan;
    if (!plan) return;
    if (!(await ask(t("تنهي الختمة دي؟ تقدر بعدها تختار مدة وتبدأ ختمة جديدة."), { confirm: t("أنهي الختمة"), danger: true }))) return;
    w.stop();
    toast(t("الختمة اتقفلت. اختار مدة وابدأ من جديد"), { action: { label: t("تراجع"), onClick: () => w.restore(plan) } });
  };
  return (
      <div className={`flex flex-col gap-1.5 border-t border-line ${className}`}>
        <span className="flex items-center justify-between gap-2 text-[11px] leading-[14px]">
          <span className="font-semibold">{t("ختمتك")}</span>
          <span className="flex-1 text-end text-muted">
            {en ? `${done} of ${days} ${unit} · ${pct}%` : `${toArabicDigits(done)} من ${toArabicDigits(days)} ${unit} · ${toArabicDigits(pct)}٪`}
          </span>
          <button type="button" onClick={end} className="-my-2 -me-1 px-1 py-2 font-semibold text-gold-soft">
            {t("ابدأ من جديد")}
          </button>
        </span>
        <span aria-hidden className="flex items-center gap-[3px]">
          {Array.from({ length: days }, (_, i) => (
            <span
              key={i}
              className={`flex-1 rounded-sm ${i === index ? "h-2 border-[1.5px] border-gold" : "h-1.5"} ${i < done ? "bg-gold" : i === index ? "" : "bg-line"}`}
            />
          ))}
        </span>
      </div>
  );
}

/** زائر جديد: «اختم القرآن على مهلك» واختيار المدة */
export function KhatmaInvite({ title, className = "mx-4" }: { title?: string; className?: string } = {}) {
  const { t, dailyAmountLabel, toArabicDigits } = useL();
  const w = useWird();
  const [pick, setPick] = useState<number>(30);
  return (
    <section aria-labelledby="khatma-invite" className={`${className} flex flex-col gap-3.5 rounded-3xl border border-line bg-surface bg-[linear-gradient(200deg,rgba(205,170,98,.16),transparent_60%)] p-4`}>
      <div className="flex items-center gap-3">
        <span className="relative grid h-14 w-14 flex-none place-items-center">
          <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-gold">
            <path d={STAR} fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
          <b className="relative text-base text-gold-soft">{toArabicDigits(pick)}</b>
        </span>
        <h2 id="khatma-invite" className="text-lg font-bold leading-[26px]">
          {title ?? t("اختم القرآن على مهلك")}
        </h2>
      </div>
      <span aria-hidden className="flex items-center gap-[3px]">
        {Array.from({ length: Math.min(30, pick) }, (_, i) => (
          <span key={i} className="h-1.5 flex-1 rounded-sm bg-line" />
        ))}
      </span>
      {/* أنواع الختمة بأساميها (نفس رمضان، من غير آية رمضان): الاسم، والمدة والمقدار، وسطر المعنى */}
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t("نوع الختمة")}>
        {KHATMA_TYPES.map((k) => {
          const on = k.days === pick;
          return (
            <button
              key={k.days}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPick(k.days)}
              className={`flex flex-col items-start gap-px rounded-[14px] border px-3 py-2 text-start ${k.days === 60 ? "col-span-2" : ""} ${
                on ? "border-accent bg-accent/15" : "border-line bg-raised"
              }`}
            >
              <b className={`text-[13px] leading-5 ${on ? "text-gold-soft" : ""}`}>{t(k.name)}</b>
              <span className="text-[11px] leading-4 text-muted">
                {t("{n} يوم", { n: toArabicDigits(k.days) })} · {shortAmount(dailyAmountLabel(k.days))}
              </span>
              <span className={`text-[10px] leading-4 text-muted/80 ${k.from.startsWith("﴿") ? "font-quran text-[12px]" : ""}`}>{t(k.from)}</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => w.start(pick)} className="h-12 rounded-full bg-accent text-sm font-bold text-[#fff] dark:text-accent-ink">
        {t("ابدأ {x}", { x: t(khatmaName(pick)) })}
      </button>
    </section>
  );
}

function shortAmount(s: string) {
  return s
    .replace(/^(حوالي|About)\s+/, "")
    .replace(/\s*(يوميًا|a day)$/, "")
    .replace(/(\d|[٠-٩])[.,٫](\d|[٠-٩])/, "$1")
    .replace(/^([٣-٩]|١٠) جزء$/, "$1 أجزاء")
    .replace("جزئين", "جزأين");
}
