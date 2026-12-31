"use client";

import { useEffect, useRef } from "react";
import { useL } from "@/lib/i18n/client";
import { usePathname, useRouter } from "@/lib/i18n/nav";
import { CATEGORIES } from "@/lib/categories";

const CATS = CATEGORIES.map((c) => c.slug);

/** صفحات التابات نفسها (الشريط اللي تحت بيوصل لها): ملهاش رجوع */
const ROOTS = new Set(["/", "/radio", "/clips", "/library", ...CATS.map((c) => `/${c}`)]);

/** صفحات فيها رجوع خاص بيها في تصميمها (صفحة التلاوة، البحث، الإعدادات، القارئ، القوايم) */
const OWN: RegExp[] = [new RegExp(`^/(${CATS.join("|")})/[^/]+$`), /^\/search/, /^\/settings/, /^\/quran\/\d+/, /^\/playlists\/.+/, /^\/favorites/, /^\/saved/, /^\/nights\/\d+\/\d+/];

/**
 * عدد الصفحات اللي ورانا جوه الموقع في التاب ده (تنقّل جديد +١، رجوع −١).
 * متغيّر واحد للموقع كله، عشان أي زرار رجوع في صفحة (زي القوايم والمفضلة) يمشي بنفس المنطق:
 * يرجع خطوة لورا لو جاي من جوه الموقع، وإلا يروح للصفحة الأم. كده الرجوع عمره ما يلف في دواير.
 */
let depth = 0;

export function useGoBack() {
  const router = useRouter();
  return (parent: string) => (depth > 0 ? router.back() : router.push(parent));
}

/** لو الصفحة اتفتحت على طول (من لينك أو إشعار) ومفيش ورا: بنروح للصفحة الأم بدل ما نخرج من الموقع */
function parentOf(path: string): string {
  if (/^\/surah\/\d+/.test(path)) return "/surah";
  if (path.startsWith("/nights")) return "/taraweeh";
  if (["/playlists", "/saved", "/transfer", "/about", "/contact", "/quran", "/imamate", "/surah", "/link"].some((p) => path === p || path.startsWith(`${p}/`))) return "/library";
  return "/";
}

/**
 * زرار «رجوع» فوق أي صفحة فرعية على الموبايل (أي صفحة مش تاب في الشريط اللي تحت)،
 * عشان التطبيق المثبّت ملوش شريط متصفح، والآيفون ملوش زرار رجوع من النظام.
 * بيرجع للصفحة اللي قبلها جوه الموقع، ولو مفيش: للصفحة الأم.
 */
export function MobileBack() {
  const { t } = useL();
  const goBack = useGoBack();
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  const popped = useRef(false);

  useEffect(() => {
    const onPop = () => {
      popped.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // التطبيق اتفتح على صفحة جوّه (من إشعار أو لينك): نحط الرئيسية تحتها في السجل،
  // عشان رجوع الموبايل يروح للرئيسية بدل ما يخرج من التطبيق
  useEffect(() => {
    const app = window.matchMedia("(display-mode: standalone)").matches || document.referrer.startsWith("android-app://");
    if (!app || window.history.length > 1) return;
    const path = window.location.pathname.replace(/^\/en(?=\/|$)/, "") || "/";
    if (path === "/") return;
    const here = window.location.href;
    const state = window.history.state;
    try {
      window.history.replaceState(null, "", window.location.pathname.startsWith("/en") ? "/en" : "/");
      window.history.pushState(state, "", here);
    } catch {
      /* السجل مش متاح */
    }
  }, []);

  // عدّاد الصفحات اللي ورانا جوه الموقع: تنقّل جديد +١، رجوع −١
  useEffect(() => {
    if (last.current === null || last.current === pathname) {
      last.current = pathname;
      return;
    }
    last.current = pathname;
    depth = popped.current ? Math.max(0, depth - 1) : depth + 1;
    popped.current = false;
  }, [pathname]);

  if (ROOTS.has(pathname) || OWN.some((r) => r.test(pathname))) return null;

  return (
    <div className="-mt-2 mb-3 flex xl:hidden">
      <button
        type="button"
        onClick={() => goBack(parentOf(pathname))}
        className="-ms-2 inline-flex h-11 items-center gap-1.5 rounded-full pe-3 ps-2 text-[15px] font-semibold text-text"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px] ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
        {t("رجوع")}
      </button>
    </div>
  );
}
