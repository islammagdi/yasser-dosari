import { redirect } from "next/navigation";

// الرفع بقى نافذة جوه صفحة التسجيلات
export default function AdminUploadPage() {
  redirect("/admin/recordings?upload=1");
}
