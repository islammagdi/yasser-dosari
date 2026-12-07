import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { SettingsView } from "@/components/SettingsView";

export function generateMetadata({ params }: { params: LangParams }): Metadata {
  return pageMeta(params, "/settings", { title: "الإعدادات", robots: { index: false, follow: true } });
}

export default function SettingsPage() {
  return <SettingsView />;
}
