import { ask } from "@/lib/confirm";

/** رسالة التأكيد قبل الحذف النهائي */
export const confirmDelete = (n: number, label?: string) =>
  ask(
    `${n === 1 ? `حذف «${label ?? "التسجيل"}»` : `حذف ${n.toLocaleString("ar-EG")} تسجيلات`} نهائيًا؟ هيتشال من الموقع، وملفات الصوت والغلاف هتتمسح من R2 ومش هترجع. لو عايز تخبيه بس استخدم «إخفاء».`,
    { confirm: "حذف نهائي", danger: true },
  );

