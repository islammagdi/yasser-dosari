"use client";

import { useL } from "@/lib/i18n/client";
import { useSync } from "./SyncProvider";
import { DevicesIcon } from "./icons";

/** زرار «اربط أجهزتك» في هيدر الديسكتوب: عليه نقطة خضرا لو الجهاز مربوط */
export function SyncButton({ className = "" }: { className?: string }) {
  const { t } = useL();
  const { linked, open } = useSync();
  const label = linked ? t("أجهزتك المربوطة") : t("اربط أجهزتك");
  return (
    <button type="button" onClick={() => open()} aria-label={label} title={label} className={`relative ${className}`}>
      <DevicesIcon className="h-6 w-6" />
      {linked && <span aria-hidden className="absolute end-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-raised bg-[#2E7D5B]" />}
    </button>
  );
}

/** صف «اربط أجهزتك» في «المزيد» على الموبايل */
export function SyncRow({ onClose, className = "" }: { onClose: () => void; className?: string }) {
  const { t } = useL();
  const { linked, open } = useSync();
  return (
    <button
      type="button"
      onClick={() => {
        onClose();
        open();
      }}
      className={`w-full text-start ${className}`}
    >
      <span className="flex min-w-0 flex-col">
        <span>{linked ? t("أجهزتك المربوطة") : t("اربط أجهزتك")}</span>
        <span className="text-[13px] font-normal text-muted">
          {linked ? (
            <span className="text-[#2E7D5B] dark:text-[#6FCF97]">● {t("متزامن")}</span>
          ) : (
            t("مفضلتك وقوايمك على كل أجهزتك")
          )}
        </span>
      </span>
    </button>
  );
}
