import { body, fail, ok } from "../_util";
import { isDev, isGid, leaveGroup, syncEnabled } from "@/lib/sync/server";

export const dynamic = "force-dynamic";

/** فك ربط الجهاز ده (بياناته بتفضل عليه زي ما هي) */
export async function POST(req: Request) {
  if (!syncEnabled()) return fail("المزامنة مش متاحة دلوقتي.", 503);
  const b = await body(req);
  if (!b || !isGid(b.g) || !isDev(b.d)) return fail("طلب غير صالح.");
  await leaveGroup(b.g, b.d);
  return ok();
}
