"use client";

import { useState, useTransition } from "react";
import { refreshManifest, syncFromPlaylists, type ActionResult } from "../../actions";
import { btnPri } from "../../ui";

export function SyncButton({ label }: { label: string }) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={pending} onClick={() => start(async () => setR(await syncFromPlaylists()))} className={`${btnPri} self-start`}>
        {pending ? "جارٍ الجلب من يوتيوب… (قد يستغرق دقيقة)" : label}
      </button>
      {r && <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{r.message}</span>}
    </div>
  );
}

export function RefreshManifestButton() {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => refreshManifest())} className="min-h-9 text-gold-soft underline-offset-4 hover:underline disabled:opacity-50">
      {pending ? "جارٍ التحديث…" : "تحديث القائمة"}
    </button>
  );
}
