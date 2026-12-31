import { playlistTone } from "@/lib/playlistCover";

/**
 * كوفر قايمة الزائر: تدرّج غامق بلون ثابت للقايمة + الزخرفة + اسمها بخط العناوين.
 * بيتستخدم في كروت الرئيسية وصفحة القوايم وصفحة القايمة نفسها.
 * children: اللي بيتحط تحت الاسم (عدد التلاوات وزرار التشغيل في الكروت).
 */
export function PlaylistCover({
  id,
  name,
  className = "",
  nameClassName = "text-3xl",
  favorites = false,
  saved = false,
  hero = false,
  style,
  image,
  children,
}: {
  id: string;
  name: string;
  className?: string;
  nameClassName?: string;
  /** كوفر المفضلة الثابت: نبيتي وردي وقلب كبير بدل الزخرفة */
  favorites?: boolean;
  /** غلاف من عند الزائر: بيغطي الكوفر كله، ومن غير اسم فوقه */
  image?: string;
  /** كوفر المحفوظات الثابت: أخضر غامق وسهم تحميل كبير */
  saved?: boolean;
  /** الكوفر المالي أعلى الصفحة على الموبايل: من غير اسم (الاسم مكتوب تحته)، والأيقونة كبيرة في النص */
  hero?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const icon = hero
    ? "absolute left-1/2 top-[42%] -z-10 h-[38%] w-[38%] -translate-x-1/2 -translate-y-1/2"
    : null;
  return (
    <div
      style={style}
      className={`relative isolate flex flex-col justify-between overflow-hidden bg-gradient-to-b p-6 ring-1 ring-inset ring-[#F1EEE6]/10 text-[#F1EEE6] ${favorites ? "from-[#7A2338] to-[#35101C]" : saved ? "from-[#1E4A3C] to-[#0B1F18]" : playlistTone(id)} ${className}`}
    >
      {image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/10 via-transparent to-black/25" />
        </>
      ) : favorites ? (
        <svg aria-hidden viewBox="0 0 24 24" className={`${icon ?? "absolute -bottom-[12%] -end-[10%] -z-10 h-[78%] w-[78%]"} text-[#F1EEE6]/[0.13]`} fill="currentColor">
          <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.8 1.2 5.3 3 1.5-1.8 3.2-3 5.3-3 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21Z" />
        </svg>
      ) : saved ? (
        <>
          <span aria-hidden className="pattern-stars absolute inset-0 -z-10 opacity-[0.22]" />
          <svg aria-hidden viewBox="0 0 24 24" className={`${icon ?? "absolute -bottom-[3%] -end-[3%] -z-10 h-[50%] w-[50%]"} text-[#E7CD94]/[0.22]`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
          </svg>
        </>
      ) : (
        <>
          <span aria-hidden className="pattern-stars absolute inset-0 -z-10 opacity-[0.22]" />
          {/* أيقونة كبيرة باهتة في الركن زي قلب المفضلة، عشان الكوفر يبان على الخلفية الغامقة */}
          <svg aria-hidden viewBox="0 0 24 24" className={`${icon ?? "absolute -bottom-[3%] -end-[3%] -z-10 h-[50%] w-[50%]"} text-[#E7CD94]/[0.2]`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M3 6h12M3 11h12M3 16h7" />
            <path d="M15 19.5V12l6-1.5v7.5" />
            <circle cx="13" cy="19.5" r="2" fill="currentColor" />
            <circle cx="19" cy="18" r="2" fill="currentColor" />
          </svg>
        </>
      )}
      {/* بغلاف من عند الزائر: الصورة بس، والاسم للقارئ الآلي */}
      {image || hero ? <span className="sr-only">{name}</span> : <span className={`line-clamp-3 break-words font-ruqaa font-bold leading-[1.2] ${nameClassName}`}>{name}</span>}
      {children}
    </div>
  );
}
