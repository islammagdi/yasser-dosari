"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { isPlayable } from "@/lib/labels";
import { usePlaylists } from "@/lib/usePlaylists";
import { useFavorites } from "@/lib/useFavorites";
import { usePlayer } from "./PlayerProvider";
import { PauseIcon, PlayIcon } from "./icons";
import { PlaylistCover } from "./PlaylistCover";
import { listTotalLabel } from "@/lib/playlistCover";


/**
 * قوايم الزائر في الرئيسية (فوق المقتطفات عشان تبان): كل قايمة بكوفر ثابت ليها، وبتفتح صفحتها.
 * قوايمه هو (محفوظة على جهازه).
 * مبتظهرش غير لو عنده مفضلة أو قايمة فيها تلاوات.
 */
export function HomePlaylists() {
  const lp = useL();
  const { t } = lp;
  const pl = usePlaylists();
  const fav = useFavorites();
  const favCount = fav.ids.filter((x) => !x.startsWith("clip-")).length;
  const p = usePlayer();
  const lists = pl.lists.filter((l) => l.items.length > 0);
  if (!pl.ready || !fav.ready || (lists.length === 0 && favCount === 0)) return null;

  return (
    <section aria-labelledby="my-playlists-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="my-playlists-title" className="font-display text-3xl font-bold sm:text-4xl">
            
            {t("قوايمك")}
          </h2>
          <p className="text-muted">{t("مفضلتك والقوايم اللي عملتها، محفوظة على جهازك.")}</p>
        </div>
        <Link
          href="/playlists"
          className="flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm font-semibold transition-colors hover:border-gold/60 hover:text-gold-soft"
        >
          
          {t("كل القوايم")}
        </Link>
      </div>

      <ul className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        {/* المفضلة الأول (لو فيها تلاوات) */}
        {favCount > 0 && (
          <li className="relative w-[70%] shrink-0 snap-start sm:w-auto">
            <PlaylistCover id="favorites" name={t("المفضلة")} favorites className="h-[220px] rounded-[28px] transition-transform hover:-translate-y-0.5" nameClassName="text-5xl lg:text-[3.4rem]">
              <span className="text-[13px] text-[#F1EEE6]/75">{lp.recitationsLabel(favCount)}</span>
            </PlaylistCover>
            <Link href="/favorites" aria-label={t("المفضلة")} className="absolute inset-0 rounded-[28px]" />
          </li>
        )}
        {lists.map((l) => {
          const playable = l.items.filter(isPlayable);
          const inThis = !!p.current && l.items.some((r) => r.id === p.current!.id);
          const playingNow = inThis && p.isPlaying;
          return (
            <li key={l.id} className="relative w-[70%] shrink-0 snap-start sm:w-auto">
              <PlaylistCover id={l.id} name={l.name} image={l.cover} className="h-[220px] rounded-[28px] transition-transform hover:-translate-y-0.5" nameClassName="text-5xl lg:text-[3.4rem]">
                <div className="flex items-end justify-between gap-3">
                  <span className="text-[13px] text-[#F1EEE6]/75">{listTotalLabel(l.items, lp)}</span>
                  <button
                    type="button"
                    onClick={() => (inThis ? p.toggle() : p.playQueue(playable, 0))}
                    disabled={!playable.length}
                    aria-label={t(playingNow ? "إيقاف قايمة {name}" : "تشغيل قايمة {name}", { name: l.name })}
                    className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 backdrop-blur transition-colors hover:bg-white/25 disabled:opacity-40"
                  >
                    {playingNow ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
                  </button>
                </div>
              </PlaylistCover>
              {/* الكارت كله بيفتح صفحة القايمة، وزرار التشغيل فوقه */}
              <Link href={`/playlists/${l.id}`} aria-label={l.name} className="absolute inset-0 rounded-[28px]" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
