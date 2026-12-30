"use server";
import { CLIPS_KEY, CLIPS_TAG, clipFileUrl, type Clip } from "@/lib/clips";

import { revalidatePath, revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, assertAdmin, clearFailures, lockedMinutes, passwordMatches, recordFailure } from "@/lib/admin/auth";
import { cookieOptions, makeToken } from "@/lib/admin/session";
import { IMAMATE_TAG, cleanFridays, cleanNights, cleanWeeks, loadImamateDoc, saveImamateDoc } from "@/lib/admin/imamateStore";
import { imamateFallback } from "@/lib/api/mock";
import { BACKUP_FILES, restoreBackup, type BackupName } from "@/lib/admin/backup";
import { broadcast } from "@/lib/push/server";
import { saveRadioAuto } from "@/lib/push/radio";
import { DAILY_TAG, loadDailyData, saveDaily } from "@/lib/admin/daily";
import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { CATALOG_TAG, fromEntry, isCustomKey, loadCatalog, saveCatalog, toEntry, type CatalogEntry } from "@/lib/admin/catalog";
import { surahsMentioned } from "@/lib/surahIndex";
import { normalizeRecording } from "@/lib/labels";
import { MANIFEST_TAG, adminManifest } from "@/lib/admin/manifest";
import { entryRecordings, refreshAll, refreshRecordings } from "@/lib/admin/refresh";
import { fetchFromPlaylists, prayerLabel, recordingFromTitle } from "@/lib/api/youtube";
import type { Category, LectureType, Prayer, RecordingNightPart } from "@/types";

export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

export async function login(_: unknown, form: FormData): Promise<{ error?: string }> {
  const locked = await lockedMinutes();
  if (locked) return { error: `الدخول مقفول بسبب محاولات خاطئة كثيرة. حاول بعد ${locked} دقيقة.` };

  if (!passwordMatches(String(form.get("password") ?? ""))) {
    // تأخير بسيط عشان محاولات التخمين متبقاش سريعة
    await new Promise((r) => setTimeout(r, 1200));
    const left = await recordFailure();
    return {
      error: left === 0 ? "محاولات خاطئة كثيرة. الدخول مقفول ١٥ دقيقة." : `كلمة المرور غير صحيحة. باقي ${left} ${left === 1 ? "محاولة" : "محاولات"} قبل قفل الدخول.`,
    };
  }
  await clearFailures();
  const token = await makeToken(Date.now());
  if (!token) return { error: "باسورد اللوحة على Vercel قصير أو مش متظبط." };
  (await cookies()).set(ADMIN_COOKIE, token, cookieOptions);
  redirect("/admin");
}

export async function logout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/login");
}

/** الجدول الحالي: من R2 لو اتحفظ قبل كده، وإلا من الشيت عشان يتنقل */
async function currentDoc() {
  const doc = await loadImamateDoc();
  if (doc) return { weeks: doc.weeks, ramadan: doc.ramadan, fridays: doc.fridays ?? [] };
  const old = await imamateFallback();
  return { weeks: old.weeks, ramadan: old.nights, fridays: [] };
}

function refreshSite() {
  revalidateTag(IMAMATE_TAG);
  revalidatePath("/");
  revalidatePath("/imamate");
}

