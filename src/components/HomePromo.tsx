"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import { useFavorites } from "@/lib/useFavorites";
import { usePlaylists } from "@/lib/usePlaylists";
import { useRadioSeen } from "@/lib/useRadioSeen";
import { RadioCard } from "./RadioCard";
import { useSync } from "./SyncProvider";
import { DevicesIcon } from "./icons";

/**
 * مكان الإعلان اللي فوق الهيرو: بيعرض اللي يهم الزائر ده بس.
 * - عنده مفضلة أو قوايم ولسه ما ربطش أجهزته ← «اربط أجهزتك»
 * - لسه ما شغّلش الإذاعة ← إعلان الإذاعة
 * - غير كده ← ولا حاجة، والهيرو يطلع أول الصفحة
 * القرار بيتاخد بعد ما الصفحة تفتح (بيانات الزائر على جهازه)، فقبلها المكان فاضي.
 */
export function HomePromo() {
  const fav = useFavorites();
  const lists = usePlaylists();
  const radioSeen = useRadioSeen();
  const { linked } = useSync();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || !fav.ready || !lists.ready || linked === null) return null;
  const hasSaved = fav.ids.length > 0 || lists.lists.length > 0;
  if (hasSaved && !linked) return <SyncPromo />;
  if (!radioSeen) return <RadioCard />;
  return null;
}

function SyncPromo() {
  const { t } = useL();
  const { open } = useSync();
  return (
    <section className="relative z-10 overflow-hidden rounded-[2rem] border border-gold/30 bg-raised/70 bg-gradient-to-l from-accent/15 via-accent/5 to-gold/10 p-5 shadow-float backdrop-blur-md sm:p-7">
      <DevicesIcon className="pointer-events-none absolute -end-8 -top-8 h-48 w-48 text-gold/10 sm:h-60 sm:w-60" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="w-fit rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-gold">{t("جديد")}</span>
          <h2 className="font-display text-2xl font-bold leading-snug sm:text-[28px]">{t("قوايمك ومفضلتك على كل أجهزتك")}</h2>
          <p className="text-[15px] leading-relaxed text-muted sm:text-base">
            {t("اربط موبايلك واللابتوب بكود من ٦ أرقام، وأي حاجة تحفظها على واحد تلاقيها على التاني. من غير حساب ولا باسوورد.")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => open("share")}
          className="flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-6 font-semibold text-[#fff] shadow-float transition-transform hover:scale-[1.03] active:scale-95 dark:text-accent-ink"
        >
          <DevicesIcon className="h-5 w-5" />
          {t("اربط أجهزتك")}
        </button>
      </div>
    </section>
  );
}

/** شريط صغير فوق قوائم التشغيل: أول مكان الزائر هيدوّر فيه على قوايمه من جهاز تاني */
export function PlaylistsSyncStrip() {
  const { t } = useL();
  const { linked, open } = useSync();
  if (linked !== false) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-raised px-4 py-3">
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent dark:text-gold">
        <DevicesIcon className="h-5 w-5" />
      </span>
      <p className="min-w-0 flex-1 text-[15px]">{t("عندك موبايل أو لابتوب تاني؟ اربطه وخلّي قوايمك معاك.")}</p>
      <button type="button" onClick={() => open("share")} className="min-h-10 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink hover:bg-accent-hover">
        {t("اربط")}
      </button>
    </div>
  );
}
