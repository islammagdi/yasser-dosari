import type { Metadata } from "next";
import { Suspense } from "react";
import { LinkDevice } from "@/components/LinkDevice";

export const metadata: Metadata = { title: "ربط جهاز", robots: { index: false } };

/** الـ QR في «اربط أجهزتك» بيفتح الصفحة دي بالكود: /link?c=123456 */
export default function LinkPage() {
  return (
    <Suspense>
      <LinkDevice />
    </Suspense>
  );
}
