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
  children,
}: {
  id: string;
  name: string;
  className?: string;
  nameClassName?: string;
  /** كوفر المفضلة الثابت: نبيتي وردي وقلب كبير بدل الزخرفة */
  favorites?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`relative isolate flex flex-col justify-between overflow-hidden bg-gradient-to-b p-6 text-[#F1EEE6] ${favorites ? "from-[#7A2338] to-[#35101C]" : playlistTone(id)} ${className}`}
    >
      {favorites ? (
        <svg aria-hidden viewBox="0 0 24 24" className="absolute -bottom-[12%] -end-[10%] -z-10 h-[78%] w-[78%] text-[#F1EEE6]/[0.13]" fill="currentColor">
          <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.8 1.2 5.3 3 1.5-1.8 3.2-3 5.3-3 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21Z" />
        </svg>
      ) : (
        <span aria-hidden className="pattern-stars absolute inset-0 -z-10 opacity-[0.16]" />
      )}
      <span className={`line-clamp-3 break-words font-ruqaa font-bold leading-[1.2] ${nameClassName}`}>{name}</span>
      {children}
    </div>
  );
}
