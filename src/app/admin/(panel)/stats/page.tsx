import { redirect } from "next/navigation";

// الإحصائيات بقت هي الصفحة الرئيسية للوحة
export default async function StatsPage(props: { searchParams: Promise<{ r?: string }> }) {
  const searchParams = await props.searchParams;
  redirect(searchParams.r ? `/admin?r=${searchParams.r}` : "/admin");
}
