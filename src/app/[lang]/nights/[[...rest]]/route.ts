import { NextResponse } from "next/server";
import { recordings } from "@/lib/api";
import { localizeHref } from "@/lib/i18n/config";
import { langOf, type LangParams } from "@/lib/i18n/server";

/**
 * صفحات ليالي رمضان موجودة في برانش رمضان (ui-redesign) بس.
 * لما البرودكشن يرجع للتصميم العادي بعد العيد، اللينكات اللي اتشاركت واتفهرست بتتحول (301):
 * - /nights/1448/15 ← تسجيل الليلة لو واحد، أو قسم التراويح لو أكتر من تسجيل أو مفيش
 * - /nights ← قسم التراويح
 * التسجيلات بتتلاقى بالسنة الهجرية ورقم الليلة، زي ما هي محفوظة في قسم التراويح.
 */
export async function GET(req: Request, props: { params: Promise<LangParams & { rest?: string[] }> }) {
  const params = await props.params;
  const lang = langOf(params);
  const [y, n] = params.rest ?? [];
  const year = Number(y);
  const night = Number(n);
  let target = "/taraweeh";
  if (Number.isInteger(year) && Number.isInteger(night) && night >= 1 && night <= 30) {
    const recs = (await recordings.list({ category: "taraweeh" }).catch(() => [])).filter((r) => r.hijriYear === year && r.night === night);
    if (recs.length === 1) target = `/taraweeh/${recs[0].id}`;
  }
  return NextResponse.redirect(new URL(localizeHref(target, lang), req.url), 301);
}
