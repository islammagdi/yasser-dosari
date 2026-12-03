import { body, fail, ok } from "./_util";
import { cleanName, isDev, isGid, MAX_BYTES, readGroup, syncEnabled, writeGroup } from "@/lib/sync/server";

export const dynamic = "force-dynamic";

/** آخر نسخة من بيانات المجموعة، والأجهزة المربوطة */
export async function GET(req: Request) {
  if (!syncEnabled()) return fail("المزامنة مش متاحة دلوقتي.", 503);
  const q = new URL(req.url).searchParams;
  const gid = q.get("g");
  const dev = q.get("d");
  if (!isGid(gid) || !isDev(dev)) return fail("طلب غير صالح.");
  const snap = await readGroup(gid, dev, cleanName(q.get("n")));
  if (!snap) return fail("الربط ده مش موجود.", 404);
  return ok({ ...snap });
}

/** كتابة البيانات بعد الدمج. لو جهاز تاني كتب في النص، بنرجّع آخر نسخة (409) والمتصفح بيدمج تاني */
export async function PUT(req: Request) {
  if (!syncEnabled()) return fail("المزامنة مش متاحة دلوقتي.", 503);
  const b = await body(req);
  if (!b || !isGid(b.g) || !isDev(b.d) || typeof b.v !== "number" || !b.data || typeof b.data !== "object") return fail("طلب غير صالح.");
  const json = JSON.stringify(b.data);
  if (json.length > MAX_BYTES) return fail("البيانات أكبر من المسموح.", 413);
  const nv = await writeGroup(b.g, b.v, json);
  if (nv === -2) return fail("الربط ده مش موجود.", 404);
  if (nv === -1) {
    const snap = await readGroup(b.g, b.d, cleanName(b.n));
    return Response.json({ ok: false, conflict: true, ...snap }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  return ok({ v: nv });
}
