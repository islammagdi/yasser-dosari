"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { backupDiff, restoreBackupAction, type ActionResult, type BackupDiff } from "../../actions";
import { ask } from "@/lib/confirm";
import { Modal } from "../../Modal";
import { btnPri, btnSec } from "../../ui";

const ar = (n: number) => n.toLocaleString("ar-EG");

function Block({ title, tone, items, total }: { title: string; tone: string; items: string[]; total: number }) {
  if (!total) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <b className={`text-[13px] ${tone}`}>
        {title} ({ar(total)})
      </b>
      <ul className="flex flex-col gap-1 rounded-xl bg-ink/60 p-3 text-[13px]">
        {items.map((x, i) => (
          <li key={i} className="truncate">
            {x}
          </li>
        ))}
        {total > items.length && <li className="text-muted">و{ar(total - items.length)} كمان…</li>}
      </ul>
    </div>
  );
}

/** «شوف الفرق» و«استرجاع» لنسخة واحدة */
export function BackupRow({ name, backupKey, label, section }: { name: string; backupKey: string; label: string; section: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [diff, setDiff] = useState<BackupDiff | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);

  const show = async () => {
    setOpen(true);
    if (diff) return;
    setLoading(true);
    const res = await backupDiff(name, backupKey);
    setLoading(false);
    if (res.ok) setDiff(res.diff);
    else setErr(res.message);
  };
  const restore = async () => {
    if (!(await ask(`استرجاع ${section} للشكل اللي كان قبل حفظ ${label}؟ الشكل الحالي هيتحفظ نسخة الأول.`, { confirm: "استرجاع" }))) return;
    start(async () => {
      const res = await restoreBackupAction(name, backupKey);
      setR(res);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  };
  const same = diff && !diff.counts.removed && !diff.counts.restored && !diff.counts.changed;

  return (
    <span className="flex items-center gap-2">
      {r && <span className={`text-[13px] ${r.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{r.message}</span>}
      <button type="button" onClick={show} className="min-h-9 rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
        شوف الفرق
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="لو استرجعت النسخة دي"
        sub={`${section} · الشكل قبل حفظ ${label}`}
        width={620}
        footer={
          <>
            {r && !r.ok && <span className="text-sm text-[#F0A49E]">{r.message}</span>}
            <button type="button" onClick={() => setOpen(false)} className={btnSec}>
              إلغاء
            </button>
            <button type="button" onClick={restore} disabled={pending || loading || !!same} className={btnPri}>
              {pending ? "جارٍ الاسترجاع…" : "استرجع النسخة دي"}
            </button>
          </>
        }
      >
        {loading ? (
          <p className="text-sm text-muted">بنقارن النسخة بالشكل الحالي…</p>
        ) : err ? (
          <p className="text-sm text-[#F0A49E]">{err}</p>
        ) : same ? (
          <p className="text-sm text-muted">النسخة دي زي الشكل الحالي بالظبط، مفيش حاجة هتتغير.</p>
        ) : diff ? (
          <div className="flex flex-col gap-4">
            <Block title="هيتشال (اتضاف بعد النسخة دي)" tone="text-[#F0A49E]" items={diff.removed} total={diff.counts.removed} />
            <Block title="هيرجع (اتشال بعد النسخة دي)" tone="text-[#8FD9B0]" items={diff.restored} total={diff.counts.restored} />
            <Block title="هيرجع لشكله القديم" tone="text-gold-soft" items={diff.changed} total={diff.counts.changed} />
            <p className="text-xs text-muted">الشكل الحالي بيتحفظ نسخة الأول، فلو غيرت رأيك ترجع له من هنا.</p>
          </div>
        ) : null}
      </Modal>
    </span>
  );
}
