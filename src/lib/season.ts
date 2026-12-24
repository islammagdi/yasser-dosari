/**
 * وضع رمضان: الموقع بيقلب لوحده أول ما يدخل رمضان، ويرجع للنسخة العادية أول ما يخلص.
 *
 * الحساب بيحصل في المتصفح (مش في السيرفر)، عشان الصفحات الثابتة متتجمدش على تاريخ الـ build.
 * - التاريخ: تقويم أم القرى بتوقيت مكة.
 * - "الليلة" بتبدأ من المغرب: بعد ٦ مساءً بتوقيت مكة بنعتبر إننا في اليوم الهجري اللي بعده.
 *   يعني وضع رمضان بيشتغل من مغرب آخر يوم في شعبان (ليلة أول تراويح)،
 *   وبيقفل مغرب آخر يوم في رمضان (ليلة العيد، مفيش تراويح).
 * - للتجربة: ?season=ramadan أو ?season=eid أو ?season=regular بتتحفظ في المتصفح، و ?season=auto بترجع للحساب التلقائي.
 * - لوحة التحكم (وضع رمضان) تقدر تشغّل رمضان أو تقفله لكل الناس بدل الحساب التلقائي.
 */

export const SEASON_KEY = "yd-season";
export type Season = "regular" | "ramadan";
/** اختيار لوحة التحكم: تلقائي بالتقويم، أو رمضان/عادي لكل الناس */
export type SeasonMode = "auto" | "ramadan" | "regular";
export const SEASON_MODES: SeasonMode[] = ["auto", "ramadan", "regular"];

/** لون شريط المتصفح في وضع رمضان (نفس خلفية الوضع الغامق) */
export const RAMADAN_THEME_COLOR = "#0D1512";

/**
 * بيشتغل في <head> قبل أول رسم: بيحط data-season على <html>، وفي العيد data-eid كمان.
 * الترتيب: معاينة الشخص نفسه (?season=) ← اختيار لوحة التحكم ← التقويم.
 * العيد (أول يومين في شوال) بيبقى بشكل رمضان الليلي، والرئيسية بتعرض صفحة العيد.
 */
export function seasonInitScript(mode: SeasonMode = "auto"): string {
  const m = SEASON_MODES.includes(mode) ? mode : "auto";
  return `try{var K="${SEASON_KEY}",A="${m}",q=new URLSearchParams(location.search).get("season");if(q==="auto")localStorage.removeItem(K);else if(q==="ramadan"||q==="regular"||q==="eid")localStorage.setItem(K,q);var s=localStorage.getItem(K);if(s!=="ramadan"&&s!=="regular"&&s!=="eid"){if(A!=="auto")s=A;else{var d=new Date(Date.now()+9*36e5),p=new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn",{timeZone:"UTC",month:"numeric",day:"numeric"}).formatToParts(d),mo=0,da=0;p.forEach(function(x){if(x.type==="month")mo=+x.value;if(x.type==="day")da=+x.value});s=mo===9?"ramadan":mo===10&&da<=2?"eid":"regular"}}if(s==="ramadan"||s==="eid"){var h=document.documentElement;h.dataset.season="ramadan";if(s==="eid")h.dataset.eid="1";var t=document.querySelector('meta[name="theme-color"]');if(t)t.content="${RAMADAN_THEME_COLOR}"}}catch(e){}`;
}

/** نفس الحساب التلقائي في الكود (للوحة التحكم): رمضان، أو العيد، أو عادي */
export function seasonAt(now: Date): Season | "eid" {
  // +٣ ساعات توقيت مكة، و+٦ كمان عشان الليلة تبدأ من المغرب
  const shifted = new Date(now.getTime() + 9 * 3_600_000);
  const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { timeZone: "UTC", month: "numeric", day: "numeric" }).formatToParts(shifted);
  const m = Number(parts.find((x) => x.type === "month")?.value);
  const d = Number(parts.find((x) => x.type === "day")?.value);
  return m === 9 ? "ramadan" : m === 10 && d <= 2 ? "eid" : "regular";
}
