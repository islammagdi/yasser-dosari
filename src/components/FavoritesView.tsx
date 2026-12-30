"use client";

import { useL } from "@/lib/i18n/client";
import type { ClipCard } from "./ClipOfDay";
import Link from "@/lib/i18n/nav";
import { useMemo } from "react";
import type { Recording } from "@/types";
import { useFavorites } from "@/lib/useFavorites";
import { PlaylistDetail } from "./PlaylistDetail";

/**
 * المفضلة: قايمة ثابتة جوه «قوائم التشغيل» بنفس شكل صفحة القايمة.
 * بيطابق الـ ids المحفوظة في المتصفح مع التسجيلات، والأحدث إضافة الأول.
 */
export function FavoritesView({ all, clips = [] }: { all: Recording[]; clips?: ClipCard[] }) {
  const { t } = useL();
  const { ids } = useFavorites();

  const items = useMemo(() => {
    const byId = new Map(all.map((r) => [r.id, r]));
    return [...ids]
      .reverse()
      .map((id) => byId.get(id))
      .filter((r): r is Recording => !!r);
  }, [all, ids]);

  // المقتطفات المحفوظة (ids بتبدأ بـ clip-)، الأحدث حفظًا الأول
  const savedClips = useMemo(() => {
    const byId = new Map(clips.map((c) => [c.id, c]));
    return [...ids]
      .reverse()
      .map((id) => byId.get(id))
      .filter((c): c is ClipCard => !!c);
  }, [clips, ids]);

  const clipsSection = savedClips.length > 0 && (
    <section aria-labelledby="saved-clips-title" className="flex flex-col gap-3">
      <h2 id="saved-clips-title" className="font-display text-2xl font-bold">
        
        {t("مقتطفات محفوظة")}
      </h2>
      <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {savedClips.map((c) => (
          <li key={c.id} className="w-28 shrink-0">
            <Link href={`/clips?c=${c.id}&fav=1`} className="flex flex-col gap-1.5">
              <span className="aspect-[9/16] overflow-hidden rounded-2xl bg-fg/5">
                {c.poster && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.poster} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
              </span>
              <span className="line-clamp-2 text-sm">{c.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

  return <PlaylistDetail favorites={{ items, top: clipsSection || undefined }} />;
}
