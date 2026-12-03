/* eslint-disable @next/next/no-img-element -- مكتبة الصور بتفهم <img> بس */
import { ImageResponse } from "next/og";
import { toArabicDigits } from "@/lib/format";
import { hijriOf } from "@/lib/imamate";
import { OG_LOGO, ogFonts } from "@/lib/og/assets";
import { shapeArabic, visualWord } from "@/lib/og/shape";
import { siteUrl } from "@/lib/site";
import { SHEIKH_ARCH_EID } from "@/lib/og/sheikhArch";

/**
 * بطاقة تهنئة العيد بمقاس الحالة والستوري (١٠٨٠×١٩٢٠): قوس الهيرو بصورة الشيخ والهلال، و«عيدكم مبارك».
 * زرار «شارك بطاقة التهنئة» في صفحة العيد بيجيبها ويشاركها كصورة. ?y=1448 للسنة.
 */
export const revalidate = 86400;

const C = { bg: "#0D1512", arch: "#0F241D", cream: "#F4EEE1", muted: "#A3B1A9", gold: "#CDAA62", goldSoft: "#E7CD94" };

function Rtl({ text, style }: { text: string; style: React.CSSProperties }) {
  const words = shapeArabic(text).split(/\s+/).filter(Boolean).map(visualWord);
  return (
    <div style={{ display: "flex", flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", ...style }}>
      {words.map((w, i) => (
        <span key={i} style={{ marginLeft: "0.26em" }}>
          {w}
        </span>
      ))}
    </div>
  );
}

const SCENE = `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="820" height="1000">
<defs><pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><g fill="none" stroke="${C.goldSoft}" stroke-width="0.9" opacity="0.1"><path d="M20 20h40v40H20z"/><path d="M40 11.7 68.3 40 40 68.3 11.7 40z"/></g></pattern></defs>
<rect width="820" height="1000" fill="url(#p)"/>
<g fill="#F3E2B8"><circle cx="200" cy="90" r="2.4" opacity=".8"/><circle cx="560" cy="140" r="2" opacity=".6"/><circle cx="680" cy="300" r="2.4" opacity=".7"/><circle cx="410" cy="60" r="1.8" opacity=".5"/><circle cx="120" cy="260" r="1.8" opacity=".5"/><circle cx="740" cy="190" r="1.8" opacity=".6"/></g>
<circle cx="170" cy="560" r="150" fill="#E7CD94" opacity="0.1"/>
<path transform="translate(90 480) scale(1.45)" d="M84 96A48 48 0 1 1 72 18a38 38 0 1 0 12 78z" fill="#F3E2B8"/>
<g fill="#163329"><path d="M0 1000V860h60v-30c0-22 18-40 40-40s40 18 40 40v30h60v140z"/><path d="M180 1000V700l9-46 9 46v300z"/><path d="M620 1000V690l9-50 9 50v310z"/><path d="M650 1000V870h170v130z"/></g>
<g fill="#0B1713"><path d="M0 1000V890h820v110z"/><path d="M88 890V730l10-54 10 54v160z"/><path d="M712 890V730l10-54 10 54v160z"/><path d="M290 890v-60c0-66 54-120 120-120s120 54 120 120v60z"/><path d="M404 710v-36h12v36z"/><circle cx="410" cy="664" r="8"/></g>
<g fill="rgba(255,214,120,.55)"><rect x="40" y="950" width="12" height="18" rx="6"/><rect x="140" y="950" width="12" height="18" rx="6"/><rect x="668" y="950" width="12" height="18" rx="6"/><rect x="768" y="950" width="12" height="18" rx="6"/></g>
</svg>`)}`;


export async function GET(req: Request) {
  const q = Number(new URL(req.url).searchParams.get("y"));
  const h = hijriOf(new Date());
  // العيد في شوال: السنة الهجرية الحالية
  const year = q > 1400 && q < 1600 ? q : h.y;
    const host = siteUrl.replace(/^https?:\/\//, "");

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", position: "relative", background: C.bg, fontFamily: "Plex, PlexLatin", color: C.cream }}>
        {/* القوس */}
        <div
          style={{
            marginTop: 110,
            width: 820,
            height: 1000,
            display: "flex",
            position: "relative",
            overflow: "hidden",
            borderRadius: "410px 410px 48px 48px",
            border: "2px solid rgba(231,205,148,0.4)",
            background: C.arch,
          }}
        >
          <img alt="" src={SHEIKH_ARCH_EID} width={820} height={780} style={{ position: "absolute", top: 0, left: 0 }} />
          <img alt="" src={SCENE} width={820} height={1000} style={{ position: "absolute", top: 0, left: 0 }} />
        </div>

        <div style={{ marginTop: 70, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
          <Rtl text={`عيد الفطر ${toArabicDigits(year)}`} style={{ fontSize: 40, fontWeight: 600, color: C.gold }} />
          <div style={{ display: "flex", flexDirection: "row-reverse", alignItems: "baseline", gap: 28 }}>
            <Rtl text="عيدكم" style={{ fontSize: 150, fontWeight: 600, color: C.cream, lineHeight: 1.1 }} />
            <Rtl text="مبارك" style={{ fontSize: 150, fontWeight: 600, color: C.goldSoft, lineHeight: 1.1 }} />
          </div>
          <Rtl text="تقبّل الله منا ومنكم صالح الأعمال" style={{ fontSize: 46, color: C.goldSoft, width: 900 }} />
        </div>

        <div style={{ position: "absolute", bottom: 80, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <img alt="" src={OG_LOGO} width={288} height={72} />
          <span style={{ fontSize: 30, color: C.muted, fontFamily: "PlexLatin" }}>{host}</span>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: ogFonts() },
  );
}
