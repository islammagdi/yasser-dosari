"use client";

import { shareUrl } from "@/lib/site";
import { useEffect, useRef, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link, { useRouter } from "@/lib/i18n/nav";
import { usePlaylists } from "@/lib/usePlaylists";
import { useFavorites } from "@/lib/useFavorites";
import { canSaveOffline, removeOffline, saveOffline, useOffline } from "@/lib/offline";
import { isPlayable } from "@/lib/labels";
import { normalizeArabic } from "@/lib/format";
import { filterLabel, filterOf, listTotalLabel, PLAYLIST_FILTERS, playlistTone, type PlaylistFilter } from "@/lib/playlistCover";
import { ask } from "@/lib/confirm";
import { encodeShare } from "@/lib/playlistShare";
import { track } from "@/lib/stats/track";
import type { Recording } from "@/types";
import { usePlayer } from "./PlayerProvider";
import { PlaylistCover } from "./PlaylistCover";
import { toast } from "@/lib/toast";
import { coverFromFile } from "@/lib/coverImage";
import { RecordingCover } from "./RecordingCover";
import { EqualizerIcon, HeartIcon, PauseIcon, PlayIcon, SearchIcon } from "./icons";
import { EmptyState } from "@/components/EmptyState";
import { useGoBack } from "./MobileBack";

const NO_ITEMS: Recording[] = [];

/** البحث جوه القايمة بيظهر بس لما تكبر */
const SEARCH_FROM = 20;

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * صفحة قايمة واحدة (شكل أنغامي): الكوفر والأزرار على جنب، وفلاتر بالنوع + الليست.
 * - التشغيل والعشوائي بيشغّلوا اللي ظاهر بعد الفلتر/البحث بس.
 * - الترتيب بالسحب من علامة ⋮⋮ (ماوس أو صباع)، ومتاح في «الكل» ومن غير بحث عشان الترتيب يبقى واضح.
 * - favorites: نفس الصفحة للمفضلة (قايمة ثابتة: من غير تغيير اسم أو حذف أو سحب، والأحدث فوق،
 *   والقلب في الصف هو زرار الإزالة). top: حاجة بتتعرض فوق الليست (المقتطفات المحفوظة).
 * - shared: قايمة جاية من لينك مشاركة: للعرض والتشغيل بس، وفيه زرار «احفظها عندي».
 * - saved: المحفوظات (التلاوات اللي على الجهاز): ثابتة زي المفضلة، وX في الصف بتشيلها من الجهاز.
 * على الموبايل: الغلاف مالي أعلى الصفحة وبيبهت في لونها، زي صفحة التلاوة، والاسم والأزرار تحته.
 */
export function PlaylistDetail({
  id = "",
  favorites,
  shared,
  saved,
}: {
  id?: string;
  favorites?: { items: Recording[]; top?: React.ReactNode };
  shared?: { name: string; key: string; items: Recording[] };
  saved?: { items: Recording[]; ready: boolean; top?: React.ReactNode; size?: string };
}) {
  const l = useL();
  const { t, recTitle, recSubtitle, formatDuration, toArabicDigits, comma, href } = l;
  const pl = usePlaylists();
  const p = usePlayer();
  const fav = useFavorites();
  const off = useOffline();
  const router = useRouter();
  const goBack = useGoBack();

  const isFav = !!favorites;
  const isSaved = !!saved;
  const readOnly = isFav || !!shared || isSaved;
  const list = favorites
    ? { id: "favorites", name: t("المفضلة"), items: favorites.items }
    : saved
      ? { id: "saved", name: t("المحفوظات"), items: saved.items }
      : shared
      ? { id: shared.key, name: shared.name, items: shared.items }
      : pl.lists.find((x) => x.id === id);
  const items = list?.items ?? NO_ITEMS;

  const [filter, setFilter] = useState<PlaylistFilter | "all">("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [dl, setDl] = useState<{ done: number; total: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  // القايمة اتقفلت لما تدوس برّه
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuOpen]);

  const present = PLAYLIST_FILTERS.filter((f) => items.some((r) => filterOf(r) === f.key));
  // لو الفلتر المختار اتشالت آخر تلاوة فيه، نرجع للكل
  const active = filter !== "all" && present.some((f) => f.key === filter) ? filter : "all";
  const nq = normalizeArabic(q);
  const visible = items
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => (active === "all" || filterOf(r) === active) && (!nq || normalizeArabic(`${recTitle(r)} ${recSubtitle(r) ?? ""} ${r.searchText ?? ""}`).includes(nq)));
  const playable = visible.map((v) => v.r).filter(isPlayable);
  const canDrag = !readOnly && active === "all" && !nq && items.length > 1;

  const drag = useDragReorder(items.length, (from, to) => pl.reorder(id, from, to));

  if (!(isFav ? fav.ready : isSaved ? saved.ready : pl.ready) && !shared) return <div className="min-h-[60vh]" />;
  if (!list)
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="font-display text-3xl font-bold">{t("القائمة غير موجودة")}</h1>
        <p className="text-muted">{t("ربما حُذفت، أو أُنشئت على جهاز آخر.")}</p>
        <Link href="/playlists" className="min-h-11 rounded-full bg-accent px-6 py-2.5 font-semibold text-accent-ink hover:bg-accent-hover">
          {t("قوائم التشغيل")}
        </Link>
      </div>
    );

  const inVisible = !!p.current && playable.some((r) => r.id === p.current!.id);
  const playingHere = inVisible && p.isPlaying;
  const playAll = () => (inVisible ? p.toggle() : playable.length && p.playQueue(playable, 0));
  const playShuffled = () => playable.length && p.playQueue(shuffled(playable), 0);
  const playRow = (r: Recording) => {
    if (p.current?.id === r.id) return p.toggle();
    const i = playable.findIndex((x) => x.id === r.id);
    if (i >= 0) p.playQueue(playable, i);
  };

  // حفظ القايمة كلها للاستماع بدون إنترنت (واحدة ورا التانية)
  const savable = items.filter((r) => canSaveOffline(r));
  const missing = savable.filter((r) => !off.isSaved(r.id));
  const saveAll = async () => {
    setDl({ done: 0, total: missing.length });
    let failed = false;
    for (let i = 0; i < missing.length; i++) {
      try {
        await saveOffline(missing[i]);
        track({ type: "save_offline", id: missing[i].id });
      } catch {
        failed = true;
      }
      setDl({ done: i + 1, total: missing.length });
    }
    setDl(null);
    if (failed)
      toast(t("شوية تلاوات متحفظتش. اتأكد من النت وجرّب تاني."), { tone: "error", action: { label: t("حاول تاني"), onClick: () => void saveAll() } });
    else toast(t("القايمة كلها اتحفظت، وتقدر تسمعها من غير نت"), { action: { label: t("المحفوظات"), href: "/saved" } });
  };

  // مشاركة القايمة بلينك: على الموبايل قايمة المشاركة بتاعة النظام، وعلى الكمبيوتر بيتنسخ
  const share = async () => {
    const code = await encodeShare({ n: list.name, k: list.id, i: items.map((r) => r.id) });
    const url = shareUrl(`${window.location.origin}${href(`/playlists/s/${code}`)}`);
    const text = t("قائمة «{name}» من تلاوات الشيخ ياسر الدوسري", { name: list.name });
    if (navigator.share) {
      try {
        await navigator.share({ title: list.name, text, url });
      } catch {
        /* الزائر قفل قايمة المشاركة */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast(t("لينك القايمة اتنسخ"));
    } catch {
      window.prompt(t("انسخ الرابط"), url);
    }
  };

  // القايمة المشتركة: موجودة عندي خلاص (نفس الـ ID)؟
  const savedCopy = shared ? pl.lists.find((x) => x.id === shared.key) : undefined;
  const saveShared = () => {
    if (!shared) return;
    const newId = pl.importList(shared.name, shared.items, shared.key);
    router.push(`/playlists/${newId}`);
  };

  const iconBtn = "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line-strong text-text transition-colors hover:border-gold/60 hover:text-gold-soft disabled:opacity-40";

  // على الموبايل: لون الغلاف بيغطي أعلى الصفحة ويخف لتحت (زي التصميم)، للمفضلة والقوايم والقوايم المتشاركة
  const wash = isFav ? "from-[#7A2338] to-[#35101C]" : isSaved ? "from-[#1E4A3C] to-[#0B1F18]" : playlistTone(list.id);
  const image = "cover" in list ? list.cover : undefined;
  const backTo = isFav || shared || isSaved ? "/library" : "/playlists";
  const fade = "linear-gradient(180deg,#000 0%,#000 46%,rgba(0,0,0,.5) 70%,transparent 94%)";

  return (
    <div className="relative isolate flex flex-col gap-6">
      {/* الموبايل: الغلاف بعرض الشاشة فوق، وبيبهت في لون الصفحة قبل الاسم */}
      <div className="relative -mx-4 -mt-6 h-[min(100vw,420px)] md:hidden">
        <PlaylistCover
          id={list.id}
          name={list.name}
          favorites={isFav}
          saved={isSaved}
          image={image}
          hero
          className="absolute inset-0 h-full w-full !ring-0"
          style={{ WebkitMaskImage: fade, maskImage: fade }}
        />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/40 to-transparent" />
        <button
          type="button"
          onClick={() => goBack(backTo)}
          aria-label={t("رجوع")}
          className="absolute start-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/30 text-[#F4EEE1] backdrop-blur-md"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px] ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </div>
      <div
        aria-hidden
        className={`pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-[400px] bg-gradient-to-b ${wash} opacity-80 [-webkit-mask-image:linear-gradient(to_bottom,#000_35%,transparent)] [mask-image:linear-gradient(to_bottom,#000_35%,transparent)] max-md:hidden xl:hidden`}
      />
      {/* الكمبيوتر: لينك لصفحة القوايم */}
      <Link href="/playlists" className="flex w-fit items-center gap-1.5 text-sm font-medium text-muted hover:text-text max-xl:hidden">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
        {t("قوائم التشغيل")}
      </Link>
      {/* الموبايل: رجوع حقيقي للصفحة اللي قبلها (مكتبتي أو القوايم)، مش لينك لقدّام، عشان الرجوع ميلفّش بين المفضلة والقوايم */}
      <button
        type="button"
        onClick={() => goBack(backTo)}
        className="-ms-2 -mt-2 inline-flex h-11 w-fit items-center gap-1.5 rounded-full pe-3 ps-2 text-[15px] font-semibold text-[#F4EEE1] max-md:hidden xl:hidden"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px] ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
        {t("رجوع")}
      </button>

      {/* minmax(0,1fr): العمود ميكبرش عن عرض الشاشة لو جواه خانة أو أزرار عريضة (كانت بتطلع برّه من الشمال) */}
      <div className="relative grid grid-cols-[minmax(0,1fr)] gap-8 max-md:-mt-[5.5rem] lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10">
        {/* ---------- الجنب: الكوفر والاسم والأزرار ---------- */}
        <aside className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-end lg:sticky lg:top-24 lg:flex-col lg:items-stretch lg:self-start">
          <PlaylistCover id={list.id} name={list.name} favorites={isFav} saved={isSaved} image={image} className="aspect-square w-48 self-center rounded-[28px] shadow-float max-md:hidden sm:w-56 sm:self-auto lg:w-full" nameClassName="text-[2.1rem] sm:text-5xl lg:text-[3.4rem]" />

          {!readOnly && (
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  pl.setCover(list.id, await coverFromFile(f));
                  toast(t("اتغيّر غلاف القايمة"));
                } catch {
                  toast(t("الصورة دي مش هتنفع، جرّب صورة تانية"), { tone: "error" });
                }
              }}
            />
          )}
          <div className="flex min-w-0 flex-col gap-4">
            {editing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  pl.rename(list.id, name);
                  setEditing(false);
                }}
                className="flex w-full min-w-0 flex-col gap-2"
              >
                {/* الاسم في سطر لوحده بعرض الصفحة، والزرارين تحته: مفيش حاجة تخرج برّه الشاشة */}
                <input value={name} onChange={(e) => setName(e.target.value)} autoFocus size={1} aria-label={t("اسم القائمة")} className="min-h-12 w-full min-w-0 rounded-xl border border-line-strong bg-ink px-3 text-text" />
                <div className="flex gap-2">
                  <button type="submit" className="min-h-11 flex-1 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink">{t("حفظ")}</button>
                  <button type="button" onClick={() => setEditing(false)} className="min-h-11 flex-1 rounded-xl border border-line px-3 text-sm text-muted hover:text-text">{t("إلغاء")}</button>
                </div>
              </form>
            ) : (
              <div className="flex items-start gap-2">
                <h1 className="min-w-0 flex-1 break-words font-display text-3xl font-bold leading-tight sm:text-4xl">{list.name}</h1>
                {!readOnly && (
                <div ref={menuRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-label={t("خيارات القائمة")}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-fg/5 hover:text-text"
                  >
                    <DotsIcon />
                  </button>
                  {menuOpen && (
                    <div className="glass absolute end-0 top-full z-30 mt-1 flex w-48 flex-col rounded-2xl border border-fg/10 p-1.5 shadow-float">
                      <button
                        type="button"
                        onClick={() => {
                          setName(list.name);
                          setEditing(true);
                          setMenuOpen(false);
                        }}
                        className="min-h-11 rounded-xl px-3 text-start text-sm hover:bg-fg/5"
                      >
                        {t("تغيير الاسم")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          coverInput.current?.click();
                        }}
                        className="min-h-11 rounded-xl px-3 text-start text-sm hover:bg-fg/5"
                      >
                        {t("cover" in list && list.cover ? "غيّر الغلاف" : "حط غلاف من عندك")}
                      </button>
                      {"cover" in list && list.cover && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            const old = list.cover;
                            pl.setCover(list.id, null);
                            toast(t("رجع الغلاف الأصلي"), { action: { label: t("تراجع"), onClick: () => pl.setCover(list.id, old ?? null) } });
                          }}
                          className="min-h-11 rounded-xl px-3 text-start text-sm hover:bg-fg/5"
                        >
                          {t("رجّع الغلاف الأصلي")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          setMenuOpen(false);
                          if (await ask(t("حذف قائمة «{x}»؟", { x: list.name }), { confirm: t("حذف"), danger: true })) {
                            const backup = { ...list } as { id: string; name: string; items: Recording[]; cover?: string };
                            pl.remove(list.id);
                            router.replace("/playlists");
                            toast(t("اتحذفت قائمة «{x}»", { x: backup.name }), {
                              action: { label: t("تراجع"), onClick: () => pl.importList(backup.name, backup.items, backup.id, backup.cover) },
                            });
                          }
                        }}
                        className="min-h-11 rounded-xl px-3 text-start text-sm text-[#E5636B] hover:bg-fg/5"
                      >
                        {t("حذف القائمة")}
                      </button>
                    </div>
                  )}
                </div>
                )}
              </div>
            )}
            <p className="text-sm text-muted">
              {listTotalLabel(items, l)}
              {saved?.size ? ` · ${saved.size}` : ""}
            </p>

            <div className={`flex items-center gap-3 ${items.length ? "" : "hidden"}`}>
              <button
                type="button"
                onClick={playAll}
                disabled={!playable.length}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-6 font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-40 sm:flex-none lg:flex-1"
              >
                {playingHere ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
                {t(playingHere ? "إيقاف" : "تشغيل")}
              </button>
              <button type="button" onClick={playShuffled} disabled={playable.length < 2} aria-label={t("تشغيل عشوائي")} title={t("تشغيل عشوائي")} className={iconBtn}>
                <ShuffleIcon />
              </button>
              {/* أوفلاين: أيقونة بس في نفس الصف، بتبقى ✓ لما القايمة كلها تتحفظ، ونسبة وهي بتتحفظ */}
              {savable.length > 0 && !shared && !isSaved &&
                (missing.length === 0 ? (
                  <Link href="/saved" aria-label={t("القائمة كلها محفوظة بدون إنترنت")} title={t("القائمة كلها محفوظة بدون إنترنت")} className={`${iconBtn} border-gold/50 text-gold-soft`}>
                    <CheckIcon />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={saveAll}
                    disabled={dl !== null}
                    aria-label={dl ? t("جارٍ الحفظ… {a} من {b}", { a: toArabicDigits(dl.done), b: toArabicDigits(dl.total) }) : t("حفظ القائمة للاستماع بدون إنترنت")}
                    title={t("حفظ القائمة للاستماع بدون إنترنت")}
                    className={`${iconBtn} relative disabled:opacity-100`}
                  >
                    {dl ? (
                      <>
                        <svg aria-hidden viewBox="0 0 48 48" className="absolute inset-0 h-full w-full -rotate-90">
                          <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-gold" strokeDasharray={138.2} strokeDashoffset={138.2 * (1 - dl.done / Math.max(1, dl.total))} strokeLinecap="round" />
                        </svg>
                        <span className="text-[11px] font-bold tabular-nums text-gold-soft">{toArabicDigits(Math.round((dl.done / Math.max(1, dl.total)) * 100))}{t("٪")}</span>
                      </>
                    ) : (
                      <DownloadIcon />
                    )}
                  </button>
                ))}
              {!readOnly && (
                <button type="button" onClick={share} disabled={!items.length} aria-label={t("مشاركة القائمة")} title={t("مشاركة القائمة")} className={iconBtn}>
                  <ShareIcon />
                </button>
              )}
            </div>

            {shared && (
              <div className="flex flex-col gap-2 rounded-2xl border border-line-strong p-4 text-sm">
                <p className="text-muted">{t("قائمة مشتركة معك. يمكنك الاستماع إليها من هنا، أو حفظها في قوائمك.")}</p>
                {savedCopy ? (
                  <Link href={`/playlists/${savedCopy.id}`} className="flex min-h-10 items-center gap-2 font-semibold text-gold-soft hover:underline">
                    <CheckIcon /> {t("محفوظة في قوائمك")}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={saveShared}
                    disabled={!items.length}
                    className="flex min-h-11 w-fit items-center gap-2 rounded-full border border-gold/50 px-4 font-semibold text-gold-soft hover:bg-gold/10 disabled:opacity-40"
                  >
                    <PlusIcon />
                    {t("احفظها في قوائمي")}
                  </button>
                )}
              </div>
            )}

          </div>
        </aside>

        {/* ---------- الفلاتر والليست ---------- */}
        <section aria-label={t("تلاوات القائمة")} className="flex min-w-0 flex-col gap-4">
          {favorites?.top}
          {saved?.top}
          {(present.length > 1 || items.length > SEARCH_FROM) && (
            <div className="flex flex-wrap items-center gap-2">
              {present.length > 1 && (
                <div className="-mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
                  {[{ key: "all" as const, label: "الكل" }, ...present].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFilter(f.key)}
                      aria-pressed={active === f.key}
                      className={`min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${
                        active === f.key ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line-strong text-text hover:border-gold/50"
                      }`}
                    >
                      {t(f.label)}
                    </button>
                  ))}
                </div>
              )}
              {items.length > SEARCH_FROM && (
                <label className="flex min-h-10 w-full items-center gap-2 rounded-full border border-line-strong px-4 sm:ms-auto sm:w-60">
                  <SearchIcon className="h-4 w-4 shrink-0 text-muted" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    type="search"
                    placeholder={t("ابحث في القائمة")}
                    aria-label={t("ابحث في القائمة")}
                    className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none"
                  />
                </label>
              )}
            </div>
          )}

          {items.length === 0 ? (
            shared ? (
              <EmptyState icon="list" title={t("التلاوات في الرابط ده مش متاحة دلوقتي")} body={t("ممكن تكون اتشالت من الموقع. جرّب تفتح الرابط تاني بعدين.")} />
            ) : isSaved ? (
              <EmptyState
                icon="download"
                title={t("لسه مفيش تلاوات محفوظة")}
                body={t("افتح أي تلاوة ودوس «حفظ»، وتقدر تسمعها بعد كده في أي مكان حتى من غير إنترنت.")}
                action={{ href: "/", label: t("تصفّح التلاوات") }}
              />
            ) : isFav ? (
              <EmptyState
                icon="heart"
                title={t("لسه مضفتش حاجة للمفضلة")}
                body={t("دوس على القلب في أي تلاوة أو في المشغّل، وهتلاقيها هنا.")}
                action={{ href: "/", label: t("تصفّح التلاوات") }}
              />
            ) : (
              <EmptyState
                icon="list"
                title={t("القايمة دي لسه فاضية")}
                body={t("افتح أي تلاوة ودوس «إضافة إلى قائمة»، أو من قايمة ⋮ جنب أي تلاوة.")}
                action={{ href: "/", label: t("تصفّح التلاوات") }}
              />
            )
          ) : visible.length === 0 ? (
            <EmptyState compact icon="search" title={t("مفيش نتايج في القايمة دي")} body={t("جرّب كلمة تانية أو نوع تاني.")} />
          ) : (
            <ol className={`flex flex-col gap-1 ${drag.state ? "select-none" : ""}`}>
              {visible.map(({ r, i }, n) => {
                const isCurrent = p.current?.id === r.id;
                const sub = recSubtitle(r);
                const liked = fav.ids.includes(r.id);
                return (
                  <li
                    key={r.id}
                    ref={(el) => {
                      drag.rows.current[i] = el;
                    }}
                    style={drag.styleFor(i)}
                    className={`group relative flex items-center gap-2 rounded-2xl border-b border-line/60 py-2 pe-1 ps-1 sm:gap-3 sm:ps-2 ${
                      drag.state?.from === i ? "z-20 bg-raised shadow-float" : "hover:bg-fg/5"
                    }`}
                  >
                    {canDrag && (
                      <button
                        type="button"
                        aria-label={t("اسحب لتغيير ترتيب {x}", { x: recTitle(r) })}
                        title={t("اسحب لتغيير الترتيب")}
                        onPointerDown={(e) => drag.start(e, i)}
                        onPointerMove={drag.move}
                        onPointerUp={drag.end}
                        onPointerCancel={drag.cancel}
                        onKeyDown={(e) => {
                          // من الكيبورد: الأسهم فوق وتحت بتحرّك التلاوة
                          if (e.key === "ArrowUp" && i > 0) {
                            e.preventDefault();
                            pl.move(id, i, -1);
                          } else if (e.key === "ArrowDown" && i < items.length - 1) {
                            e.preventDefault();
                            pl.move(id, i, 1);
                          }
                        }}
                        className="flex h-10 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted hover:text-text active:cursor-grabbing"
                      >
                        <GripIcon />
                      </button>
                    )}
                    <span className="hidden w-6 shrink-0 text-center text-sm tabular-nums text-muted md:block">
                      {isCurrent && p.isPlaying ? <EqualizerIcon className="mx-auto h-4 w-4 text-gold" /> : toArabicDigits(n + 1)}
                    </span>
                    <button
                      type="button"
                      onClick={() => playRow(r)}
                      disabled={!isPlayable(r)}
                      aria-label={t(isCurrent && p.isPlaying ? "إيقاف {x}" : "تشغيل {x}", { x: recTitle(r) })}
                      className="relative shrink-0 overflow-hidden rounded-xl"
                    >
                      <RecordingCover recording={r} sizes="48px" className="h-12 w-12 rounded-xl" />
                      <span className={`absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity ${isCurrent ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                        {isCurrent && p.isPlaying ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
                      </span>
                    </button>
                    <Link href={`/${r.category}/${r.id}`} className="flex min-w-0 flex-1 flex-col">
                      <span className={`truncate font-semibold ${isCurrent ? "text-gold" : ""}`}>{recTitle(r)}</span>
                      <span className="truncate text-sm text-muted md:hidden">
                        {t(filterLabel(r))}
                        {sub ? `${comma}${sub}` : ""}
                      </span>
                      {sub && <span className="hidden truncate text-sm text-muted md:block">{sub}</span>}
                    </Link>
                    <span className="hidden w-28 shrink-0 truncate text-sm text-muted md:block">{t(filterLabel(r))}</span>
                    <span className="hidden w-16 shrink-0 text-end text-sm tabular-nums text-muted sm:block">{formatDuration(r.durationSec)}</span>
                    <button
                      type="button"
                      onClick={() => fav.toggle(r.id)}
                      aria-pressed={liked}
                      aria-label={t(liked ? "إزالة من المفضلة" : "إضافة إلى المفضلة")}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${liked ? "text-[#E5636B]" : "text-muted hover:text-text"}`}
                    >
                      <HeartIcon filled={liked} className="h-5 w-5" />
                    </button>
                    {isSaved && (
                      <button
                        type="button"
                        onClick={() => {
                          void removeOffline(r.id);
                          toast(t("اتشالت من الجهاز"));
                        }}
                        aria-label={t("حذف {x} من الجهاز", { x: recTitle(r) })}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-[#E5636B]"
                      >
                        <XIcon />
                      </button>
                    )}
                    {!readOnly && (
                    <button
                      type="button"
                      onClick={() => pl.removeItem(id, r.id)}
                      aria-label={t("إزالة {x} من القائمة", { x: recTitle(r) })}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-[#E5636B]"
                    >
                      <XIcon />
                    </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * سحب وإفلات من غير مكتبات: بيشتغل بالماوس والصباع (Pointer Events) من علامة ⋮⋮ بس،
 * فالسكرول العادي في باقي الصف مبيتأثرش. الصف المسحوب بيتحرك مع الإيد، واللي بينه وبين مكانه الجديد بيوسّعوله،
 * ولو قرّبت من أول أو آخر الشاشة الصفحة بتسكرول لوحدها.
 */
function useDragReorder(count: number, onDrop: (from: number, to: number) => void) {
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const [state, setState] = useState<{ from: number; over: number; dy: number; h: number } | null>(null);
  const ref = useRef<{ from: number; over: number; startY: number; mids: number[]; h: number; clientY: number; raf: number } | null>(null);

  const update = () => {
    const d = ref.current;
    if (!d) return;
    const dy = d.clientY + window.scrollY - d.startY;
    const center = d.mids[d.from] + dy;
    let over = d.from;
    for (let i = d.from + 1; i < d.mids.length; i++) if (center > d.mids[i]) over = i;
    for (let i = d.from - 1; i >= 0; i--) if (center < d.mids[i]) over = i;
    d.over = over;
    setState({ from: d.from, over, dy, h: d.h });
  };

  // سكرول تلقائي قرب أطراف الشاشة (تحت فيه المشغّل وشريط التابات)
  const loop = () => {
    const d = ref.current;
    if (!d) return;
    const edgeTop = 90;
    const edgeBottom = window.innerHeight - 170;
    if (d.clientY < edgeTop) window.scrollBy(0, -Math.ceil((edgeTop - d.clientY) / 6));
    else if (d.clientY > edgeBottom) window.scrollBy(0, Math.ceil((d.clientY - edgeBottom) / 6));
    update();
    d.raf = requestAnimationFrame(loop);
  };

  const finish = (drop: boolean) => {
    const d = ref.current;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    ref.current = null;
    setState(null);
    if (drop && d.over !== d.from) onDrop(d.from, d.over);
  };

  useEffect(
    () => () => {
      if (ref.current) cancelAnimationFrame(ref.current.raf);
    },
    [],
  );

  return {
    rows,
    state,
    start: (e: React.PointerEvent<HTMLElement>, index: number) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const sy = window.scrollY;
      const rects = Array.from({ length: count }, (_, i) => rows.current[i]?.getBoundingClientRect());
      if (rects.some((r) => !r)) return;
      const mids = rects.map((r) => r!.top + sy + r!.height / 2);
      // ارتفاع الصف + المسافة بين الصفوف (gap-1)
      const h = rects[index]!.height + 4;
      ref.current = { from: index, over: index, startY: e.clientY + sy, mids, h, clientY: e.clientY, raf: 0 };
      setState({ from: index, over: index, dy: 0, h });
      ref.current.raf = requestAnimationFrame(loop);
    },
    move: (e: React.PointerEvent) => {
      if (!ref.current) return;
      ref.current.clientY = e.clientY;
    },
    end: () => finish(true),
    cancel: () => finish(false),
    styleFor: (i: number): React.CSSProperties | undefined => {
      if (!state) return undefined;
      const { from, over, dy, h } = state;
      if (i === from) return { transform: `translateY(${dy}px)`, transition: "none" };
      let shift = 0;
      if (from < over && i > from && i <= over) shift = -h;
      if (over < from && i >= over && i < from) shift = h;
      return { transform: shift ? `translateY(${shift}px)` : undefined, transition: "transform 150ms ease" };
    },
  };
}

const ShuffleIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
  </svg>
);
const DotsIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
    <circle cx="12" cy="5" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="12" cy="19" r="1.8" />
  </svg>
);
const GripIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
    <circle cx="9" cy="6" r="1.5" />
    <circle cx="15" cy="6" r="1.5" />
    <circle cx="9" cy="12" r="1.5" />
    <circle cx="15" cy="12" r="1.5" />
    <circle cx="9" cy="18" r="1.5" />
    <circle cx="15" cy="18" r="1.5" />
  </svg>
);
const XIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
const DownloadIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </svg>
);
const CheckIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12l5 5L20 7" />
  </svg>
);
const ShareIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
  </svg>
);
const PlusIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
