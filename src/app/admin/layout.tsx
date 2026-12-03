import type { Metadata, Viewport } from "next";
import { fontVars } from "@/lib/fonts";
import "../globals.css";

// اللوحة متتعرضش في جوجل، وبالعربي دايمًا
export const metadata: Metadata = {
  title: "لوحة التحكم",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0D1512", width: "device-width", initialScale: 1, viewportFit: "cover" };

/**
 * هيكل اللوحة: منفصل عن هيكل الموقع (مفيش هيدر ولا مشغّل ولا فوتر)، وغامق دايمًا بألوان تصميم رمضان.
 */
export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="dark" className={fontVars}>
      <body>
        <div aria-hidden className="ambient" />
        {children}
      </body>
    </html>
  );
}
