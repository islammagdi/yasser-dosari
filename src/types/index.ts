export type Category = "fard" | "mushaf" | "taraweeh" | "lectures" | "rare";

/** الصلوات الجهرية اللي بيأمها الشيخ: الفروض الجهرية والجمعة والعيد، والاستسقاء والكسوف والخسوف */
export type Prayer = "fajr" | "maghrib" | "isha" | "jumuah" | "eid" | "istisqa" | "kusuf" | "khusuf";

/** جزء صلاة الليل في التسجيل (نفس أجزاء جدول رمضان) */
export type RecordingNightPart = NightPart;

export type LectureType = "khutbah" | "lesson";

/** جدول الإمامة بيشمل الصلوات الخمس */
export type ImamatePrayer = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha" | "taraweeh" | "tahajjud" | "jumuah";

/** موعد إمامة واحد من الجدول الأسبوعي */
export interface ImamateSlot {
  id: string;
  /** التاريخ الميلادي بتوقيت مكة: "2026-11-10" — الهجري بيتحسب منه تلقائيًا */
  date: string;
  prayer: ImamatePrayer;
  /** اختياري: وقت الصلاة بتوقيت مكة "20:30"، عشان الموعد يعدّي بعد الصلاة مش بنهاية اليوم */
  time?: string;
  /** وقت بداية الصلاة التقريبي بتوقيت مكة (للتقويم) */
  start?: string;
  /** لصلوات الليل (التراويح والتهجد): التاريخ اللي الليلة منسوبة له، "ليلة ١١" ← يوم ١١ */
  nightOf?: string;
  /** التراويح والتهجد بيتقسموا بين إمامين: التسليمات الأولى، أو الأخيرة مع الوتر */
  part?: NightPart;
  /** لجدول رمضان: رقم الليلة والسنة الهجرية */
  ramadanNight?: number;
  ramadanYear?: number;
  /** صلوات الشيخ في الأسبوع ده كله، عشان تتعرض تحت الموعد */
  weekPrayers?: ImamatePrayer[];
  /** الشيخ إمام احتياطي في الموعد ده (مش أكيد إنه هيصلي) */
  backup?: boolean;
}

/**
 * أجزاء صلاة الليل زي جدول الحرم. الليلة بتتقسم على إمامين أو ٣:
 * - إمامين: first (٤ ركعات) ثم last (٦ ركعات، ومعاها الوتر إلا تراويح العشر الأواخر)
 * - ٣ أئمة: first (٤) ثم second (٤) ثم witr (التسليمة الأخيرة مع الوتر: ٣)
 */
export type NightPart = "first" | "second" | "last" | "witr";

/** ليلة من جدول رمضان: الشيخ بيؤم جزء من التراويح أو التهجد في ليلة معيّنة */
export interface RamadanNight {
  /** السنة الهجرية: 1448 */
  year: number;
  /** رقم الليلة في رمضان: ليلة ١١ = مساء يوم ١٠ */
  night: number;
  prayer: "taraweeh" | "tahajjud";
  part: NightPart;
}

/** أسبوع من جدول الإمامة، زي ما رئاسة الشؤون الدينية بتعلنه: من الأحد للسبت، وكل إمام على صلوات ثابتة */
export interface ImamateWeek {
  /** أول يوم في الأسبوع (الأحد) بالتاريخ الهجري كما في الإعلان: "1448-05-14" */
  from: string;
  /** الصلوات اللي هيؤمها الشيخ طول الأسبوع */
  prayers: ImamatePrayer[];
  /** الصلوات اللي الشيخ إمام احتياطي فيها الأسبوع ده */
  backup?: ImamatePrayer[];
}

/** جمعة الشيخ فيها خطيب وإمام (أو احتياطي) */
export interface ImamateFriday {
  /** تاريخ الجمعة بالهجري: "1448-06-07" */
  date: string;
  backup?: boolean;
}

/** تسجيل صوتي واحد. ده الشكل اللي الـ backend لازم يرجّعه. */
export interface Recording {
  id: string;
  category: Category;
  title: string;
  /** العنوان بالإنجليزي: بيتولّد تلقائيًا للفروض والتراويح والخطب والمصحف (labels.ts) */
  titleEn?: string;
  /** سطر وصفي قصير: المكان، السور، إلخ */
  subtitle?: string;
  subtitleEn?: string;
  /** ISO date: "2025-03-14" */
  date?: string;
  durationSec?: number;
  /** السور اللي في التسجيل، مكتوبة بإيد الأدمن: بتغلب على اللي بيتقرا من الوصف */
  surahs?: number[];
  /**
   * تشغيل جزء من الملف بس (للورد بالأجزاء): من start لحد end بالثواني.
   * tag بيتبعت في حدث "yd-clip-ended" لما المقطع يخلص.
   */
  clip?: { start: number; end?: number; tag?: string };
  audioUrl: string;
  /** لو التسجيل من يوتيوب: بيتشغّل في مشغّل يوتيوب الصغير بدل الصوت */
  youtubeId?: string;
  /** اسم الصلاة كما يظهر، للفروض اللي فيها أكتر من صلاة: "صلاتا المغرب والعشاء" */
  prayerLabel?: string;
  /** نص إضافي للبحث مش بيظهر، زي عنوان فيديو يوتيوب الأصلي كامل */
  searchText?: string;
  /** اسم النسخة لو القسم فيه أكتر من تسجيل، زي مصحفين بتسجيلين مختلفين */
  versionLabel?: string;
  /** صورة الكارت (اختيارية) — من غيرها بيظهر غلاف مولّد بلون القسم */
  imageUrl?: string;
  /** ISO date لتاريخ الإضافة على الموقع — بيتستخدم في "تمت إضافته حديثًا" */
  addedAt?: string;
  /** للمحاضرات: خطبة جمعة أو درس ديني */
  lectureType?: LectureType;
  /** للفروض */
  prayer?: Prayer;
  /** للفروض والتراويح: السنة الهجرية، مثلًا 1446 */
  hijriYear?: number;
  /** للفروض: رقم الشهر الهجري من 1 (محرم) لـ 12 (ذو الحجة) */
  hijriMonth?: number;
  /** للفروض: اليوم في الشهر الهجري من 1 لـ 30 */
  hijriDay?: number;
  /** للتراويح: رقم الليلة من 1 لـ 30 */
  night?: number;
  /** للتراويح: التسجيل تراويح ولا تهجد، وأنهي جزء صلّاه الشيخ (لصفحة الليلة) */
  nightPrayer?: "taraweeh" | "tahajjud";
  nightPart?: NightPart;
  /** للمصحف: رقم السورة من 1 لـ 114 */
  surah?: number;
}

export interface ListParams {
  category: Category;
  limit?: number;
}
