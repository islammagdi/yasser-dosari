"use client";

import { useL } from "@/lib/i18n/client";
import { useState } from "react";
import { INSTAGRAM } from "@/lib/site";
import { track } from "@/lib/stats/track";

const W = 1080;
const H = 1920;
const GOLD = "#CDAA62";

function fontFamily(v: string, fallback: string) {
  const f = getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  return f || fallback;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** اللوجو (أبيض على شفاف) بيتلوّن دهبي: الإضاءة بتبقى شفافية */
function goldLogo(img: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const x = c.getContext("2d")!;
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const lum = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
    d.data[i + 3] = Math.round((lum * d.data[i + 3]) / 255);
    d.data[i] = 205;
    d.data[i + 1] = 170;
    d.data[i + 2] = 98;
  }
  x.putImageData(d, 0, 0);
  return c;
}

/** يقسم النص لسطور على عرض معيّن، وآخر سطر بيتقصّ بـ … لو زاد عن max */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > max) {
    const kept = lines.slice(0, max);
    kept[max - 1] = `${kept[max - 1]}…`;
    return kept;
  }
  return lines;
}

/** النجمة الثمانية (مربعين فوق بعض) زي اللي في الموقع والريلز */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "rgba(205,170,98,.14)";
  ctx.lineWidth = 3;
  for (const r of [0, Math.PI / 4]) {
    ctx.save();
    ctx.rotate(r);
    ctx.strokeRect(-size / 2, -size / 2, size, size);
    ctx.restore();
  }
  ctx.restore();
}

async function drawStory(o: { title: string; sub?: string; en: boolean; kicker: string; role: string }) {
  const plex = fontFamily("--font-plex", "sans-serif");
  await Promise.all([
    document.fonts.load(`600 68px ${plex}`, o.title),
    document.fonts.load(`40px ${plex}`, "dosari"),
  ]).catch(() => {});
  const logo = await loadImage("/images/logo.png").then(goldLogo).catch(() => null);

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // الخلفية: أخضر غامق بنور دهبي خفيف في النص
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#132A22");
  bg.addColorStop(1, "#0A110E");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 980, 0, W / 2, 980, 760);
  glow.addColorStop(0, "rgba(205,170,98,.16)");
  glow.addColorStop(1, "rgba(205,170,98,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  star(ctx, W / 2, 1000, 760);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.direction = o.en ? "ltr" : "rtl";

  // اللوجو واللقب
  let y = 300;
  if (logo) {
    const lw = 620;
    const lh = (logo.height / logo.width) * lw;
    ctx.drawImage(logo, (W - lw) / 2, y - lh / 2, lw, lh);
    y += lh / 2 + 80;
  } else y += 80;
  ctx.font = `40px ${plex}`;
  ctx.fillStyle = "#A3B1A9";
  ctx.fillText(o.role, W / 2, y);

  // الكارت: «استمع الآن» والعنوان والوصف
  ctx.font = `600 68px ${plex}`;
  const titleLines = wrap(ctx, o.title, 780, 3);
  ctx.font = `38px ${plex}`;
  const subLines = o.sub ? wrap(ctx, o.sub, 780, 2) : [];
  const cardH = 90 + 50 + titleLines.length * 92 + (subLines.length ? 20 + subLines.length * 56 : 0) + 70;
  const cardY = 1000 - cardH / 2;
  ctx.beginPath();
  ctx.roundRect(90, cardY, W - 180, cardH, 48);
  ctx.fillStyle = "rgba(255,255,255,.05)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(205,170,98,.5)";
  ctx.stroke();

  let ty = cardY + 110;
  ctx.font = `600 38px ${plex}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(o.kicker, W / 2, ty);
  ty += 110;
  ctx.font = `600 68px ${plex}`;
  ctx.fillStyle = "#F1EEE6";
  for (const l of titleLines) {
    ctx.fillText(l, W / 2, ty);
    ty += 92;
  }
  if (subLines.length) {
    ty += 6;
    ctx.font = `38px ${plex}`;
    ctx.fillStyle = "#A3B1A9";
    for (const l of subLines) {
      ctx.fillText(l, W / 2, ty);
      ty += 56;
    }
  }

  // زرار تشغيل دهبي تحت الكارت
  const py = cardY + cardH + 110;
  ctx.beginPath();
  ctx.arc(W / 2, py, 66, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 20, py - 30);
  ctx.lineTo(W / 2 + 32, py);
  ctx.lineTo(W / 2 - 20, py + 30);
  ctx.closePath();
  ctx.fillStyle = "#0D1512";
  ctx.fill();

  // الرابط والحساب: فوق شريط الرد بتاع الستوري
  ctx.direction = "ltr";
  ctx.font = `600 50px ${plex}`;
  ctx.fillStyle = "#F1EEE6";
  ctx.fillText("dosari-quran.com", W / 2, 1560);
  ctx.font = `40px ${plex}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(`@${INSTAGRAM.handle}`, W / 2, 1625);

  return new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"));
}

/**
 * «شارك في الستوري»: صورة ستوري جاهزة (١٠٨٠×١٩٢٠) فيها اسم التلاوة ورابط الموقع وحساب إنستجرام.
 * على الموبايل بتفتح قايمة المشاركة (فيها إنستجرام)، وعلى الكمبيوتر بتتحمّل.
 * ورابط التلاوة بيتنسخ عشان يتحط في ملصق «الرابط».
 */
export function StoryShare({ id, title, sub, url, className }: { id: string; title: string; sub?: string; url: () => string; className?: string }) {
  const { t, en } = useL();
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  const go = async () => {
    setBusy(true);
    setHint("");
    try {
      const blob = await drawStory({ title, sub, en, kicker: t("استمع الآن"), role: t("إمام وخطيب المسجد الحرام") });
      const file = new File([blob], "dosari-story.png", { type: "image/png" });
      let copied = false;
      try {
        await navigator.clipboard.writeText(url());
        copied = true;
      } catch {
        /* المتصفح منع النسخ */
      }
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch {
          /* قفل قايمة المشاركة */
        }
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
      track({ type: "share", id });
      setHint(copied ? t("رابط التلاوة اتنسخ ✓ ضيفه في الستوري بملصق «الرابط».") : t("ضيف رابط التلاوة في الستوري بملصق «الرابط»."));
    } catch {
      setHint(t("تعذّر عمل الصورة. حاول تاني."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={go} disabled={busy} className={className}>
        <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
        {busy ? t("لحظة…") : t("شارك في الستوري")}
      </button>
      {hint && (
        <p role="status" className="basis-full text-sm text-muted">
          {hint}
        </p>
      )}
    </>
  );
}
