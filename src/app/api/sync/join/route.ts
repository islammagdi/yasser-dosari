import { body, fail, ipOf, ok } from "../_util";
import { cleanName, isCode, isDev, joinPair, syncEnabled } from "@/lib/sync/server";

export const dynamic = "force-dynamic";

/** الجهاز التاني بيدخل بالكود */
export async function POST(req: Request) {
  if (!syncEnabled()) return fail("المزامنة مش متاحة دلوقتي.", 503);
  const b = await body(req);
  if (!b || !isDev(b.d)) return fail("طلب غير صالح.");
  if (!isCode(b.c)) return fail("الكود ٦ أرقام.");
  const gid = await joinPair(b.c, b.d, cleanName(b.n), ipOf(req));
  if (gid === "limited") return fail("محاولات كتير. استنى شوية وجرّب تاني.", 429);
  if (!gid) return fail("الكود غلط أو خلصت مدته. اطلب كود جديد من الجهاز التاني.", 404);
  return ok({ g: gid });
}
