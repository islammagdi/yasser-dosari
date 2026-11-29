"use server";

import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/admin/auth";
import { addToDownload, extractUrl, removeToDownload } from "@/lib/admin/toDownload";
import type { ActionResult } from "../../actions";

export async function addLinkAction(text: string, note: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const url = extractUrl(text.trim());
    if (!url) return { ok: false, message: "مش لاقي رابط في اللي اتلزق." };
    const res = await addToDownload(url, note.trim().slice(0, 300) || undefined);
    if (res === "exists") return { ok: false, message: "الرابط دا متسجل قبل كده." };
    revalidatePath("/admin", "layout");
    return { ok: true, message: "اتحفظ ✓" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "حصلت مشكلة." };
  }
}

/** «اتحملت» أو «مسح»: الاتنين بيشيلوا الرابط من القايمة */
export async function removeLinkAction(key: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    await removeToDownload(key);
    revalidatePath("/admin", "layout");
    return { ok: true, message: "اتشال." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "حصلت مشكلة." };
  }
}
