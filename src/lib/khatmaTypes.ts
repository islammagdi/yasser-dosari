/**
 * أنواع الختمة بأسامي ليها معنى: الأيام، والاسم، والسطر اللي تحته (آية أو معنى الاسم).
 * نفس الأسامي في رمضان وبعده. رمضان: ٤ أنواع وفوقهم آية ﴿شَهْرُ رَمَضَانَ﴾ (RamadanKhatma).
 * باقي السنة: نفس الأربعة + ختمة المداومين (شهرين) للي عايز يمشي على مهله، ومن غير آية رمضان (KhatmaInvite).
 */
export interface KhatmaType {
  days: number;
  name: string;
  from: string;
}

export const KHATMA_TYPES: KhatmaType[] = [
  { days: 30, name: "ختمة الشهر", from: "«اقرأ القرآن في شهر»" },
  { days: 15, name: "ختمة المسارعين", from: "﴿وَسَارِعُوا إِلَىٰ مَغْفِرَةٍ مِّن رَّبِّكُمْ﴾" },
  { days: 10, name: "ختمة السابقين", from: "﴿وَالسَّابِقُونَ السَّابِقُونَ﴾" },
  { days: 7, name: "ختمة الأسباع", from: "«فاقرأه في سبعٍ ولا تزد على ذلك»" },
  { days: 60, name: "ختمة المداومين", from: "«أحبُّ الأعمال إلى الله أدومُها وإن قلّ»" },
];

/** رمضان: من غير الشهرين (الشهر نفسه ٣٠ يوم) */
export const RAMADAN_KHATMA_TYPES = KHATMA_TYPES.filter((k) => k.days <= 30);

export const khatmaName = (days: number, ramadan = false) =>
  KHATMA_TYPES.find((k) => k.days === days)?.name ?? (ramadan ? "ختمة رمضان" : "الختمة");
