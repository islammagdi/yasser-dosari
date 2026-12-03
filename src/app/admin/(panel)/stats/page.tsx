import { redirect } from "next/navigation";

// الإحصائيات بقت هي الصفحة الرئيسية للوحة
export default function StatsPage({ searchParams }: { searchParams: { r?: string } }) {
  redirect(searchParams.r ? `/admin?r=${searchParams.r}` : "/admin");
}
