import { NextResponse } from "next/server";
import { saveSubscription, validSubscription } from "@/lib/push/server";

/** اشتراك جهاز في الإشعارات (أو تحديث الأنواع اللي مشترك فيها) */
export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > 5000) return NextResponse.json({ error: "too large" }, { status: 413 });
  let body: { subscription?: unknown; topics?: { recitations?: boolean; imamate?: boolean; ramadan?: boolean; chosen?: boolean }; lang?: unknown; tz?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  if (!validSubscription(body.subscription)) return NextResponse.json({ error: "invalid subscription" }, { status: 400 });
  await saveSubscription(body.subscription, {
    recitations: body.topics?.recitations !== false,
    imamate: body.topics?.imamate !== false,
    ramadan: body.topics?.ramadan !== false,
    // اختارها بنفسه من الإعدادات؟ (من غيرها السيرفر بيبعتله كل حاجة)
    chosen: body.topics?.chosen === true,
  }, body.lang === "en" ? "en" : "ar", typeof body.tz === "string" ? body.tz : undefined);
  return NextResponse.json({ ok: true });
}
