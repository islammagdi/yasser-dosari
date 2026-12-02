import { ImageResponse } from "next/og";
import { toArabicDigits } from "@/lib/format";
import { OG_LOGO, ogFonts } from "@/lib/og/assets";
import { shapeArabic, visualWord } from "@/lib/og/shape";
import { playlistTone } from "@/lib/playlistCover";
import { decodeShare } from "@/lib/playlistShare.server";
import { siteUrl } from "@/lib/site";

/**
 * صورة المشاركة للقايمة المشتركة (واتساب وغيره): اسم القايمة بلون كوفرها، وعدد التلاوات.
 * بتتولد أول مرة اللينك يتفتح وبعدين بتتخزن.
 */
export const alt = "قائمة تشغيل من تلاوات الشيخ ياسر الدوسري";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 86400;

const CREAM = "#F4EEE1";
const GOLD = "#CDAA62";
const GOLD_SOFT = "#E7CD94";

/** نفس فكرة صورة التلاوة: كل كلمة لوحدها في صف بيبدأ من اليمين، والحروف متشكّلة مسبقًا */
function Rtl({ text, style }: { text: string; style: React.CSSProperties }) {
  const words = shapeArabic(text).split(/\s+/).filter(Boolean).map(visualWord);
  return (
    <div style={{ display: "flex", flexDirection: "row-reverse", flexWrap: "wrap", ...style }}>
      {words.map((w, i) => (
        <span key={i} style={{ marginLeft: "0.26em" }}>
          {w}
        </span>
      ))}
    </div>
  );
}

const count = (n: number) => (n === 1 ? "تلاوة واحدة" : n === 2 ? "تلاوتين" : `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? "تلاوات" : "تلاوة"}`);

export default async function Image({ params }: { params: { data: string } }) {
  const s = decodeShare(params.data);
  const name = s?.n ?? "قائمة تشغيل";
  // لون الكوفر نفسه (أول لون في التدرّج)
  const bg = playlistTone(s?.k ?? "shared").match(/#[0-9A-Fa-f]{6}/)?.[0] ?? "#163C30";
  const host = siteUrl.replace(/^https?:\/\//, "");
  const big = name.length > 22 ? 64 : 84;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          justifyContent: "space-between",
          padding: "70px 80px 64px",
          background: bg,
          fontFamily: "Plex, PlexLatin",
          color: CREAM,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- مكتبة صور المشاركة بتفهم <img> بس */}
        <img alt="" src={OG_LOGO} width={240} height={60} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", width: "100%" }}>
          <Rtl text="قائمة تشغيل" style={{ fontSize: 32, color: GOLD, marginBottom: 12 }} />
          <Rtl text={name.slice(0, 60)} style={{ fontSize: big, fontWeight: 600, lineHeight: 1.25, width: "100%" }} />
          {s && <Rtl text={count(s.i.length)} style={{ fontSize: 36, color: GOLD_SOFT, marginTop: 14 }} />}
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          <div style={{ fontSize: 24, color: CREAM, opacity: 0.7, fontFamily: "PlexLatin" }}>{host}</div>
          <div style={{ width: 56, height: 2, background: GOLD, marginLeft: 18 }} />
        </div>
      </div>
    ),
    { ...size, fonts: ogFonts() },
  );
}
