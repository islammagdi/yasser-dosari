import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { TransferView } from "@/components/TransferView";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, "/transfer", { title: "نقل بياناتي", robots: { index: false, follow: true } });
}

export default function TransferPage() {
  return <TransferView />;
}
