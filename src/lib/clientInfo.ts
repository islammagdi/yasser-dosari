/**
 * عنوان الزائر وبلده من الـ headers، بطريقة شغالة على Vercel وCloudflare مع بعض.
 * - Cloudflare بيبعت cf-connecting-ip وcf-ipcountry.
 * - Vercel بيبعت x-forwarded-for وx-real-ip وx-vercel-ip-country.
 * (req.ip وreq.geo اتشالوا من Next 15، فمبنعتمدش عليهم.)
 */
type HeaderBag = { get(name: string): string | null };

export function clientIp(h: HeaderBag, fallback = "0"): string {
  return h.get("cf-connecting-ip")?.trim() || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip")?.trim() || fallback;
}

export function clientCountry(h: HeaderBag): string | undefined {
  const c = h.get("cf-ipcountry") ?? h.get("x-vercel-ip-country");
  // XX = مش معروف، T1 = شبكة Tor
  return c && c !== "XX" && c !== "T1" ? c : undefined;
}
