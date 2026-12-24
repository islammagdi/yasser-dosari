/* eslint-disable @next/next/no-img-element -- مكتبة صور المشاركة بتفهم <img> بس */
import { ImageResponse } from "next/og";
import { ramadanNights } from "@/lib/api/mock";
import { listRecordings } from "@/lib/cachedData";
import { toArabicDigits } from "@/lib/format";
import { IMAMATE_PRAYER_LABELS } from "@/lib/imamate";
import { OG_LOGO, ogFonts } from "@/lib/og/assets";
import { shapeArabic, visualWord } from "@/lib/og/shape";
import { nightItems, nightRecordings } from "@/lib/ramadanNights";
import { SHEIKH_ARCH_NIGHT } from "@/lib/og/sheikhArch";

/**
 * صورة المشاركة لصفحة الليلة (واتساب وتليجرام): قوس الهيرو بصورة الشيخ والهلال، و«ليلة ٢٧ رمضان ١٤٤٨».
 */
export const alt = "ليلة من ليالي رمضان بصوت الشيخ ياسر الدوسري";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 21600;

const C = { bg: "#0D1512", arch: "#0F241D", cream: "#F4EEE1", muted: "#A3B1A9", gold: "#CDAA62", goldSoft: "#E7CD94" };

/** نفس حل صورة التلاوة: كل كلمة لوحدها في صف بيبدأ من اليمين، والحروف متشكّلة مسبقًا */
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

const STARS = `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="460" height="550">
<defs><pattern id="p" width="70" height="70" patternUnits="userSpaceOnUse"><g fill="none" stroke="${C.goldSoft}" stroke-width="0.8" opacity="0.1"><path d="M17.5 17.5h35v35h-35z"/><path d="M35 10.2 59.8 35 35 59.8 10.2 35z"/></g></pattern></defs>
<rect width="460" height="550" fill="url(#p)"/>
<g fill="#F3E2B8"><circle cx="120" cy="40" r="1.6" opacity=".8"/><circle cx="300" cy="70" r="1.2" opacity=".6"/><circle cx="380" cy="150" r="1.6" opacity=".7"/><circle cx="230" cy="30" r="1.2" opacity=".5"/><circle cx="420" cy="90" r="1.2" opacity=".6"/></g>
<circle cx="96" cy="270" r="90" fill="#E7CD94" opacity="0.08"/>
<path transform="translate(44 214) scale(0.87)" d="M84 96A48 48 0 1 1 72 18a38 38 0 1 0 12 78z" fill="#F3E2B8"/>
<g fill="#163329"><path d="M0 550V470h33v-17c0-12 10-22 22-22s22 10 22 22v17h33V550z"/><path d="M99 550V390l5-25 5 25v160z"/><path d="M345 550V380l5-28 5 28v170z"/><path d="M362 550V475h98v75z"/></g>
<g fill="#0B1713"><path d="M0 550V490h460v60z"/><path d="M49 490V400l6-30 6 30v90z"/><path d="M399 490V400l6-30 6 30v90z"/><path d="M164 490v-33c0-36 30-66 66-66s66 30 66 66v33z"/></g>
</svg>`)}`;


export default async function Image({ params }: { params: { year: string; night: string } }) {
  const year = Number(params.year);
  const night = Number(params.night);
  const [schedule, taraweeh] = await Promise.all([ramadanNights(), listRecordings({ category: "taraweeh" })]);
  const recs = nightRecordings(taraweeh, { year, night });
  const items = nightItems(schedule, recs, { year, night });
  const prayers = [...new Set(items.flatMap((it) => (it.prayer ? [IMAMATE_PRAYER_LABELS[it.prayer]] : [])))];
  const minutes = Math.round(recs.reduce((s, r) => s + (r.durationSec ?? 0), 0) / 60);
  const chips = [night >= 21 ? "العشر الأواخر" : "", night >= 21 && night % 2 ? "ليلة وتر" : ""].filter(Boolean).join(" · ");
  const line = [prayers.length ? `${prayers.join(" و")} من المسجد الحرام` : "من المسجد الحرام", minutes ? `${toArabicDigits(minutes)} دقيقة` : ""]
    .filter(Boolean)
    .join(" · ");

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: C.bg, fontFamily: "Plex, PlexLatin", color: C.cream }}>
        {/* القوس */}
        <div
          style={{
            position: "absolute",
            left: 60,
            top: 40,
            width: 460,
            height: 550,
            display: "flex",
            overflow: "hidden",
            borderRadius: "230px 230px 32px 32px",
            border: "1px solid rgba(231,205,148,0.4)",
            background: C.arch,
          }}
        >
          <img alt="" src={SHEIKH_ARCH_NIGHT} width={460} height={440} style={{ position: "absolute", top: 0, left: 0 }} />
          <img alt="" src={STARS} width={460} height={550} style={{ position: "absolute", top: 0, left: 0 }} />
        </div>

        {/* الكلام */}
        <div style={{ position: "absolute", right: 72, top: 60, bottom: 56, width: 560, display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-end" }}>
          <img alt="" src={OG_LOGO} width={216} height={54} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
            {chips && <Rtl text={chips} style={{ fontSize: 26, fontWeight: 600, color: C.gold }} />}
            <Rtl text={`ليلة ${toArabicDigits(night)}`} style={{ fontSize: 132, fontWeight: 600, color: C.goldSoft, lineHeight: 1.1 }} />
            <Rtl text={`رمضان ${toArabicDigits(year)}`} style={{ fontSize: 64, fontWeight: 600, color: C.cream, lineHeight: 1.1 }} />
          </div>
          <Rtl text={line} style={{ fontSize: 26, color: C.muted }} />
        </div>
      </div>
    ),
    { ...size, fonts: ogFonts() },
  );
}
