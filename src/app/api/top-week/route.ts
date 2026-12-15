import { NextResponse } from "next/server";
import { topWeek } from "@/lib/stats/topWeek";

export const dynamic = "force-dynamic";

/** الأكثر استماعًا في آخر أسبوع (للرئيسية يوم الخميس). بيتخزن ساعة في المتصفح والكاش */
export async function GET() {
  const items = await topWeek(5).catch(() => []);
  return NextResponse.json({ items }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600" } });
}
