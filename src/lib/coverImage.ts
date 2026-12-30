"use client";

/**
 * صورة غلاف القايمة: بنقصّها مربع من النص ونصغّرها لـ ٣٦٠×٣٦٠ JPEG،
 * عشان تبقى حوالي ٢٠-٤٠ كيلو وتتحفظ في المتصفح وتتزامن مع الأجهزة المربوطة من غير ما تتقل.
 */
export async function coverFromFile(file: File, size = 360): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  const bmp = await createImageBitmap(file).catch(async () => {
    // متصفحات قديمة: نقرا الصورة بـ <img>
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  const w = "naturalWidth" in bmp ? bmp.naturalWidth : bmp.width;
  const h = "naturalHeight" in bmp ? bmp.naturalHeight : bmp.height;
  const side = Math.min(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no-canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.78);
}
