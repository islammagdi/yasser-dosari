"use client";

import { useEffect, useRef } from "react";

/**
 * نافذة اللوحة (رفع وتعديل وإضافة). مبنية على <dialog>: Esc بيقفلها، والتركيز بيفضل جواها.
 * footer = الزراير اللي تحت (إلغاء وحفظ).
 */
export function Modal({
  open,
  onClose,
  title,
  sub,
  footer,
  width = 680,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // الدوس على الخلفية برا النافذة بيقفلها
      onClick={(e) => e.target === ref.current && onClose()}
      style={{ maxWidth: `min(${width}px, calc(100vw - 24px))` }}
      className="w-full rounded-[28px] border border-line-strong bg-[#0F1A16] p-0 text-text shadow-[0_40px_100px_-30px_rgba(0,0,0,.8)] backdrop:bg-[#050A08]/60 backdrop:backdrop-blur-sm"
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-48px)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-[#1B2A24] px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-bold sm:text-[22px]">{title}</h2>
              {sub && <p className="text-[13px] leading-6 text-muted">{sub}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="إغلاق" className="-m-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg text-muted hover:text-text">
              ✕
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">{children}</div>
          {footer && <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-[28px] border-t border-[#1B2A24] bg-ink px-5 py-4 sm:px-7">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
