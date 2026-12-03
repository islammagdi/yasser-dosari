/**
 * قطع لوحة التحكم المشتركة (تصميم رمضان الغامق): الكروت والزراير والشارات والحقول.
 * أي شاشة في اللوحة بتستخدمها بدل ما تكتب نفس الكلاسات من الأول.
 */

/** كارت: خلفية أفتح سنة من الصفحة وحافة خفيفة */
export const card = "rounded-3xl border border-line bg-surface";

/** الزرار الأساسي (دهبي) */
export const btnPri =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
/** زرار ثانوي (إطار بس) */
export const btnSec =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line-strong px-5 text-sm font-semibold text-text transition-colors hover:border-gold/60 disabled:opacity-50";
/** زرار خطر (مسح) */
export const btnDanger =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#E5636B]/50 px-5 text-sm font-semibold text-[#F0A49E] transition-colors hover:bg-[#E5636B]/10 disabled:opacity-50";

/** فلتر أو تاب صغير؛ on = المختار */
export const chip = (on = false) =>
  `inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${
    on ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-text hover:border-line-strong"
  }`;

/** عنوان الحقل */
export const field = "flex flex-col gap-1.5 text-[13px] font-semibold text-[#C9D2CD]";
/** الحقل نفسه (input و select و textarea) */
export const input =
  "min-h-11 w-full rounded-xl border border-line-strong bg-ink px-3.5 text-sm font-normal text-text placeholder:text-muted focus:border-gold/70";

const TONES = {
  gold: "bg-[#E7CD94]/[.14] text-gold-soft",
  green: "bg-[#6FCF97]/[.14] text-[#8FD9B0]",
  red: "bg-[#E5636B]/[.14] text-[#F0A49E]",
  orange: "bg-[#D9A06B]/[.16] text-[#E6B98C]",
  blue: "bg-[#B9C9EA]/[.14] text-[#B9C9EA]",
  grey: "bg-fg/[.08] text-muted",
  solid: "bg-accent text-accent-ink",
} as const;
export type Tone = keyof typeof TONES;

/** شارة صغيرة: حالة أو تصنيف */
export function Tag({ tone = "grey", children, className = "" }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${TONES[tone]} ${className}`}>{children}</span>;
}

/** عنوان الصفحة ووصفها، والزراير على الشمال */
export function PageHeader({ title, sub, eyebrow, children }: { title: string; sub?: React.ReactNode; eyebrow?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex max-w-3xl flex-col gap-1">
        {eyebrow && <span className="text-xs font-semibold text-gold">{eyebrow}</span>}
        <h1 className="text-[28px] font-bold leading-tight sm:text-[34px]">{title}</h1>
        {sub && <p className="text-[15px] leading-7 text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

/** رقم كبير وتحته وصف: للملخصات فوق الصفحات */
export function Stat({ value, label, hint, tone }: { value: React.ReactNode; label: string; hint?: React.ReactNode; tone?: "gold" | "red" }) {
  return (
    <div className={`${card} flex flex-col gap-1 p-4`}>
      <b className={`text-[26px] font-bold tabular-nums leading-tight ${tone === "gold" ? "text-gold-soft" : tone === "red" ? "text-[#F0A49E]" : ""}`}>{value}</b>
      <span className="text-[13px] text-muted">{label}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

/** رسالة لما القايمة فاضية */
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className={`${card} p-6 text-center text-sm text-muted`}>{children}</p>;
}
