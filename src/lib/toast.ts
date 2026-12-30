"use client";

/**
 * رسايل نتيجة أي فعل (اتحفظت، اتنسخ، اتضافت…): كلها snackbar صغير تحت، مش سطر جوه الصفحة.
 * أي مكان في الموقع ينادي toast(…)، و<Toaster/> (في SiteShell) هو اللي بيعرضها.
 * action: زرار صغير جوه الرسالة للخطوة المنطقية بعدها (افتح المحفوظات، افتح القايمة، تراجع…).
 */
export interface ToastAction {
  label: string;
  href?: string;
  onClick?: () => void;
}
export interface ToastOptions {
  tone?: "info" | "error";
  action?: ToastAction;
}
export interface ToastItem extends ToastOptions {
  id: number;
  message: string;
}

const EVENT = "yd-toast";
let seq = 0;

export function toast(message: string, opts: ToastOptions = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ToastItem>(EVENT, { detail: { id: ++seq, message, ...opts } }));
}

export function onToast(fn: (t: ToastItem) => void): () => void {
  const h = (e: Event) => fn((e as CustomEvent<ToastItem>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
