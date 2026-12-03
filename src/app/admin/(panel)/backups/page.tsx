import { BACKUP_FILES, listBackups, type BackupName } from "@/lib/admin/backup";
import { card, PageHeader, Tag } from "../../ui";
import { BackupRow } from "./RestoreButton";

const when = (d: Date) => d.toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const ar = (n: number) => n.toLocaleString("ar-EG");

export default async function AdminBackupsPage() {
  const names = Object.keys(BACKUP_FILES) as BackupName[];
  const lists = await Promise.all(names.map((n) => listBackups(n).catch(() => [])));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="النسخ الاحتياطية"
        sub="كل «حفظ» في اللوحة بيحفظ الشكل اللي قبله هنا (آخر ٣٠ نسخة لكل قسم). لو حفظت حاجة غلط، دوس «شوف الفرق» على النسخة اللي قبلها واسترجعها. الاسترجاع نفسه بيتعمله نسخة، فتقدر ترجع عنه."
      />
      {names.map((name, i) => (
        <details key={name} open={i === 0} className={`${card} overflow-hidden`}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5">
            <b className="text-base">{BACKUP_FILES[name].label}</b>
            <span className="text-[13px] text-muted">{lists[i].length ? `${ar(lists[i].length)} نسخة · ▾` : "لسه مفيش نسخ"}</span>
          </summary>
          {lists[i].length === 0 ? (
            <p className="border-t border-line px-5 py-4 text-sm text-muted">هتظهر هنا بعد أول «حفظ» في القسم ده.</p>
          ) : (
            <ul className="flex flex-col">
              {lists[i].map((b, j) => (
                <li key={b.key} className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 px-5 py-3 text-sm">
                  <span className="flex items-center gap-2">
                    الشكل قبل حفظ {when(b.date)}
                    {j === 0 && <Tag tone="gold">الأحدث</Tag>}
                  </span>
                  <BackupRow name={name} backupKey={b.key} label={when(b.date)} section={BACKUP_FILES[name].label} />
                </li>
              ))}
            </ul>
          )}
        </details>
      ))}
    </div>
  );
}
