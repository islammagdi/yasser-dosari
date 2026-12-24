import { redirect } from "next/navigation";
import { ramadanNights } from "@/lib/api/mock";
import { listRecordings } from "@/lib/cachedData";
import { latestNight } from "@/lib/ramadanNights";
import { pageL, type LangParams } from "@/lib/i18n/server";

// بيتحسب مع كل زيارة: الليلة اللي بتفتح عليها بتتغير مع الوقت
export const dynamic = "force-dynamic";

/** «الليالي» بتفتح على آخر ليلة نزلت، أو الليلة اللي شغالة دلوقتي */
export default async function NightsIndex(props: { params: Promise<LangParams> }) {
  const params = await props.params;
  const [schedule, taraweeh] = await Promise.all([ramadanNights(), listRecordings({ category: "taraweeh" })]);
  const ref = latestNight(schedule, taraweeh, new Date());
  const l = pageL(params);
  redirect(l.href(ref ? `/nights/${ref.year}/${ref.night}` : "/taraweeh"));
}
