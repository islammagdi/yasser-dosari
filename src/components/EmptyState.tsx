import Link from "@/lib/i18n/nav";

/**
 * الحالة الفاضية بشكل واحد في كل الشاشات: أيقونة في دايرة، وعنوان، وسطر بيقول تعمل إيه، وزرار لو فيه خطوة واضحة.
 * الألوان كلها من ألوان الموقع (gold / muted / accent)، فبتظبط لوحدها في الفاتح والغامق.
 */
export type EmptyIcon = "offline" | "download" | "list" | "heart" | "search" | "recordings" | "history" | "clips";

export function EmptyState({
  icon,
  title,
  body,
  action,
  compact,
}: {
  icon: EmptyIcon;
  title: string;
  body?: string;
  action?: { href: string; label: string };
  /** جوه قايمة أو تبويب: مسافة أقل ومن غير إطار */
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center gap-3 text-center ${
        compact ? "px-4 py-8" : "rounded-3xl border border-dashed border-line-strong px-6 py-12"
      }`}
    >
      <span aria-hidden className={`grid place-items-center rounded-full bg-gold/10 text-gold-soft ${compact ? "h-12 w-12" : "h-16 w-16"}`}>
        <Icon name={icon} className={compact ? "h-6 w-6" : "h-8 w-8"} />
      </span>
      <p className={`font-bold leading-7 ${compact ? "text-[15px]" : "text-[17px]"}`}>{title}</p>
      {body && <p className="max-w-xs text-sm leading-6 text-muted">{body}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-1 inline-flex min-h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function Icon({ name, className }: { name: EmptyIcon; className?: string }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} {...p}>
      {name === "offline" && (
        <>
          <path d="M2 8.5a15 15 0 0 1 4.2-2.7M9.6 5.1A15 15 0 0 1 22 8.5" />
          <path d="M5 12a10 10 0 0 1 3.3-2.1M13.4 9.3A10 10 0 0 1 19 12" />
          <path d="M8.5 15.5a5 5 0 0 1 7 0" />
          <circle cx="12" cy="19" r="1" fill="currentColor" stroke="none" />
          <path d="M3 3l18 18" />
        </>
      )}
      {name === "download" && (
        <>
          <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
          <path d="M5 19.5h14" />
        </>
      )}
      {name === "list" && (
        <>
          <path d="M4 6h11M4 11h11M4 16h7" />
          <path d="M18 13v7M14.5 16.5h7" />
        </>
      )}
      {name === "heart" && <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />}
      {name === "search" && (
        <>
          <circle cx="11" cy="11" r="6.5" />
          <path d="M20 20l-4.2-4.2" />
        </>
      )}
      {name === "history" && (
        <>
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v4h4" />
          <path d="M12 8v4l3 2" />
        </>
      )}
      {name === "clips" && (
        <>
          <rect x="6" y="2.5" width="12" height="19" rx="3" />
          <path d="M10.5 9.5v5l4-2.5z" />
        </>
      )}
      {name === "recordings" && (
        <>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        </>
      )}
    </svg>
  );
}
