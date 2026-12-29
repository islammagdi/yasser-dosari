import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, cookieOptions, makeToken, readToken } from "@/lib/admin/session";

/**
 * ١) اللغة: كل صفحات الموقع تحت app/[lang].
 *    - الروابط العربي زي ما هي (/fard) وبتتحوّل داخليًا لـ /ar/fard من غير ما الرابط يتغير.
 *    - الإنجليزي تحت /en/... ومش محتاج تحويل.
 *    - /ar/... بيتحوّل للرابط من غير /ar، عشان كل صفحة ليها رابط واحد.
 * ٢) اللوحة: لو الجلسة انتهت بنحوّل لصفحة الدخول، ولو لسه شغالة بنمدّها ساعة كمان (طالما ما عدّتش ١٢ ساعة من الدخول).
 */
/** اللغة اتنقلت لـ next.config.mjs (من غير CPU)، والـ middleware بقى للوحة التحكم بس */
export async function middleware(req: NextRequest) {
  return admin(req);
}

/**
 * اللوحة بتفتح من الدومين الأساسي بس (dosari-quran.com و www)، أو من الجهاز نفسه وانت بتجرّب.
 * أي رابط تاني للـ Worker (workers.dev أو روابط التجربة) بيرجّع «الصفحة مش موجودة» حتى صفحة الدخول،
 * عشان حماية Cloudflare Access اللي على الدومين متتلفّش من رابط تاني.
 */
function adminHostAllowed(req: NextRequest): boolean {
  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  if (host === "localhost" || host === "127.0.0.1") return true;
  let site = "";
  try {
    site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").hostname.toLowerCase();
  } catch {
    /* من غير دومين متظبط: الجهاز بس */
  }
  // الدومين مكتوب هنا كمان، عشان لو متغيّر البيلد مش موجود اللوحة متقفلش في وشّك
  const bases = new Set(["dosari-quran.com", site.replace(/^www\./, "")].filter(Boolean));
  return [...bases].some((d) => host === d || host === `www.${d}`);
}

async function admin(req: NextRequest) {
  if (!adminHostAllowed(req)) return new NextResponse("Not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  if (req.nextUrl.pathname.startsWith("/admin/login")) return NextResponse.next();
  const session = await readToken(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!session) {
    const url = new URL("/admin/login", req.url);
    if (req.cookies.get(ADMIN_COOKIE)) url.searchParams.set("expired", "1");
    const res = NextResponse.redirect(url);
    res.cookies.delete(ADMIN_COOKIE);
    return res;
  }
  const res = NextResponse.next();
  const token = await makeToken(session.issued);
  if (token) res.cookies.set(ADMIN_COOKIE, token, cookieOptions);
  return res;
}

/**
 * كل حاجة ما عدا: الـ API، وملفات Next، والملفات اللي ليها امتداد (صور، sw.js، robots.txt، ...)،
 * والتقويم (imamate.ics).
 */
export const config = {
  matcher: ["/admin/:path*"],
};
