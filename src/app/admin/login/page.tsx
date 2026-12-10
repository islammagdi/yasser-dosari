import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage(props: { searchParams: Promise<{ expired?: string }> }) {
  const searchParams = await props.searchParams;
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col gap-1 text-center">
        <span className="font-ruqaa text-3xl text-gold-soft">ياسر الدوسري</span>
        <h1 className="text-sm text-muted">لوحة التحكم</h1>
      </div>
      {searchParams.expired && (
        <p className="rounded-2xl border border-gold/40 bg-gold/5 p-3 text-sm">تم تسجيل خروجك تلقائيًا بعد فترة من عدم النشاط. سجّل الدخول مرة أخرى.</p>
      )}
      <LoginForm />
    </main>
  );
}
