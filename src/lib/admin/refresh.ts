import { revalidatePath, revalidateTag } from "next/cache";
import type { Recording } from "@/types";
import { surahsMentioned } from "@/lib/surahIndex";
import { CATALOG_TAG, fromEntry, type CatalogEntry } from "./catalog";
import { MANIFEST_TAG } from "./manifest";

/**
 * مسح كاش الموقع بعد أي تعديل في التسجيلات من اللوحة.
 *
 * قبل كده كل حفظ (رفع، تصنيف، تعديل عنوان) كان بيمسح كاش الموقع كله: كل صفحات التلاوات وصور المشاركة
 * كانت بتتبني من الأول مع أول زيارة، وده كان أغلب استهلاك الـ CPU على Vercel.
 *
 * دلوقتي بنمسح بس:
 * - الصفحات اللي فيها قوايم تسجيلات (الرئيسية والأقسام والراديو وفهرس السور...): عددها قليل.
 * - صفحة كل تسجيل اتغيّر، بالعربي والإنجليزي.
 * - صفحات السور اللي في التسجيلات دي.
 * باقي صفحات التلاوات (جزء «تلاوات قريبة» فيها) بتتحدّث لوحدها خلال أسبوع أو مع أول نشر.
 *
 * قراءة الكتالوج من R2 مبتتخزنش بين الطلبات (الطلب متوقّع بتوقيته)، فمسح الصفحة لوحده كفاية عشان تقرا الجديد.
 */

/** صفحات القوايم: بتتمسح كلها (باللغتين) مع أي تعديل */
const LIST_PAGES = ["/[lang]", "/[lang]/[category]", "/[lang]/radio", "/[lang]/surah", "/[lang]/quran", "/[lang]/favorites", "/[lang]/imamate"];

/** تعديلات أكبر من كده مرة واحدة (زي إضافة البلاي ليستات أو ربط سور كتير): مسح الكل أبسط */
const MAX_TARGETED = 60;

/** المسار باللغتين. العربي بيتخدم من غير /ar في الرابط، فبنمسح الشكلين */
function localized(path: string): string[] {
  return [`/ar${path}`, path, `/en${path}`];
}

/** مسح كاش الموقع كله (استرجاع نسخة احتياطية، مزامنة البلاي ليستات...) */
export function refreshAll() {
  revalidateTag(CATALOG_TAG);
  revalidateTag(MANIFEST_TAG);
  revalidatePath("/", "layout");
}

/** مسح الصفحات اللي ليها علاقة بالتسجيلات دي بس */
export function refreshRecordings(recs: Recording[]) {
  if (recs.length > MAX_TARGETED) return refreshAll();
  revalidatePath("/");
  for (const p of LIST_PAGES) revalidatePath(p, "page");
  revalidatePath("/sitemap.xml");
  revalidatePath("/video-sitemap.xml");

  const surahs = new Set<number>();
  for (const r of recs) {
    for (const p of localized(`/${r.category}/${encodeURIComponent(r.id)}`)) revalidatePath(p);
    for (const n of surahsMentioned(r)) surahs.add(n);
    // قايمة السنة في صفحة القسم (الفروض والتراويح)
    if (r.hijriYear) revalidatePath(`/api/years/${r.category}/${r.hijriYear}`);
  }
  for (const n of surahs) for (const p of localized(`/surah/${n}`)) revalidatePath(p);
}

/** التسجيلات اللي مفاتيحها دي في الكتالوج (المفاتيح اللي مش موجودة بتتساب) */
export function entryRecordings(items: Record<string, CatalogEntry>, keys: string[]): Recording[] {
  return keys.filter((k) => items[k]).map((k) => fromEntry(k, items[k]));
}
