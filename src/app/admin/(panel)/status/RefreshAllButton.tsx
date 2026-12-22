"use client";

import { useState, useTransition } from "react";
import { refreshEverything } from "../../actions";

/** زرار «تحديث كل الكاش»: بيتداس مرة بعد نقل الاستضافة، أو لو صفحة فضلت على نسخة قديمة */
export function RefreshAllButton({ className }: { className: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (!confirm("كل صفحات الموقع هتتبني من جديد مع أول زيارة. تكمل؟")) return;
          start(async () => setMsg((await refreshEverything()).message));
        }}
      >
        {pending ? "جاري التحديث…" : "تحديث كل الكاش"}
      </button>
      {msg && <span className="text-sm opacity-80">{msg}</span>}
    </div>
  );
}
