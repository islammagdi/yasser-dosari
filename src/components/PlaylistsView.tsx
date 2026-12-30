"use client";

import { EmptyState } from "./EmptyState";

import { PlaylistsSyncStrip } from "./HomePromo";
import { useL } from "@/lib/i18n/client";
import Link, { useRouter } from "@/lib/i18n/nav";
import { useEffect, useState } from "react";
import { usePlaylists } from "@/lib/usePlaylists";
import { useFavorites } from "@/lib/useFavorites";
import { isPlayable } from "@/lib/labels";
import { listTotalLabel } from "@/lib/playlistCover";
import { usePlayer } from "./PlayerProvider";
import { PlaylistCover } from "./PlaylistCover";
import { PauseIcon, PlayIcon } from "./icons";

/** صفحة قوائم التشغيل: إنشاء قايمة، وكروت القوايم بالكوفرز (المفضلة دايمًا الأول)، وكل كارت بيفتح صفحة القايمة */
export function PlaylistsView() {
  const l = useL();
  const { t } = l;
  const pl = usePlaylists();
  const fav = useFavorites();
  const favCount = fav.ids.filter((x) => !x.startsWith("clip-")).length;
  const p = usePlayer();
  const router = useRouter();
  const [name, setName] = useState("");

  // روابط قديمة (/playlists#pl-abc) ← صفحة القايمة نفسها
  useEffect(() => {
    if (!pl.ready) return;
    const id = window.location.hash.match(/^#pl-(.+)$/)?.[1];
    if (id && pl.lists.some((x) => x.id === id)) router.replace(`/playlists/${id}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pl.ready]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{t("قوائم التشغيل")}</h1>
        <p className="text-lg text-muted">{t("رتّب التلاوات التي تحبها في قوائم، مثل «قيام الليل» أو «تلاوات مؤثرة». القوائم محفوظة على جهازك.")}</p>
      </div>
      <PlaylistsSyncStrip />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const id = pl.create(name);
          setName("");
          router.push(`/playlists/${id}`);
        }}
        className="flex max-w-lg gap-2"
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("اسم القائمة الجديدة")}
          aria-label={t("اسم القائمة الجديدة")}
          className="min-h-12 min-w-0 flex-1 rounded-full border border-line-strong bg-ink px-5 text-text"
        />
        <button type="submit" disabled={!name.trim()} className="min-h-12 rounded-full bg-accent px-6 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40">
          {t("إنشاء")}
        </button>
      </form>

      {pl.ready && (
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {/* المفضلة: قايمة ثابتة، أول كارت دايمًا */}
          <li className="relative">
            <PlaylistCover id="favorites" name={t("المفضلة")} favorites className="aspect-square rounded-[24px] p-4 transition-transform hover:-translate-y-0.5 sm:p-6" nameClassName="text-4xl sm:text-5xl">
              <span className="text-[12px] text-[#F1EEE6]/80 sm:text-[13px]">
                {favCount ? l.recitationsLabel(favCount) : t("اضغط ♥ على أي تلاوة لتظهر هنا")}
              </span>
            </PlaylistCover>
            <Link href="/favorites" aria-label={t("المفضلة")} className="absolute inset-0 rounded-[24px]" />
          </li>
          {pl.lists.map((x) => {
            const playable = x.items.filter(isPlayable);
            const inThis = !!p.current && x.items.some((r) => r.id === p.current!.id);
            const playingNow = inThis && p.isPlaying;
            return (
              <li key={x.id} className="relative">
                <PlaylistCover id={x.id} name={x.name} image={x.cover} className="aspect-square rounded-[24px] p-4 transition-transform hover:-translate-y-0.5 sm:p-6" nameClassName="text-4xl sm:text-5xl">
                  <div className="flex items-end justify-between gap-2">
                    <span className="text-[12px] text-[#F1EEE6]/75 sm:text-[13px]">{listTotalLabel(x.items, l)}</span>
                    {playable.length > 0 && (
                      <button
                        type="button"
                        onClick={() => (inThis ? p.toggle() : p.playQueue(playable, 0))}
                        aria-label={t(playingNow ? "إيقاف قايمة {name}" : "تشغيل قايمة {name}", { name: x.name })}
                        className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 backdrop-blur transition-colors hover:bg-white/25"
                      >
                        {playingNow ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
                      </button>
                    )}
                  </div>
                </PlaylistCover>
                <Link href={`/playlists/${x.id}`} aria-label={x.name} className="absolute inset-0 rounded-[24px]" />
              </li>
            );
          })}
        </ul>
      )}
      {pl.ready && pl.lists.length === 0 && (
        <EmptyState icon="list" title={t("لسه معندكش قوايم")} body={t("أنشئ قائمة من هنا، أو افتح أي تلاوة واضغط زر «إضافة إلى قائمة».")} />
      )}
    </div>
  );
}
