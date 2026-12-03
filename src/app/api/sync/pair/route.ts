import { body, fail, ok } from "../_util";
import { cleanName, createPair, isCode, isDev, isGid, MAX_BYTES, PAIR_TTL, pairStatus, syncEnabled } from "@/lib/sync/server";

export const dynamic = "force-dynamic";

/** كود ربط جديد (والجهاز اللي طلبه بيعرضه كـ QR و٦ أرقام) */
export async function POST(req: Request) {
  if (!syncEnabled()) return fail("المزامنة مش متاحة دلوقتي.", 503);
  const b = await body(req);
  if (!b || !isDev(b.d) || (b.g != null && !isGid(b.g))) return fail("طلب غير صالح.");
  const initial = b.data && typeof b.data === "object" ? JSON.stringify(b.data) : undefined;
  if (initial && initial.length > MAX_BYTES) return fail("البيانات أكبر من المسموح.", 413);
  const { gid, code } = await createPair(isGid(b.g) ? b.g : null, b.d, cleanName(b.n), initial);
  return ok({ g: gid, code, expiresAt: Date.now() + PAIR_TTL * 1000 });
}

/** حد دخل بالكود؟ */
export async function GET(req: Request) {
  if (!syncEnabled()) return fail("المزامنة مش متاحة دلوقتي.", 503);
  const q = new URL(req.url).searchParams;
  const code = q.get("c");
  const gid = q.get("g");
  if (!isCode(code) || !isGid(gid)) return fail("طلب غير صالح.");
  return ok(await pairStatus(code, gid));
}
