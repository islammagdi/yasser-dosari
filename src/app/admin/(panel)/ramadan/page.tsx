import { loadImamateDoc } from "@/lib/admin/imamateStore";
import { imamateFallback } from "@/lib/api/mock";
import { PageHeader } from "../../ui";
import { RamadanEditor } from "./RamadanEditor";

export default async function AdminRamadanPage() {
  const doc = await loadImamateDoc();
  const nights = doc ? doc.ramadan : (await imamateFallback()).nights;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="جدول رمضان" sub="علّم الأجزاء اللي الشيخ هيؤمها في كل ليلة. «ليلة ١١» هي مساء يوم ١٠ رمضان." />
      {!doc && (
        <p className="rounded-2xl border border-gold/40 bg-gold/5 p-4 text-sm leading-7">
          هذه الليالي منقولة من Google Sheet. راجعها، ثم اضغط «حفظ» لنقلها إلى لوحة التحكم.
        </p>
      )}
      <RamadanEditor initial={nights} />
    </div>
  );
}
