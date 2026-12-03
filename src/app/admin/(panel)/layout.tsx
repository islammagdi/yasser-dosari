import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { r2Enabled } from "@/lib/admin/r2";
import { countReports } from "@/lib/admin/reports";
import { countToDownload } from "@/lib/admin/toDownload";
import { AdminIdle } from "@/components/AdminIdle";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "الرئيسية" },
  { href: "/admin/stats", label: "الإحصائيات" },
  { href: "/admin/status", label: "حالة الموقع" },
  { href: "/admin/upload", label: "رفع تسجيل" },
  { href: "/admin/downloads", label: "للتحميل" },
  { href: "/admin/clips", label: "مقتطفات" },
  { href: "/admin/recordings", label: "التسجيلات" },
  { href: "/admin/surahs", label: "ربط السور" },
  { href: "/admin/reports", label: "البلاغات" },
  { href: "/admin/daily", label: "تلاوة اليوم" },
  { href: "/admin/notify", label: "الإشعارات" },
  { href: "/admin/backups", label: "النسخ الاحتياطية" },
  { href: "/admin/imamate", label: "جدول الإمامة" },
  { href: "/admin/ramadan", label: "جدول رمضان" },
  { href: "/admin/season", label: "وضع رمضان" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const [reports, toDownload] = await Promise.all([countReports(), countToDownload()]);
  return (
    <>
      <AdminIdle />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <nav aria-label="أقسام اللوحة" className="flex flex-wrap gap-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="min-h-11 rounded-full border border-line-strong px-4 py-2.5 text-sm font-semibold text-gold-soft hover:border-gold/50">
              {n.label}
              {n.href === "/admin/reports" && reports > 0 && (
                <span className="ms-2 rounded-full bg-[#E5636B] px-2 py-0.5 text-xs text-[#fff]" aria-label={`${reports} بلاغ جديد`}>
                  {reports}
                </span>
              )}
              {n.href === "/admin/downloads" && toDownload > 0 && (
                <span className="ms-2 rounded-full bg-gold/20 px-2 py-0.5 text-xs text-gold-soft" aria-label={`${toDownload} رابط مستني التحميل`}>
                  {toDownload}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <form action={logout}>
          <button type="submit" className="min-h-11 px-3 text-sm text-muted hover:text-text">
            تسجيل الخروج
          </button>
        </form>
      </div>
      {!r2Enabled() && (
        <p className="rounded-2xl border border-[#E5636B]/50 p-4 text-sm">
          متغيرات R2 مش متظبطة، فالحفظ مش هيشتغل. راجع R2_ENDPOINT و R2_ACCESS_KEY_ID و R2_SECRET_ACCESS_KEY.
        </p>
      )}
      {children}
    </>
  );
}
