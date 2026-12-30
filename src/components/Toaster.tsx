"use client";

import { useCallback, useEffect, useState } from "react";
import { onToast, type ToastItem } from "@/lib/toast";
import { Snackbar } from "./Snackbar";

/** بيعرض رسايل toast(…) واحدة واحدة كـ snackbar (الجديدة بتحل مكان القديمة) */
export function Toaster() {
  const [item, setItem] = useState<ToastItem | null>(null);
  useEffect(() => onToast(setItem), []);
  const clear = useCallback(() => setItem(null), []);
  return <Snackbar key={item?.id} message={item?.message ?? null} tone={item?.tone ?? "info"} action={item?.action} onClose={clear} />;
}
