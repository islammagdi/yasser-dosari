"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getDevices, loadState, startSync, SYNC_EVENT, syncNow, type Device } from "@/lib/sync/client";
import { SyncDialog, type SyncMode } from "./SyncDialog";
import { ContinueCard } from "./ContinueCard";

/**
 * مزامنة الأجهزة: حالة الربط لكل الموقع، ونافذة «اربط أجهزتك» (بتتفتح من أي مكان بـ open()).
 * المزامنة نفسها في lib/sync/client.ts.
 */
interface Ctx {
  /** null لحد ما نقرا التخزين (عشان الأزرار متظهرش وتختفي) */
  linked: boolean | null;
  devices: Record<string, Device>;
  me: string;
  lastSync: number;
  open: (mode?: SyncMode) => void;
  refresh: () => Promise<void>;
}

const SyncCtx = createContext<Ctx | null>(null);

export function useSync(): Ctx {
  const c = useContext(SyncCtx);
  if (!c) throw new Error("useSync outside SyncProvider");
  return c;
}

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [linked, setLinked] = useState<boolean | null>(null);
  const [devices, setDevices] = useState<Record<string, Device>>({});
  const [me, setMe] = useState("");
  const [lastSync, setLastSync] = useState(0);
  const [mode, setMode] = useState<SyncMode | null>(null);

  useEffect(() => {
    const read = () => {
      const s = loadState();
      setLinked(Boolean(s.g));
      setMe(s.d);
      setLastSync(s.lastSync);
      setDevices({ ...getDevices() });
    };
    read();
    window.addEventListener(SYNC_EVENT, read);
    window.addEventListener("storage", read);
    // المزامنة ممكن تفشل (مفيش نت مثلًا): بتتجرب تاني لوحدها، فمش محتاجين نقول للزائر
    const stop = startSync((e) => console.warn("sync:", e));
    return () => {
      window.removeEventListener(SYNC_EVENT, read);
      window.removeEventListener("storage", read);
      stop();
    };
  }, []);

  const open = useCallback((m?: SyncMode) => setMode(m ?? (loadState().g ? "manage" : "share")), []);
  const refresh = useCallback(async () => {
    await syncNow().catch(() => null);
    setDevices({ ...getDevices() });
  }, []);

  const value = useMemo(() => ({ linked, devices, me, lastSync, open, refresh }), [linked, devices, me, lastSync, open, refresh]);

  return (
    <SyncCtx.Provider value={value}>
      {children}
      {mode && <SyncDialog mode={mode} setMode={setMode} onClose={() => setMode(null)} />}
      <ContinueCard />
    </SyncCtx.Provider>
  );
}