export async function saveWeeks(weeks: unknown): Promise<ActionResult> {
  try {
    await assertAdmin();
    const doc = await currentDoc();
    const clean = cleanWeeks(weeks);
    await saveImamateDoc({ ...doc, weeks: clean });
    refreshSite();
    return { ok: true, message: `تم حفظ ${clean.length} أسبوع وتحديث الموقع.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/** بيحفظ ليالي سنة واحدة، ومبيلمسش السنين التانية */
export async function saveRamadanYear(year: number, nights: unknown): Promise<ActionResult> {
  try {
    await assertAdmin();
    const doc = await currentDoc();
    const thisYear = cleanNights(nights).filter((n) => n.year === year);
    const others = doc.ramadan.filter((n) => n.year !== year);
    await saveImamateDoc({ ...doc, ramadan: [...others, ...thisYear] });
    refreshSite();
    return { ok: true, message: `تم حفظ جدول رمضان ${year} وتحديث الموقع.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

// ---------- التسجيلات (الكتالوج) ----------



/** "fard" | "taraweeh" | "lectures:khutbah" | "lectures:lesson" ← القسم ونوع المحاضرة */
function parseSection(v: string): { category: Category; lectureType?: LectureType } | null {
  if (v === "fard" || v === "taraweeh" || v === "rare") return { category: v };
  if (v === "lectures:khutbah") return { category: "lectures", lectureType: "khutbah" };
  if (v === "lectures:lesson") return { category: "lectures", lectureType: "lesson" };
  return null;
}

/** بيضيف للكتالوج أي فيديو موجود في بلاي ليستات القناة ومش في الكتالوج، ومبيغيّرش اللي موجود */
export async function syncFromPlaylists(): Promise<ActionResult> {
  try {
    await assertAdmin();
    const items = { ...((await loadCatalog())?.items ?? {}) };
    // اللي اتمسح نهائيًا من اللوحة مش بيرجع تاني من البلاي ليستات
    const { getFresh } = await import("@/lib/admin/r2");
    const deleted = new Set((await getFresh<string[]>(DELETED_KEY)) ?? []);
    let added = 0;
    for (const cat of ["fard", "taraweeh", "lectures"] as const) {
      for (const r of await fetchFromPlaylists(cat)) {
        const [id, entry] = toEntry(r);
        if (items[id] || deleted.has(id)) continue;
        items[id] = entry;
        added++;
      }
    }
    await saveCatalog(items);
    refreshAll();
    return { ok: true, message: `تمت إضافة ${added} تسجيل، والكتالوج فيه ${Object.keys(items).length} تسجيل.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الإنشاء" };
  }
}

/** تصنيف تسجيل جديد من "بانتظار التصنيف" */
export async function classifyPending(videoId: string, section: string, titleOverride?: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const items = { ...((await loadCatalog())?.items ?? {}) };
    const meta = (await adminManifest())[videoId];
    if (section === "hidden") {
      items[videoId] = { category: "fard", title: meta?.title ?? videoId, hidden: true, durationSec: meta?.duration };
    } else {
      const cls = parseSection(section);
      const title = (titleOverride || meta?.title || "").trim();
      if (!cls) return { ok: false, message: "اختر القسم" };
      if (!title) return { ok: false, message: "اكتب عنوان التسجيل" };
      const r = recordingFromTitle(videoId, title, meta?.uploadedAt, cls);
      if (!r) return { ok: false, message: "تعذّر قراءة العنوان" };
      const [, entry] = toEntry(r);
      if (isCustomKey(videoId)) {
        // تسجيل خاص: من غير صورة يوتيوب، وتاريخ الإضافة = دلوقتي عشان يظهر كجديد
        delete entry.imageUrl;
        entry.addedAt = new Date().toISOString();
      }
      items[videoId] = { ...entry, durationSec: meta?.duration };
    }
    await saveCatalog(items);
    refreshRecordings(entryRecordings(items, [videoId]));
    return { ok: true, message: "تم التصنيف" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

export interface EntryPatch {
  section?: string;
  title?: string;
  subtitle?: string;
  hijriYear?: number | null;
  hijriMonth?: number | null;
  hijriDay?: number | null;
  hidden?: boolean;
  /** السور بإيدك؛ مصفوفة فاضية = نرجع نقرا من الوصف */
  surahs?: number[];
  /** للفروض: الصلاة أو الصلوات اللي في التسجيل (اسم الفرض بيتبني منها) */
  prayers?: Prayer[];
  /** للتراويح: رقم الليلة */
  night?: number | null;
  /** للتراويح: التراويح ولا التهجد، وأنهي تسليمات (null = مش محدد) */
  nightPrayer?: "taraweeh" | "tahajjud" | null;
  nightPart?: RecordingNightPart | null;
}

/** بيطبّق تعديل على سطر في الكتالوج (من غير حفظ) */
function patchEntry(videoId: string, e: CatalogEntry, patch: EntryPatch): CatalogEntry {
  // تغيير القسم: نعيد قراءة العنوان الأصلي بقواعد القسم الجديد (التاريخ والصلاة ورقم الليلة)
  const cls = patch.section ? parseSection(patch.section) : null;
  if (cls && (cls.category !== e.category || cls.lectureType !== e.lectureType)) {
    const r = recordingFromTitle(videoId, e.searchText || e.title || videoId, e.addedAt, cls);
    if (r) {
      const rebuilt = toEntry(r)[1];
      if (isCustomKey(videoId)) {
        delete rebuilt.imageUrl;
        rebuilt.addedAt = e.addedAt;
      }
      e = { ...rebuilt, durationSec: e.durationSec, hidden: e.hidden };
    }
  }
  const num = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? undefined : v);
  e = {
    ...e,
    ...(patch.title !== undefined && { title: patch.title.trim() }),
    ...(patch.subtitle !== undefined && { subtitle: patch.subtitle.trim() || undefined }),
    ...(patch.hijriYear !== undefined && { hijriYear: num(patch.hijriYear) }),
    ...(patch.hijriMonth !== undefined && { hijriMonth: num(patch.hijriMonth) }),
    ...(patch.hijriDay !== undefined && { hijriDay: num(patch.hijriDay) }),
    ...(patch.hidden !== undefined && { hidden: patch.hidden || undefined }),
    ...(patch.surahs !== undefined && {
      surahs: [...new Set(patch.surahs.filter((n) => n >= 1 && n <= 114))].sort((a, b) => a - b),
    }),
  };
  if (e.surahs && !e.surahs.length) delete e.surahs;
  if (patch.prayers?.length && e.category === "fard") {
    const order: Prayer[] = ["fajr", "maghrib", "isha", "jumuah", "eid", "istisqa", "kusuf", "khusuf"];
    const list = order.filter((p) => patch.prayers!.includes(p));
    e = { ...e, prayer: list[0], prayerLabel: prayerLabel(list) };
  }
  if (patch.night !== undefined && e.category === "taraweeh") {
    const n = num(patch.night);
    e = { ...e, night: n && n >= 1 && n <= 30 ? n : undefined };
  }
  if (e.category === "taraweeh") {
    if (patch.nightPrayer !== undefined) e = { ...e, nightPrayer: patch.nightPrayer === "taraweeh" || patch.nightPrayer === "tahajjud" ? patch.nightPrayer : undefined };
    if (patch.nightPart !== undefined) e = { ...e, nightPart: patch.nightPart && ["first", "second", "last", "witr"].includes(patch.nightPart) ? patch.nightPart : undefined };
  }
  return e;
}

/** تعديل تسجيل موجود في الكتالوج */
export async function updateEntry(videoId: string, patch: EntryPatch): Promise<ActionResult> {
  try {
    await assertAdmin();
    const items = { ...((await loadCatalog())?.items ?? {}) };
    const e: CatalogEntry | undefined = items[videoId];
    if (!e) return { ok: false, message: "التسجيل غير موجود في الكتالوج" };
    items[videoId] = patchEntry(videoId, e, patch);
    await saveCatalog(items);
    // القديم كمان: لو القسم اتغيّر، رابط الصفحة القديمة يتمسح
    refreshRecordings([fromEntry(videoId, e), ...entryRecordings(items, [videoId])]);
    return { ok: true, message: "تم الحفظ" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/**
 * تصنيف تسجيل مستني (أو اترفع دلوقتي) وحفظ حقوله في خطوة واحدة (نسخة احتياطية واحدة بدل كذا).
 * العنوان الأصلي بيتقري الأول (التاريخ والصلاة والليلة)، وبعدين الحقول اللي اتكتبت بإيدك بتغلب عليه.
 */
export async function classifyWith(videoId: string, patch: EntryPatch & { section: string }, sourceTitle?: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const items = { ...((await loadCatalog())?.items ?? {}) };
    if (items[videoId]) return updateEntry(videoId, patch);
    const meta = (await adminManifest())[videoId];
    const cls = parseSection(patch.section);
    if (!cls) return { ok: false, message: "اختر القسم" };
    const title = (sourceTitle || meta?.title || patch.title || "").trim() || videoId;
    const r = recordingFromTitle(videoId, title, meta?.uploadedAt, cls);
    if (!r) return { ok: false, message: "تعذّر قراءة العنوان" };
    const [, entry] = toEntry(r);
    if (isCustomKey(videoId)) {
      // تسجيل خاص: من غير صورة يوتيوب، وتاريخ الإضافة = دلوقتي عشان يظهر كجديد
      delete entry.imageUrl;
      entry.addedAt = new Date().toISOString();
    }
    items[videoId] = patchEntry(videoId, { ...entry, durationSec: meta?.duration }, { ...patch, section: undefined });
    await saveCatalog(items);
    refreshRecordings(entryRecordings(items, [videoId]));
    return { ok: true, message: patch.hidden ? "اتصنّف ومخفي" : "اتصنّف، وظاهر على الموقع" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/**
 * حفظ السور اللي سكريبت «ربط السور» طلّعها من الصوت، بعد ما تراجعها في اللوحة.
 * السور اللي الموقع كان قاريها من الوصف (لو فيه) بتفضل، والجديدة بتنضاف عليها.
 */
export async function saveDetectedSurahs(rows: { id: string; surahs: number[] }[]): Promise<ActionResult> {
  try {
    await assertAdmin();
    const items = { ...((await loadCatalog())?.items ?? {}) };
    let n = 0;
    const changed: string[] = [];
    for (const { id, surahs } of rows.slice(0, 1000)) {
      const e = items[id];
      const clean = (surahs ?? []).filter((x) => Number.isInteger(x) && x >= 1 && x <= 114);
      if (!e || !clean.length) continue;
      const base = e.surahs?.length ? e.surahs : surahsMentioned(fromEntry(id, e));
      items[id] = { ...e, surahs: [...new Set([...base, ...clean])].sort((a, b) => a - b) };
      changed.push(id);
      n++;
    }
    if (!n) return { ok: false, message: "مفيش تسجيلات اتربطت" };
    await saveCatalog(items);
    refreshRecordings(entryRecordings(items, changed));
    return { ok: true, message: `اتربط ${n} ${n === 1 ? "تسجيل" : "تسجيلات"} بالسور` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/**
 * ربط كذا تسجيل بسورة مرة واحدة (من جدول التسجيلات).
 * السور اللي الموقع كان قاريها من الوصف بتفضل، والسورة الجديدة بتنضاف عليها.
 */
export async function linkSurahMany(keys: string[], surah: number): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!Number.isInteger(surah) || surah < 1 || surah > 114) return { ok: false, message: "اختار سورة" };
    const items = { ...((await loadCatalog())?.items ?? {}) };
    let n = 0;
    const changed: string[] = [];
    for (const key of keys.slice(0, 200)) {
      const e = items[key];
      if (!e) continue;
      const base = e.surahs?.length ? e.surahs : surahsMentioned(fromEntry(key, e));
      items[key] = { ...e, surahs: [...new Set([...base, surah])].sort((a, b) => a - b) };
      changed.push(key);
      n++;
    }
    if (!n) return { ok: false, message: "مفيش تسجيلات اتربطت" };
    await saveCatalog(items);
    refreshRecordings(entryRecordings(items, changed));
    return { ok: true, message: `اتربط ${n} ${n === 1 ? "تسجيل" : "تسجيلات"}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/** إضافة كذا تلاوة لقائمة «تلاوة اليوم» العامة. ids بالشكل اللي الموقع بيستخدمه (yt-… أو custom-…) */
export async function addDailyMany(ids: string[]): Promise<ActionResult> {
  try {
    await assertAdmin();
    const all = await allRecordingIds();
    const ok = ids.filter((id) => all.has(id));
    if (!ok.length) return { ok: false, message: "التسجيلات دي مش ظاهرة في الموقع (مخفية؟)" };
    const doc = await loadDailyData();
    const added = ok.filter((id) => !doc.pool.includes(id));
    await saveDaily({ ...doc, pool: [...doc.pool, ...added] });
    refreshDaily();
    const skipped = ids.length - ok.length;
    return {
      ok: true,
      message: `اتضاف ${added.length} لتلاوة اليوم${ok.length > added.length ? ` (${ok.length - added.length} كانوا موجودين)` : ""}${skipped ? ` · ${skipped} مخفيين اتسابوا` : ""}`,
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/** «تحديث كل الكاش»: بيمسح كاش الموقع كله مرة واحدة (بعد نقل الاستضافة، أو لو صفحة عالقة على نسخة قديمة) */
export async function refreshEverything(): Promise<{ ok: boolean; message: string }> {
  await assertAdmin();
  refreshAll();
  return { ok: true, message: "اتمسح كاش الموقع كله، والصفحات هتتبني من جديد مع أول زيارة" };
}

export async function refreshManifest() {
  await assertAdmin();
  revalidateTag(MANIFEST_TAG);
  revalidatePath("/admin/recordings");
}

// ---------- تلاوة اليوم ----------

/** كل تسجيلات الموقع (بما فيها المصحف) بالـ ID بتاع صفحتها */
async function allRecordingIds(): Promise<Map<string, string>> {
  const lists = await Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug }).catch(() => [])));
  return new Map(lists.flat().map((r) => [r.id, r.title || r.prayerLabel || r.id]));
}

/** "https://…/fard/yt-abc" أو "yt-abc" ← "yt-abc" */
function recordingRef(input: string): string {
  const s = input.trim();
  try {
    return decodeURIComponent(new URL(s).pathname.split("/").filter(Boolean).pop() ?? "");
  } catch {
    return s;
  }
}

function refreshDaily() {
  revalidateTag(DAILY_TAG);
  revalidatePath("/");
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function addDaily(input: string, date?: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const id = recordingRef(input);
    const all = await allRecordingIds();
    if (!all.has(id)) return { ok: false, message: "لم أجد تسجيلًا بهذا الرابط. انسخ رابط صفحة التلاوة من الموقع." };
    const doc = await loadDailyData();
    const pool = doc.pool.includes(id) ? doc.pool : [...doc.pool, id];
    const pinned = { ...doc.pinned };
    if (date && ISO_DATE.test(date)) pinned[date] = id;
    await saveDaily({ ...doc, pool, pinned });
    refreshDaily();
    return { ok: true, message: date ? `تمت الإضافة وتثبيتها يوم ${date}` : `تمت الإضافة: ${all.get(id)}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

export async function removeDaily(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const doc = await loadDailyData();
    const pinned = Object.fromEntries(Object.entries(doc.pinned).filter(([, v]) => v !== id));
    await saveDaily({ ...doc, pool: doc.pool.filter((x) => x !== id), pinned });
    refreshDaily();
    return { ok: true, message: "تم الحذف" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحذف" };
  }
}

export async function unpinDaily(date: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const doc = await loadDailyData();
    const pinned = { ...doc.pinned };
    delete pinned[date];
    await saveDaily({ ...doc, pinned });
    refreshDaily();
    return { ok: true, message: "تم إلغاء التثبيت" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/**
 * فترة: من يوم لحد يوم، وكذا تلاوة بتتبدّل كل يوم بالدور.
 * links: رابط صفحة كل تلاوة في سطر.
 */
export async function addDailyPeriod(links: string, from: string, to: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!ISO_DATE.test(from) || !ISO_DATE.test(to)) return { ok: false, message: "اختار تاريخ البداية والنهاية." };
    if (to < from) return { ok: false, message: "تاريخ النهاية قبل البداية." };
    const refs = links.split(/\s+/).map((l) => l.trim()).filter(Boolean).map(recordingRef);
    if (refs.length === 0) return { ok: false, message: "حط رابط تلاوة واحدة على الأقل (كل رابط في سطر)." };
    const all = await allRecordingIds();
    const missing = refs.filter((id) => !all.has(id));
    if (missing.length) return { ok: false, message: `مش لاقي ${missing.length === 1 ? "التسجيل ده" : "التسجيلات دي"}: ${missing.join("، ")}` };
    const ids = [...new Set(refs)];
    const doc = await loadDailyData();
    const periods = doc.periods ?? [];
    const overlap = periods.find((p) => from <= p.to && to >= p.from);
    if (overlap) return { ok: false, message: `الفترة دي داخلة في فترة موجودة (${overlap.from} ← ${overlap.to}). امسحها الأول أو غيّر التواريخ.` };
    const next = [...periods, { id: `p${Date.now().toString(36)}`, from, to, ids }].sort((a, b) => a.from.localeCompare(b.from));
    await saveDaily({ ...doc, periods: next });
    refreshDaily();
    return { ok: true, message: `اتضافت فترة فيها ${ids.length} ${ids.length === 1 ? "تلاوة" : "تلاوات"}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

export async function removeDailyPeriod(periodId: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const doc = await loadDailyData();
    await saveDaily({ ...doc, periods: (doc.periods ?? []).filter((p) => p.id !== periodId) });
    refreshDaily();
    return { ok: true, message: "اتمسحت الفترة" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحذف" };
  }
}

// ---------- الإشعارات ----------

export async function sendPush(title: string, body: string, url: string, en?: { title: string; body: string }): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!title.trim() || !body.trim()) return { ok: false, message: "اكتب العنوان والنص" };
    const path = url.trim() ? (url.trim().startsWith("/") ? url.trim() : new URL(url.trim()).pathname) : "/";
    // الإنجليزي اختياري: لو ناقص، المشتركين الإنجليزي بيوصلهم العربي
    const english = en?.title.trim() && en.body.trim() ? { title: en.title.trim(), body: en.body.trim() } : undefined;
    const r = await broadcast("recitations", { title: title.trim(), body: body.trim(), url: path, en: english });
    return {
      ok: true,
      message: `تم الإرسال إلى ${r.sent} جهاز${r.removed ? `، وحذف ${r.removed} اشتراك منتهي` : ""}${r.failed ? `، وتعذّر ${r.failed}` : ""}.`,
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الإرسال" };
  }
}

/** تشغيل/إيقاف الإشعارات التلقائية: الإذاعة (٣ مرات في اليوم) وأحسن مقطع في الأسبوع */
export async function setRadioAuto(enabled: boolean, weekly: boolean): Promise<ActionResult> {
  try {
    await assertAdmin();
    await saveRadioAuto({ enabled: Boolean(enabled), weekly: Boolean(weekly) });
    revalidatePath("/admin/notify");
    return { ok: true, message: "اتحفظ ✓ التغيير هيمشي من أقرب ميعاد." };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

// ---------- النسخ الاحتياطية ----------

export interface BackupDiff {
  /** هيتشال لو استرجعت (اتضاف بعد النسخة دي) */
  removed: string[];
  /** هيرجع لو استرجعت (اتشال بعد النسخة دي) */
  restored: string[];
  /** هيرجع لشكله القديم */
  changed: string[];
  /** عدد كل نوع قبل ما نقصّ القايمة */
  counts: { removed: number; restored: number; changed: number };
}

/** الفرق بين نسخة احتياطية والشكل الحالي: إيه اللي هيتغير لو استرجعتها */
export async function backupDiff(name: string, key: string): Promise<{ ok: true; diff: BackupDiff } | { ok: false; message: string }> {
  try {
    await assertAdmin();
    if (!(name in BACKUP_FILES) || !key.startsWith(`admin/backups/${name}/`)) return { ok: false, message: "نسخة غير صحيحة" };
    const { getFresh } = await import("@/lib/admin/r2");
    const [old, cur] = await Promise.all([getFresh<Record<string, unknown>>(key), getFresh<Record<string, unknown>>(BACKUP_FILES[name as BackupName].key)]);
    if (!old) return { ok: false, message: "النسخة مش موجودة" };

    // كل ملف بيتحوّل لـ «مفتاح ← (اسم يتقري، المحتوى)» عشان نقارن
    type Row = [string, { label: string; json: string }];
    const rows = (doc: Record<string, unknown> | null): Map<string, { label: string; json: string }> => {
      const out: Row[] = [];
      if (!doc) return new Map();
      if (name === "catalog") {
        for (const [id, e] of Object.entries((doc.items ?? {}) as Record<string, CatalogEntry>)) {
          const r = normalizeRecording(fromEntry(id, e));
          out.push([id, { label: `${r.title || r.prayerLabel || id}${e.hidden ? " (مخفي)" : ""}`, json: JSON.stringify(e) }]);
        }
      } else if (name === "imamate") {
        for (const w of (doc.weeks ?? []) as { from: string }[]) out.push([`w${w.from}`, { label: `فترة ${w.from}`, json: JSON.stringify(w) }]);
        for (const f of (doc.fridays ?? []) as { date: string }[]) out.push([`f${f.date}`, { label: `جمعة ${f.date}`, json: JSON.stringify(f) }]);
        for (const n of (doc.ramadan ?? []) as { year: number; night: number }[])
          out.push([`r${n.year}-${n.night}`, { label: `ليلة ${n.night} رمضان ${n.year}`, json: JSON.stringify(n) }]);
      } else {
        for (const id of (doc.pool ?? []) as string[]) out.push([`p${id}`, { label: `في القائمة العامة: ${id}`, json: id }]);
        for (const [d, id] of Object.entries((doc.pinned ?? {}) as Record<string, string>)) out.push([`d${d}`, { label: `مثبّتة يوم ${d}`, json: id }]);
        for (const p of (doc.periods ?? []) as { id: string; from: string; to: string }[])
          out.push([`f${p.id}`, { label: `فترة ${p.from} ← ${p.to}`, json: JSON.stringify(p) }]);
      }
      return new Map(out);
    };
    const a = rows(old);
    const b = rows(cur);
    const removed = [...b.keys()].filter((k) => !a.has(k)).map((k) => b.get(k)!.label);
    const restored = [...a.keys()].filter((k) => !b.has(k)).map((k) => a.get(k)!.label);
    const changed = [...a.keys()].filter((k) => b.has(k) && a.get(k)!.json !== b.get(k)!.json).map((k) => a.get(k)!.label);
    const cut = (l: string[]) => l.slice(0, 25);
    return {
      ok: true,
      diff: { removed: cut(removed), restored: cut(restored), changed: cut(changed), counts: { removed: removed.length, restored: restored.length, changed: changed.length } },
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر قراءة النسخة" };
  }
}

export async function restoreBackupAction(name: string, key: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!(name in BACKUP_FILES)) return { ok: false, message: "ملف غير معروف" };
    await restoreBackup(name as BackupName, key);
    // الموقع واللوحة يقروا النسخة المسترجعة على طول
    revalidateTag(CATALOG_TAG);
    revalidateTag(IMAMATE_TAG);
    revalidateTag(DAILY_TAG);
    revalidatePath("/", "layout");
    return { ok: true, message: "تم الاسترجاع، والموقع اتحدّث." };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الاسترجاع" };
  }
}

/** جُمَع الشيخ (خطيب وإمام، أو احتياطي) */
export async function saveFridays(fridays: unknown): Promise<ActionResult> {
  try {
    await assertAdmin();
    const doc = await currentDoc();
    const clean = cleanFridays(fridays);
    await saveImamateDoc({ ...doc, fridays: clean });
    refreshSite();
    return { ok: true, message: `تم حفظ ${clean.length} جمعة وتحديث الموقع.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

// ---------- رفع تسجيل من لوحة التحكم ----------
// المتصفح بيطلب روابط رفع مؤقتة، يرفع الملفات على R2 مباشرة، وبعدين يسجّل التسجيل في الفهرس.

export interface UploadSlot {
  id: string;
  audioKey: string;
  audioUrl: string;
  imageKey?: string;
  imageUrl?: string;
}

const AUDIO_EXT = /\.(mp3|m4a)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

/** روابط رفع لتسجيل واحد (وغلافه لو موجود). الاسم بيتعمل تلقائي، فاسم الملف عندك ممكن يبقى عربي */
export async function prepareUpload(audioName: string, imageName?: string): Promise<{ ok: true; slot: UploadSlot } | { ok: false; message: string }> {
  try {
    await assertAdmin();
    const audioExt = audioName.match(AUDIO_EXT)?.[1]?.toLowerCase();
    if (!audioExt) return { ok: false, message: "الصوت لازم يبقى mp3 أو m4a" };
    const imageExt = imageName?.match(IMAGE_EXT)?.[1]?.toLowerCase().replace("jpeg", "jpg");
    if (imageName && !imageExt) return { ok: false, message: "الغلاف لازم يبقى jpg أو png أو webp" };

    const { presignPut } = await import("@/lib/admin/r2");
    const now = new Date();
    const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
    const name = `rec-${stamp}-${Math.random().toString(36).slice(2, 8)}`;
    const audioKey = `custom/${name}.${audioExt}`;
    const imageKey = imageExt ? `custom/${name}.${imageExt}` : undefined;
    return {
      ok: true,
      slot: {
        id: `custom-${name}`,
        audioKey,
        audioUrl: await presignPut(audioKey),
        ...(imageKey && { imageKey, imageUrl: await presignPut(imageKey) }),
      },
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر تجهيز الرفع" };
  }
}

/**
 * بعد ما الملفات تترفع: التسجيل بيتضاف للفهرس، ولو اخترت قسم بيتصنّف على طول.
 * الفهرس بيتقري من غير cache قبل التعديل، عشان منمسحش حاجة اتضافت من مكان تاني.
 */
export async function registerUpload(input: {
  slot: Pick<UploadSlot, "id" | "audioKey" | "imageKey">;
  title: string;
  duration?: number;
  section?: string;
  /** بيتحفظوا بعد التصنيف (لازم يكون فيه قسم) */
  subtitle?: string;
  hijriDay?: number;
  hijriMonth?: number;
  hijriYear?: number;
}): Promise<ActionResult> {
  try {
    await assertAdmin();
    const { getFresh, putJson } = await import("@/lib/admin/r2");
    const { id, audioKey, imageKey } = input.slot;
    if (!id.startsWith("custom-rec-") || !audioKey.startsWith("custom/")) return { ok: false, message: "بيانات الرفع غير صحيحة" };
    const title = input.title.trim();
    if (!title) return { ok: false, message: "اكتب عنوان التسجيل" };

    const manifest = (await getFresh<Record<string, unknown>>("manifest.json")) ?? {};
    manifest[id] = {
      file: audioKey,
      ...(input.duration && { duration: Math.round(input.duration) }),
      title,
      uploadedAt: new Date().toISOString(),
      ...(imageKey && { image: imageKey }),
    };
    await putJson("manifest.json", manifest);
    // لسه «بانتظار التصنيف» ومش ظاهر على الموقع: مفيش داعي نمسح كاش الموقع، التصنيف هو اللي بيحدّث صفحاته
    revalidatePath("/admin/recordings");

    if (input.section) {
      const r = await classifyPending(id, input.section, title);
      if (!r.ok) return { ok: false, message: `اترفع، بس التصنيف فشل: ${r.message}. صنّفه من صفحة التسجيلات.` };
      // الوصف والتاريخ اللي اتكتبوا بإيدك بيغلبوا على اللي اتقرا من العنوان
      const hasDate = input.hijriYear || input.hijriMonth || input.hijriDay;
      if (input.subtitle?.trim() || hasDate) {
        const u = await updateEntry(id, {
          ...(input.subtitle?.trim() && { subtitle: input.subtitle }),
          ...(hasDate && { hijriYear: input.hijriYear ?? null, hijriMonth: input.hijriMonth ?? null, hijriDay: input.hijriDay ?? null }),
        });
        if (!u.ok) return { ok: false, message: `اترفع واتصنّف، بس الوصف أو التاريخ محفظوش: ${u.message}` };
      }
      return { ok: true, message: "اترفع واتصنّف، وظاهر على الموقع" };
    }
    return { ok: true, message: "اترفع، ومستني التصنيف في صفحة التسجيلات" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر تسجيل الرفع" };
  }
}

// ---------- الأغلفة: ربط صورة بتسجيل خاص بعد رفعه ----------

/** رابط رفع لغلاف تسجيل موجود. الاسم فيه وقت عشان المتصفح ميعرضش الصورة القديمة من الـ cache */
export async function prepareCover(id: string, imageName: string): Promise<{ ok: true; key: string; url: string } | { ok: false; message: string }> {
  try {
    await assertAdmin();
    if (!isCustomKey(id)) return { ok: false, message: "الأغلفة للتسجيلات الخاصة بس (فيديوهات يوتيوب ليها صورتها)" };
    const ext = imageName.match(IMAGE_EXT)?.[1]?.toLowerCase().replace("jpeg", "jpg");
    if (!ext) return { ok: false, message: "الغلاف لازم يبقى jpg أو png أو webp" };
    const { presignPut } = await import("@/lib/admin/r2");
    const key = `custom/${id.slice("custom-".length)}-cover-${Date.now().toString(36)}.${ext}`;
    return { ok: true, key, url: await presignPut(key) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر تجهيز الرفع" };
  }
}

/** بعد رفع الغلاف: بيتسجّل في الفهرس مكان القديم، والقديم بيتمسح من R2 */
export async function attachCover(id: string, key: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isCustomKey(id) || !key.startsWith(`custom/${id.slice("custom-".length)}`)) return { ok: false, message: "بيانات الغلاف غير صحيحة" };
    const { deleteKey, getFresh, putJson } = await import("@/lib/admin/r2");
    const manifest = (await getFresh<Record<string, { image?: string }>>("manifest.json")) ?? {};
    const entry = manifest[id];
    if (!entry) return { ok: false, message: "التسجيل مش موجود في الفهرس" };
    const old = entry.image;
    manifest[id] = { ...entry, image: key };
    await putJson("manifest.json", manifest);
    if (old && old !== key) await deleteKey(old).catch(() => undefined);
    refreshRecordings(entryRecordings((await loadCatalog())?.items ?? {}, [id]));
    revalidatePath("/admin/recordings");
    revalidatePath("/admin/upload");
    return { ok: true, message: "الغلاف اتحفظ" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر حفظ الغلاف" };
  }
}

// ---------- مسح تسجيلات لسه متصنّفتش ----------
// أي تسجيل في "بانتظار التصنيف" (مرفوع منك أو صوت فيديو من يوتيوب): ملفاته من R2 وسطره من الفهرس.
// التسجيلات المصنّفة مبتتمسحش من هنا (ليها "إخفاء من الموقع").

/** ملفات الصوت والصور بس، عشان مستحيل نمسح ملف بيانات بالغلط */
const DELETABLE = /\.(mp3|m4a|jpe?g|png|webp)$/i;

export async function deletePendingMany(ids: string[]): Promise<ActionResult & { deleted?: string[] }> {
  try {
    await assertAdmin();
    if (!ids.length) return { ok: false, message: "مفيش تسجيلات محددة" };
    const catalog = (await loadCatalog())?.items ?? {};
    const { deleteKey, getFresh, putJson } = await import("@/lib/admin/r2");
    const manifest = (await getFresh<Record<string, { file?: string; image?: string }>>("manifest.json")) ?? {};
    const deleted: string[] = [];
    const files: string[] = [];
    for (const id of ids) {
      const entry = manifest[id];
      if (!entry || catalog[id]) continue;
      delete manifest[id];
      deleted.push(id);
      for (const k of [entry.file, entry.image]) if (k && DELETABLE.test(k) && !k.startsWith("admin/")) files.push(k);
    }
    if (!deleted.length) return { ok: false, message: "التسجيلات دي مش في «بانتظار التصنيف»" };
    // الفهرس الأول في كتابة واحدة، والملفات بعده: لو المسح وقع في النص، الموقع مش هيشاور على ملف مش موجود
    await putJson("manifest.json", manifest);
    for (const k of files) await deleteKey(k).catch(() => undefined);
    // كانوا «بانتظار التصنيف» ومش ظاهرين على الموقع: مفيش داعي نمسح كاش الموقع
    revalidatePath("/admin/recordings");
    revalidatePath("/admin/upload");
    return { ok: true, deleted, message: deleted.length === 1 ? "اتمسح نهائيًا" : `اتمسح ${deleted.length} تسجيل نهائيًا` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر المسح" };
  }
}

/** التسجيلات اللي اتمسحت نهائيًا (عشان «إضافة الناقص من البلاي ليستات» مترجعهاش) */
const DELETED_KEY = "admin/deleted.json";

/** إخفاء أو إظهار كذا تسجيل مرة واحدة */
export async function setEntriesHidden(ids: string[], hidden: boolean): Promise<ActionResult> {
  try {
    await assertAdmin();
    const items = { ...((await loadCatalog())?.items ?? {}) };
    let n = 0;
    const changed: string[] = [];
    for (const id of ids) {
      if (!items[id] || !!items[id].hidden === hidden) continue;
      items[id] = { ...items[id], hidden: hidden || undefined };
      changed.push(id);
      n++;
    }
    if (!n) return { ok: true, message: hidden ? "كلهم مخفيين أصلًا" : "كلهم ظاهرين أصلًا" };
    await saveCatalog(items);
    refreshRecordings(entryRecordings(items, changed));
    return { ok: true, message: `${hidden ? "اتخفى" : "ظهر"} ${n.toLocaleString("ar-EG")} تسجيل` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/**
 * مسح تسجيلات من الموقع نهائيًا: من الكتالوج والفهرس، وملفات الصوت والغلاف من R2.
 * فيديوهات يوتيوب نفسها بتفضل على يوتيوب، بس مش هترجع للموقع.
 */
export async function deleteEntries(ids: string[]): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!ids.length) return { ok: false, message: "مفيش تسجيلات محددة" };
    const items = { ...((await loadCatalog())?.items ?? {}) };
    const { deleteKey, getFresh, putJson } = await import("@/lib/admin/r2");
    const manifest = (await getFresh<Record<string, { file?: string; image?: string }>>("manifest.json")) ?? {};
    const files: string[] = [];
    const gone: string[] = [];
    const goneRecs = entryRecordings(items, ids);
    for (const id of ids) {
      if (!items[id]) continue;
      delete items[id];
      gone.push(id);
      const m = manifest[id];
      if (m) {
        for (const k of [m.file, m.image]) if (k && DELETABLE.test(k) && !k.startsWith("admin/")) files.push(k);
        delete manifest[id];
      }
    }
    if (!gone.length) return { ok: false, message: "التسجيلات دي مش موجودة" };
    // الكتالوج والفهرس الأول، والملفات بعدهم: لو المسح وقع في النص، الموقع مش هيشاور على ملف مش موجود
    await saveCatalog(items);
    await putJson("manifest.json", manifest);
    const old = (await getFresh<string[]>(DELETED_KEY)) ?? [];
    await putJson(DELETED_KEY, [...new Set([...old, ...gone.filter((id) => !isCustomKey(id))])]);
    for (const k of files) await deleteKey(k).catch(() => undefined);
    refreshRecordings(goneRecs);
    return { ok: true, message: gone.length === 1 ? "اتمسح نهائيًا" : `اتمسح ${gone.length.toLocaleString("ar-EG")} تسجيل نهائيًا` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر المسح" };
  }
}

export async function deletePending(id: string): Promise<ActionResult> {
  return deletePendingMany([id]);
}

/**
 * بعد رفع دفعة تسجيلات: إشعار واحد للمشتركين (عشان ١٠ ملفات متبقاش ١٠ إشعارات).
 * تسجيل واحد: إشعار باسمه ورابطه. أكتر: "اتضافت ٣ تلاوات جديدة".
 */
export async function notifyNewUploads(ids: string[]): Promise<ActionResult> {
  try {
    await assertAdmin();
    const items = (await loadCatalog())?.items ?? {};
    const shown = ids.filter((id) => items[id] && !items[id].hidden);
    if (!shown.length) return { ok: true, message: "مفيش تسجيلات ظاهرة نبعت عنها" };
    const first = normalizeRecording(fromEntry(shown[0], items[shown[0]]));
    const msg =
      shown.length === 1
        ? {
            title: "تلاوة جديدة للشيخ ياسر الدوسري",
            body: first.title || first.prayerLabel || "",
            url: `/${first.category}/${first.id}`,
            en: { title: "New recitation by Sheikh Yasser Al-Dosari", body: first.titleEn || first.title || "" },
          }
        : {
            title: "تلاوات جديدة للشيخ ياسر الدوسري",
            body: `اتضافت ${shown.length.toLocaleString("ar-EG")} تلاوات جديدة`,
            url: "/",
            en: { title: "New recitations by Sheikh Yasser Al-Dosari", body: `${shown.length} new recitations were added` },
          };
    const r = await broadcast("recitations", msg);
    return { ok: true, message: `اتبعت الإشعار لـ ${r.sent} مشترك` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر إرسال الإشعار" };
  }
}

// ---------- «مقتطفات»: رفع وإدارة المقاطع القصيرة ----------

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)$/i;

/** روابط رفع مؤقتة للفيديو وصورته المصغّرة */
export async function prepareClip(
  videoName: string,
): Promise<{ ok: true; id: string; videoKey: string; videoUrl: string; posterKey: string; posterUrl: string } | { ok: false; message: string }> {
  try {
    await assertAdmin();
    const ext = videoName.match(VIDEO_EXT)?.[1]?.toLowerCase().replace("m4v", "mp4");
    if (!ext) return { ok: false, message: "الفيديو لازم يبقى mp4 أو webm أو mov" };
    const { presignPut } = await import("@/lib/admin/r2");
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const id = `clip-${stamp}-${Math.random().toString(36).slice(2, 8)}`;
    const videoKey = `clips/${id}.${ext}`;
    const posterKey = `clips/${id}-poster.jpg`;
    return { ok: true, id, videoKey, videoUrl: await presignPut(videoKey), posterKey, posterUrl: await presignPut(posterKey) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر تجهيز الرفع" };
  }
}

export interface ClipInput {
  title: string;
  description?: string;
  recordingId?: string;
  /** التصنيف: نص حر، والقايمة في الفورم بتقترح اللي اتكتب قبل كده */
  tag?: string;
}

/** حقول قديمة اتشالت من المقاطع (المصدر والآيات): بتتمسح من المقطع أول ما يتعدّل */
const OLD_CLIP_FIELDS = ["sourceUrl", "sourceName", "surah", "ayahFrom", "ayahTo"] as const;

function cleanClip(input: ClipInput): ClipInput | string {
  const title = input.title.trim();
  if (!title) return "اكتب عنوان المقطع";
  // مسافات زيادة بتتشال عشان «تلاوة  عراقية» و«تلاوة عراقية» يبقوا تصنيف واحد
  const tag = input.tag?.replace(/\s+/g, " ").trim() || undefined;
  if (tag && tag.length > 30) return "التصنيف طويل، خليه أقل من ٣٠ حرف";
  return {
    title,
    description: input.description?.trim() || undefined,
    recordingId: input.recordingId?.trim() || undefined,
    tag,
  };
}

function refreshClips() {
  revalidateTag(CLIPS_TAG);
  revalidatePath("/clips");
  revalidatePath("/video-sitemap.xml");
  revalidatePath("/");
  revalidatePath("/admin/clips");
}

/** بعد رفع الفيديو: المقطع بيتضاف لـ clips.json، ولو اخترت بيتبعت إشعار */
export async function saveClip(input: ClipInput & { id: string; videoKey: string; posterKey?: string; notify?: boolean }): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!input.id.startsWith("clip-") || !input.videoKey.startsWith(`clips/${input.id}`)) return { ok: false, message: "بيانات الرفع غير صحيحة" };
    const meta = cleanClip(input);
    if (typeof meta === "string") return { ok: false, message: meta };
    const { getFresh, putJson } = await import("@/lib/admin/r2");
    const list = (await getFresh<Clip[]>(CLIPS_KEY)) ?? [];
    const clip: Clip = {
      id: input.id,
      ...meta,
      videoKey: input.videoKey,
      ...(input.posterKey?.startsWith(`clips/${input.id}`) && { posterKey: input.posterKey }),
      createdAt: new Date().toISOString(),
    } as Clip;
    await putJson(CLIPS_KEY, [...list.filter((c) => c.id !== clip.id), clip]);
    refreshClips();
    if (input.notify) {
      const r = await broadcast("recitations", {
        title: "مقتطف جديد للشيخ ياسر الدوسري",
        body: clip.title,
        en: { title: "New clip from Sheikh Yasser Al-Dosari", body: clip.title },
        url: `/clips?c=${clip.id}`,
        // غلاف المقطع كصورة كبيرة في الإشعار
        image: clipFileUrl(clip.posterKey),
      });
      return { ok: true, message: `اتضاف، واتبعت الإشعار لـ ${r.sent} مشترك` };
    }
    return { ok: true, message: "اتضاف للمقتطفات" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر حفظ المقطع" };
  }
}

/** تعديل بيانات مقطع موجود (من غير الفيديو)، أو إخفاؤه */
export async function updateClip(id: string, patch: Partial<ClipInput> & { hidden?: boolean }): Promise<ActionResult> {
  try {
    await assertAdmin();
    const { getFresh, putJson } = await import("@/lib/admin/r2");
    const list = (await getFresh<Clip[]>(CLIPS_KEY)) ?? [];
    const i = list.findIndex((c) => c.id === id);
    if (i < 0) return { ok: false, message: "المقطع مش موجود" };
    const cur = list[i];
    let next: Clip = { ...cur, ...(patch.hidden !== undefined && { hidden: patch.hidden || undefined }) };
    if (Object.keys(patch).some((k) => k !== "hidden")) {
      const meta = cleanClip({ ...cur, ...patch } as ClipInput);
      if (typeof meta === "string") return { ok: false, message: meta };
      next = { ...next, ...meta };
      for (const k of OLD_CLIP_FIELDS) delete (next as unknown as Record<string, unknown>)[k];
    }
    list[i] = next;
    await putJson(CLIPS_KEY, list);
    refreshClips();
    return { ok: true, message: patch.hidden === true ? "اتخفى من الموقع" : patch.hidden === false ? "ظاهر على الموقع" : "اتحفظ" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}

/** مسح مقطع نهائيًا: من القايمة، وملفاته من R2 */
export async function deleteClip(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const { deleteKey, getFresh, putJson } = await import("@/lib/admin/r2");
    const list = (await getFresh<Clip[]>(CLIPS_KEY)) ?? [];
    const clip = list.find((c) => c.id === id);
    if (!clip) return { ok: false, message: "المقطع مش موجود" };
    await putJson(
      CLIPS_KEY,
      list.filter((c) => c.id !== id),
    );
    for (const k of [clip.videoKey, clip.posterKey]) if (k?.startsWith("clips/")) await deleteKey(k).catch(() => undefined);
    refreshClips();
    return { ok: true, message: "اتمسح" };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر المسح" };
  }
}

// ---------- بلاغات الزوار ----------

/** «اتحلّت»: بيمسح كل بلاغات التلاوة دي */
export async function resolveReports(recordingId: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const { deleteReportsFor } = await import("@/lib/admin/reports");
    const n = await deleteReportsFor(recordingId);
    revalidatePath("/admin", "layout");
    return { ok: true, message: `اتمسح ${n} بلاغ.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "حصلت مشكلة." };
  }
}

/** مسح بلاغ واحد (مثلًا لو مش مشكلة حقيقية) */
export async function deleteReportAction(key: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const { deleteReport } = await import("@/lib/admin/reports");
    await deleteReport(key);
    revalidatePath("/admin", "layout");
    return { ok: true, message: "اتمسح البلاغ." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "حصلت مشكلة." };
  }
}

// ---------- وضع رمضان ----------

/** تلقائي بالتقويم، أو رمضان/عادي لكل الناس. بيحدّث كل صفحات الموقع */
export async function saveSeason(mode: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const { SEASON_MODES } = await import("@/lib/season");
    const { saveSeasonMode, SEASON_TAG } = await import("@/lib/admin/seasonStore");
    if (!SEASON_MODES.includes(mode as never)) return { ok: false, message: "اختيار غير معروف" };
    await saveSeasonMode(mode as (typeof SEASON_MODES)[number]);
    revalidateTag(SEASON_TAG);
    revalidatePath("/", "layout");
    return { ok: true, message: "تم الحفظ، والموقع هيتحدّث خلال دقيقة." };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "تعذّر الحفظ" };
  }
}
