import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { r2Enabled } from "@/lib/admin/r2";
import { countReports } from "@/lib/admin/reports";
import { countToDownload } from "@/lib/admin/toDownload";
import { countPending } from "@/lib/admin/library";
import { AdminIdle } from "@/components/AdminIdle";
import { logout } from "../actions";
import { AdminNav, type NavGroup } from "./AdminNav";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const [reports, toDownload, pending] = await Promise.all([countReports(), countToDownload(), countPending()]);

  const groups: NavGroup[] = [
    { items: [{ href: "/admin", label: "الرئيسية" }] },
    {
      title: "المحتوى",
      items: [
        { href: "/admin/recordings", label: "التسجيلات", badge: pending },
        { href: "/admin/clips", label: "المقتطفات" },
        { href: "/admin/reel", label: "اعمل ريل" },
        { href: "/admin/downloads", label: "للتحميل", badge: toDownload },
        { href: "/admin/surahs", label: "ربط السور" },
        { href: "/admin/daily", label: "تلاوة اليوم" },
      ],
    },
    {
      title: "الجداول",
      items: [
        { href: "/admin/imamate", label: "جدول الإمامة" },
        { href: "/admin/ramadan", label: "جدول رمضان" },
      ],
    },
    {
      title: "الجمهور",
      items: [
        { href: "/admin/notify", label: "الإشعارات" },
        { href: "/admin/reports", label: "البلاغات", badge: reports, badgeTone: "red" },
      ],
    },
    {
      title: "النظام",
      items: [
        { href: "/admin/status", label: "حالة الموقع" },
        { href: "/admin/backups", label: "النسخ الاحتياطية" },
        { href: "/admin/season", label: "وضع رمضان" },
      ],
    },
  ];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <AdminIdle />
      <AdminNav
        groups={groups}
        logout={
          <form action={logout}>
            <button type="submit" className="flex min-h-9 items-center text-muted hover:text-text">
              تسجيل الخروج
            </button>
          </form>
        }
      />
      <main id="main" className="flex min-w-0 flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-8">
        {!r2Enabled() && (
          <p className="rounded-2xl border border-[#E5636B]/50 p-4 text-sm">
            متغيرات R2 مش متظبطة، فالحفظ مش هيشتغل. راجع R2_ENDPOINT و R2_ACCESS_KEY_ID و R2_SECRET_ACCESS_KEY.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
