import type { CatalogEntry } from "@/lib/admin/catalog";

/** أقسام التسجيل في اللوحة (بيستخدمها السيرفر والمتصفح) */
export const SECTIONS = [
  { value: "fard", label: "فرض", hint: "صلاة جهرية في الحرم" },
  { value: "taraweeh", label: "تراويح", hint: "ليلة من رمضان" },
  { value: "lectures:khutbah", label: "خطبة جمعة", hint: "" },
  { value: "lectures:lesson", label: "درس", hint: "" },
  { value: "rare", label: "نادرة", hint: "من خارج الصلوات المعتادة" },
] as const;
export type Section = (typeof SECTIONS)[number]["value"];

export const sectionLabel = (v: string) => SECTIONS.find((s) => s.value === v)?.label ?? v;
export const sectionOf = (e: Pick<CatalogEntry, "category" | "lectureType">): Section =>
  (e.category === "lectures" ? `lectures:${e.lectureType ?? "lesson"}` : e.category) as Section;

