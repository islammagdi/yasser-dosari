import type { Recording } from "@/types";
import { PRAYER_LABELS, PRAYER_LABELS_EN } from "@/lib/categories";
import type { L } from "@/lib/i18n";
import { CATEGORY_TONES } from "./libraryTones";

/**
 * غلاف التصميم الجديد (الموبايل): لون القسم ونقشة خفيفة، وكلمة دهبي صغيرة فوق («صلاة»، «ليلة»)،
 * وكلمة كبيرة بالرقعة («العشاء»، «١٥»، «الكهف»). لو التسجيل ليه صورة خاصة بيه، الصورة بتظهر بداله.
 */
export function TextCover({ recording: r, l, className = "", big = false }: { recording: Recording; l: L; className?: string; big?: boolean }) {
  const { sub, word } = coverWords(r, l);
  return (
    <span className={`relative flex flex-col justify-end overflow-hidden bg-gradient-to-br p-2.5 text-start shadow-float ${CATEGORY_TONES[r.category]} ${className}`}>
      <span aria-hidden className="pattern-stars pointer-events-none absolute inset-0 opacity-[0.16]" />
      {r.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- صورة التسجيل نفسه (من يوتيوب أو R2)
        <img src={r.imageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <span className="relative text-[10px] font-semibold leading-[14px] text-[#E7CD94]">{sub}</span>
          <span className={`relative leading-[1.15] text-[#F4EEE1] rtl:font-ruqaa ltr:font-bold ${big ? "text-[28px]" : "text-[24px]"}`}>{word}</span>
        </>
      )}
    </span>
  );
}

export function coverWords(r: Recording, { t, en, toArabicDigits, surahName }: L): { sub: string; word: string } {
  if (r.category === "fard" && r.prayer) return { sub: t("صلاة"), word: en ? PRAYER_LABELS_EN[r.prayer] : PRAYER_LABELS[r.prayer] };
  if (r.category === "taraweeh" && r.night) return { sub: t("ليلة"), word: toArabicDigits(r.night) };
  if (r.surah) return { sub: t("سورة"), word: surahName(r.surah) };
  if (r.category === "lectures") return r.lectureType === "lesson" ? { sub: t("درس"), word: t("درس") } : { sub: t("خطبة"), word: t("الجمعة") };
  return { sub: t("تلاوة"), word: t("نادرة") };
}
