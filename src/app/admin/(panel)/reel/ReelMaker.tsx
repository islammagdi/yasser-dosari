"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SURAH_NAMES } from "@/lib/quran";
import { btnPri, btnSec, card, chip, field, input } from "../../ui";

export interface ReelSource {
  id: string;
  category: string;
  title: string;
  sub: string;
  audio: string;
  cover: string | null;
  surahs: number[];
  added: string;
}

/** جزء بيظهر من ثانية t (من بداية المقطع). الجزء ممكن يتكرر: كل ظهور ليه سطر لوحده */
interface Cue {
  t: number;
  unit: string;
  /** لو الشيخ قرأ أكتر من جزء مرة واحدة (أو رجع يعيد من نص الآية): الظهور ده من unit لحد to */
  to?: string;
  /** «كمّل»: الكلام اللي قبله بيفضل على الشاشة، والجزء الجديد بيتضاف جنبه */
  cont?: boolean;
}
/** جزء من آية (أو الآية كلها لو مش متقسمة). علامة الآية بتظهر مع آخر جزء بس */
interface Unit {
  id: string;
  ayah: number;
  part: number;
  of: number;
  text: string;
}
interface Ayah {
  n: number;
  text: string;
}

const W = 1080;
const H = 1920;
const FPS = 30;
const MAX_LEN = 180;
const URL_LINE = "dosari-quran.com";
const FALLBACK_COVER = "/images/sheikh.jpg";
/** مكان الآيات تحت الغلاف: من هنا ولحد اسم الصلاة، بمسافة تحت الغلاف وفوق الاسم */
const AYAH_TOP = 1045;
const AYAH_H = 290;
const AYAH_W = 880;
/** المسافة بين السطور (خط المصحف عالي عشان التشكيل) وبين الكلمات */
const LINE = 2.05;
const SPACE = 14;

const ar = (n: number) => n.toLocaleString("ar-EG", { useGrouping: false });
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
/** بداية ونهاية هاديين (للكلمات) */
const smooth = (x: number) => {
  const v = clamp01(x);
  return v * v * v * (v * (v * 6 - 15) + 10);
};

function fmt(s: number) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? "0" : ""}${r.toFixed(1)}`;
}
function parseTime(v: string): number | null {
  const p = v.trim().split(":").map(Number);
  if (p.some((x) => !Number.isFinite(x))) return null;
  if (p.length === 1) return p[0];
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return null;
}
/** علامة في الرابط: لو المتصفح حافظ نسخة من غير إذن CORS (من مشغّل الموقع)، منستخدمهاش */
const corsUrl = (u: string) => (u.startsWith("/") ? u : `${u}${u.includes("?") ? "&" : "?"}reel=1`);

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = corsUrl(src);
  });
}

function fontFamily(v: string, fallback: string) {
  const f = getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  return f || fallback;
}

/* ---------------------------------- الرسم ---------------------------------- */

interface Fonts {
  quran: string;
  ruqaa: string;
  plex: string;
}
interface Scene {
  top: string;
  /** «الصلاة كاملة على» أو «التلاوة كاملة على» */
  more: string;
  title: string;
  sub: string;
  dur: number;
  cues: Cue[];
  units: Map<string, Unit>;
  order: string[];
  bars: number[];
  level: number;
}
type Layout = {
  size: number;
  lineH: number;
  lines: { words: { w: string; width: number; textW: number; mark?: string; markW: number }[]; width: number }[];
};

/** ذرات النور: ثابتة من البداية (نفس الشكل في المعاينة والفيديو) */
const PARTICLES = (() => {
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 30 }, () => ({ x: rnd() * W, y: rnd() * H, s: 1.5 + rnd() * 3, v: 18 + rnd() * 36, ph: rnd() * 6 }));
})();

/** أول وآخر جزء في الظهور (رقمهم في ترتيب الأجزاء) */
function cueSpan(c: Cue, order: string[]): [number, number] {
  const i = order.indexOf(c.unit);
  const j = c.to ? Math.max(i, order.indexOf(c.to)) : i;
  return [i, j];
}

/**
 * «سلسلة»: ظهور عادي وبعده ظهورات «كمّل». كلها بتتعرض على نفس الشاشة: النص كله بيتقسم على السطور من الأول
 * (فالكلام مبيتنططش لما يتضاف جزء)، وكل ظهور بيرسم كلماته الجديدة بس في وقته.
 */
interface Chain {
  key: string;
  text: string;
  last: Unit;
  /** لكل كلمة: بتبدأ تترسم إمتى ولحد إمتى (null = لسه مظهرتش في السلسلة دي) */
  windows: ([number, number] | null)[];
}
function chainAt(k: number, s: Pick<Scene, "cues" | "units" | "order" | "dur">): Chain | undefined {
  let a = k;
  while (a > 0 && s.cues[a].cont) a--;
  let b = k;
  while (b + 1 < s.cues.length && s.cues[b + 1].cont) b++;
  const [first] = cueSpan(s.cues[a], s.order);
  if (first < 0) return undefined;
  let last = first;
  for (let i = a; i <= b; i++) last = Math.max(last, cueSpan(s.cues[i], s.order)[1]);
  const parts = s.order.slice(first, last + 1).map((id) => s.units.get(id)!);
  const wordUnit: number[] = [];
  parts.forEach((p, n) => p.text.split(" ").forEach(() => wordUnit.push(first + n)));
  const windows: Chain["windows"] = wordUnit.map(() => null);
  let shown = first - 1;
  for (let i = a; i <= b; i++) {
    const end = cueSpan(s.cues[i], s.order)[1];
    const from = i === a ? first : shown + 1;
    const until = i + 1 < s.cues.length ? s.cues[i + 1].t : s.dur;
    wordUnit.forEach((u, w) => {
      if (u >= from && u <= end) windows[w] = [s.cues[i].t, until];
    });
    shown = Math.max(shown, end);
  }
  return {
    key: `${s.cues[a].t}|${parts.map((p) => p.id).join("+")}`,
    text: parts.map((p) => p.text).join(" "),
    last: parts[parts.length - 1],
    windows,
  };
}

class Painter {
  private bg: HTMLCanvasElement | null = null;
  private cover: HTMLImageElement | null = null;
  private logo: HTMLCanvasElement | null = null;
  private layouts = new Map<string, Layout>();
  /** لوحة صغيرة لرسم الكلمة اللي بتتكتب دلوقتي بحافة ناعمة */
  private wordCanvas = document.createElement("canvas");

  constructor(private ctx: CanvasRenderingContext2D, private fonts: Fonts) {}

  setCover(img: HTMLImageElement | null) {
    this.cover = img;
    // الخلفية: نفس الغلاف مغبّش، بيتعمل مرة واحدة صغير ويتكبّر (أخف بكتير من تغبيش كل فريم)
    const c = document.createElement("canvas");
    c.width = 270;
    c.height = 480;
    const x = c.getContext("2d")!;
    x.fillStyle = "#0D1512";
    x.fillRect(0, 0, c.width, c.height);
    if (img) {
      x.filter = "blur(10px) brightness(0.5)";
      const s = Math.max(c.width / img.width, c.height / img.height) * 1.2;
      x.drawImage(img, (c.width - img.width * s) / 2, (c.height - img.height * s) / 2, img.width * s, img.height * s);
      x.filter = "none";
    }
    this.bg = c;
  }

  setLogo(img: HTMLImageElement | null) {
    if (!img) return;
    // اللوجو أبيض على أسود: بنحوّله لدهبي شفاف
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext("2d")!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) {
      const lum = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
      d.data[i] = 205;
      d.data[i + 1] = 170;
      d.data[i + 2] = 98;
      d.data[i + 3] = lum;
    }
    x.putImageData(d, 0, 0);
    this.logo = c;
  }

  /**
   * تقسيم الآية على سطور (من اليمين للشمال)، والخط بيصغر لو الآية طويلة.
   * رقم الآية لازق في آخر كلمة: كلمة واحدة في الحساب، فمبيتفصلش عنها على سطر لوحده ولا بيظهر لوحده.
   */
  private layout(key: string, text: string, mark: string | null): Layout {
    const hit = this.layouts.get(key);
    if (hit) return hit;
    const { ctx } = this;
    const words = text.split(/\s+/).filter(Boolean);
    let out: Layout | null = null;
    for (const size of [64, 58, 52, 46, 40, 35]) {
      ctx.font = `${size}px ${this.fonts.quran}`;
      const space = ctx.measureText(" ").width + SPACE;
      const lineH = size * LINE;
      const maxLines = Math.max(1, Math.floor(AYAH_H / lineH));
      const markW = mark ? ctx.measureText(mark).width : 0;
      const lines: Layout["lines"] = [];
      let cur: Layout["lines"][number] = { words: [], width: 0 };
      words.forEach((w, i) => {
        const withMark = mark && i === words.length - 1 ? mark : undefined;
        const textW = ctx.measureText(w).width;
        const width = textW + (withMark ? space + markW : 0);
        const next = cur.words.length ? cur.width + space + width : width;
        if (next > AYAH_W && cur.words.length) {
          lines.push(cur);
          cur = { words: [], width: 0 };
        }
        cur.width = cur.words.length ? cur.width + space + width : width;
        cur.words.push({ w, width, textW, mark: withMark, markW });
      });
      lines.push(cur);
      out = { size, lineH, lines };
      if (lines.length <= maxLines) break;
    }
    this.layouts.set(key, out!);
    return out!;
  }

  /**
   * الكلمات بتترسم على مدة ظهور الجزء كله (لحد الظهور اللي بعده)، كل كلمة على قد حروفها، فتطلع تقريبًا مع صوت الشيخ.
   * كل كلمة بتتكتب من اليمين للشمال بحافة ناعمة، وبتطلع لفوق شوية، والكلمة اللي بعدها بتبدأ قبل ما اللي قبلها تخلص.
   */
  private drawAyah(c: Chain | undefined, t: number, alpha: number, lift: number) {
    if (!c) return;
    const { ctx } = this;
    const u = c.last;
    const L = this.layout(c.key, c.text, u.part === u.of - 1 ? `﴿${ar(u.ayah)}﴾` : null);
    const weight = (w: string) => w.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").length || 1;
    const all = L.lines.flatMap((l) => l.words);
    // كل ظهور بيوزّع وقته على كلماته الجديدة بس، على قد حروفها
    const starts = all.map(() => Infinity);
    const groups = new Map<string, number[]>();
    c.windows.forEach((w, i) => {
      if (!w) return;
      const g = `${w[0]}`;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g)!.push(i);
    });
    for (const idx of groups.values()) {
      const [from, until] = c.windows[idx[0]]!;
      const span = Math.max(0.5, (until - from) * 0.9);
      const total = idx.reduce((n, i) => n + weight(all[i]?.w ?? ""), 0) || 1;
      let acc = 0;
      for (const i of idx) {
        starts[i] = from + (span * acc) / total - 0.15;
        acc += weight(all[i]?.w ?? "");
      }
    }
    const FADE = 0.75;
    const FEATHER = 70;
    let wi = 0;
    const blockH = L.lines.length * L.lineH;
    let y0 = AYAH_TOP + (AYAH_H - blockH) / 2 + L.lineH / 2 - lift;
    ctx.font = `${L.size}px ${this.fonts.quran}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.direction = "rtl";
    const space = ctx.measureText(" ").width + SPACE;
    const top = -L.size;
    const h = L.size * 2;
    for (const line of L.lines) {
      let x = W / 2 + line.width / 2;
      for (const wd of line.words) {
        x -= wd.width;
        // الكلمة بتبدأ قبل وقتها بشوية، عشان الحركة تبقى متصلة مش نطّات
        const at = starts[wi++];
        const raw = Number.isFinite(at) ? seg(t, at, at + FADE) : 0;
        if (raw > 0) {
          const p = smooth(raw);
          const y = y0 + 10 * (1 - p);
          const right = x + wd.width;
          if (raw < 1) {
            // حافة الكتابة: بتمشي من يمين الكلمة لشمالها بحافة ناعمة (بتترسم على لوحة صغيرة وتتقص بتدرّج)
            const tmp = this.wordCanvas;
            const tw = Math.ceil(wd.width + 16);
            const th = Math.ceil(h);
            if (tmp.width < tw) tmp.width = tw;
            if (tmp.height < th) tmp.height = th;
            const tc = tmp.getContext("2d")!;
            tc.setTransform(1, 0, 0, 1, 0, 0);
            tc.globalCompositeOperation = "source-over";
            tc.clearRect(0, 0, tmp.width, tmp.height);
            tc.font = ctx.font;
            tc.textBaseline = "middle";
            tc.textAlign = "left";
            tc.direction = "rtl";
            const ox = x - 8;
            tc.fillStyle = "#F1EEE6";
            tc.fillText(wd.w, right - wd.textW - ox, h / 2);
            if (wd.mark) {
              tc.fillStyle = "#CDAA62";
              tc.fillText(wd.mark, x - ox, h / 2);
            }
            const edge = right - ox - (wd.width + 16 + FEATHER) * p;
            const g = tc.createLinearGradient(edge, 0, edge + FEATHER, 0);
            g.addColorStop(0, "rgba(0,0,0,0)");
            g.addColorStop(1, "rgba(0,0,0,1)");
            tc.globalCompositeOperation = "destination-in";
            tc.fillStyle = g;
            tc.fillRect(0, 0, tmp.width, tmp.height);
            ctx.globalAlpha = alpha * Math.min(1, raw * 2);
            ctx.drawImage(tmp, ox, y + top);
          } else {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = "#F1EEE6";
            ctx.fillText(wd.w, right - wd.textW, y);
            if (wd.mark) {
              ctx.fillStyle = "#CDAA62";
              ctx.fillText(wd.mark, x, y);
            }
          }
        }
        x -= space;
      }
      y0 += L.lineH;
    }
    ctx.globalAlpha = 1;
  }

  draw(t: number, s: Scene) {
    const { ctx, fonts } = this;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.filter = "none";

    // الخلفية: الغلاف مغبّش وبيتحرك ببطء
    ctx.fillStyle = "#0D1512";
    ctx.fillRect(0, 0, W, H);
    if (this.bg) {
      const sc = 1.08 + 0.04 * Math.sin(t * 0.3);
      ctx.save();
      ctx.translate(W / 2 + 10 * Math.sin(t * 0.2), H / 2 + 8 * Math.cos(t * 0.25));
      ctx.scale(sc, sc);
      ctx.drawImage(this.bg, -W / 2, -H / 2, W, H);
      ctx.restore();
    }
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, "rgba(13,21,18,.55)");
    shade.addColorStop(0.4, "rgba(13,21,18,.25)");
    shade.addColorStop(0.75, "rgba(13,21,18,.88)");
    shade.addColorStop(1, "rgba(13,21,18,.95)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    // نور دهبي ورا الغلاف: بيزيد ويقل مع الصوت
    const glow = ctx.createRadialGradient(540, 730, 0, 540, 730, 420);
    glow.addColorStop(0, `rgba(205,170,98,${(0.18 + 0.22 * s.level).toFixed(3)})`);
    glow.addColorStop(1, "rgba(205,170,98,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 200, W, 1100);

    // نجمة ثمانية ورا الشعار
    ctx.save();
    ctx.globalAlpha = 0.35 * ease(seg(t, 0, 1.2));
    ctx.translate(540, 315);
    ctx.rotate((t * 4 * Math.PI) / 180);
    ctx.strokeStyle = "#CDAA62";
    ctx.lineWidth = 2;
    for (const a of [0, Math.PI / 4]) {
      ctx.save();
      ctx.rotate(a);
      ctx.strokeRect(-198, -198, 396, 396);
      ctx.restore();
    }
    ctx.restore();

    // ذرات نور طالعة لفوق
    ctx.fillStyle = "#E7CD94";
    for (const p of PARTICLES) {
      const y = (((p.y - p.v * t) % H) + H) % H;
      ctx.globalAlpha = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.5 + p.ph));
      ctx.beginPath();
      ctx.arc(p.x + 12 * Math.sin(t * 0.8 + p.ph), y, p.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const withAyat = s.cues.length > 0;
    // أماكن كل حاجة: مع الآيات الغلاف بيصغر ويطلع لفوق علشان الآية والعنوان ياخدوا مكانهم
    const P = withAyat
      ? { logo: 280, card: 370, wide: [820, 461], sq: 440, title: 915, titleSize: 92, sub: 990, subSize: 34, bars: 1420, url: 1540 }
      : { logo: 300, card: 430, wide: [860, 484], sq: 470, title: 1040, titleSize: 120, sub: 1150, subSize: 44, bars: 1320, url: 1540 };

    // الشعار
    const l = ease(seg(t, 0, 0.8));
    if (this.logo) {
      const lw = 380;
      const lh = (this.logo.height / this.logo.width) * lw;
      ctx.globalAlpha = l;
      ctx.drawImage(this.logo, (W - lw) / 2, P.logo - lh / 2 + 20 * (1 - l), lw, lh);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.globalAlpha = 1;

    // كارت الغلاف: بيطلع ويطفو، وعليه لمعة كل شوية
    const c = ease(seg(t, 0.2, 1.1));
    const img = this.cover;
    const square = img ? img.width / img.height < 1.4 : false;
    const cw = square ? P.sq : P.wide[0];
    const ch = square ? P.sq : P.wide[1];
    const cx = (W - cw) / 2;
    const cy = P.card + 40 * (1 - c) + 6 * Math.sin(t * 1.1);
    const scale = 0.94 + 0.06 * c;
    ctx.save();
    ctx.globalAlpha = c;
    ctx.translate(W / 2, cy + ch / 2);
    ctx.scale(scale, scale);
    ctx.translate(-W / 2, -(cy + ch / 2));
    ctx.shadowColor = "rgba(0,0,0,.6)";
    ctx.shadowBlur = 80;
    ctx.shadowOffsetY = 40;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 40);
    ctx.fillStyle = "#132A22";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.save();
    ctx.clip();
    if (img) {
      const sc = Math.max(cw / img.width, ch / img.height);
      ctx.drawImage(img, cx + (cw - img.width * sc) / 2, cy + (ch - img.height * sc) / 2, img.width * sc, img.height * sc);
    }
    const sx = cx - 300 + 1500 * seg(t % 4.5, 0.8, 2.0);
    const sheen = ctx.createLinearGradient(sx, 0, sx + 180, 0);
    sheen.addColorStop(0, "rgba(255,240,200,0)");
    sheen.addColorStop(0.5, "rgba(255,240,200,.3)");
    sheen.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(205,170,98,.4)";
    ctx.stroke();
    ctx.restore();

    // العنوان الكبير والسطر اللي تحته (في الحالتين)
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    const a = ease(seg(t, 0.6, 1.3));
    ctx.globalAlpha = a;
    ctx.fillStyle = "#CDAA62";
    ctx.font = `${P.titleSize}px ${fonts.ruqaa}`;
    ctx.fillText(s.title, W / 2, P.title + 20 * (1 - a));
    if (s.sub) {
      ctx.globalAlpha = ease(seg(t, 0.9, 1.5));
      ctx.fillStyle = withAyat ? "#E7CD94" : "#F1EEE6";
      ctx.font = `${P.subSize}px ${fonts.plex}`;
      ctx.fillText(s.sub, W / 2, P.sub);
    }
    ctx.globalAlpha = 1;

    // الآيات
    if (withAyat) {
      let k = -1;
      for (let i = 0; i < s.cues.length; i++) if (s.cues[i].t <= t) k = i;
      if (k >= 0) {
        // ظهور «كمّل» مبيمسحش اللي قبله: نفس السلسلة بتكمّل. ظهور جديد بيمسح السلسلة اللي فاتت بهدوء
        let a = k;
        while (a > 0 && s.cues[a].cont) a--;
        const out = ease(seg(t, s.cues[a].t, s.cues[a].t + 0.35));
        if (a > 0 && out < 1) this.drawAyah(chainAt(a - 1, s), 9999, 1 - out, 20 * out);
        this.drawAyah(chainAt(k, s), t, 1, 0);
      }
    }
    ctx.globalAlpha = 1;

    // الموجة: بتتحرك مع الصوت، وبتتلوّن مع تقدّم المقطع
    const n = s.bars.length;
    const bx = 110;
    const bw = 860;
    const by = P.bars;
    const bh = withAyat ? 100 : 120;
    const step = bw / n;
    const done = clamp01(t / s.dur);
    const barW = 12;
    ctx.fillStyle = "#CDAA62";
    for (let i = 0; i < n; i++) {
      const h = Math.max(barW, bh * s.bars[i]);
      // من اليمين للشمال، زي الكتابة
      const x = bx + bw - (i + 0.5) * step - barW / 2;
      ctx.globalAlpha = i / n < done ? 1 : 0.35;
      ctx.beginPath();
      ctx.roundRect(x, by - h / 2, barW, h, barW / 2);
      ctx.fill();
    }
    ctx.globalAlpha = ease(seg(t, 1, 1.6));

    // رابط الموقع
    ctx.font = `36px ${fonts.plex}`;
    ctx.direction = "rtl";
    const lw = ctx.measureText(s.more).width;
    ctx.font = `600 36px ${fonts.plex}`;
    ctx.direction = "ltr";
    const uw = ctx.measureText(URL_LINE).width;
    const y = P.url;
    const left = W / 2 - (lw + uw) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = "#F1EEE6";
    ctx.fillText(URL_LINE, left, y);
    ctx.font = `36px ${fonts.plex}`;
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = "#A3B1A9";
    ctx.fillText(s.more, left + uw + lw, y);

    // آخر نص ثانية: الصورة بتغمق شوية، فالريل لما يعيد ميبقاش فيه قطع مفاجئ
    const end = seg(t, s.dur - 0.5, s.dur);
    if (end > 0) {
      ctx.globalAlpha = end * 0.85;
      ctx.fillStyle = "#0D1512";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }
}

/* ---------------------------------- الصفحة ---------------------------------- */

const MIMES = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm",
];

const CORS_RULE = `[
  {
    "AllowedOrigins": ["https://www.dosari-quran.com", "http://localhost:3000"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"]
  }
]`;

const TOP_LINE: Record<string, string> = { fard: "من المسجد الحرام", taraweeh: "من المسجد الحرام", mushaf: "المصحف المرتل" };

export function ReelMaker({ sources }: { sources: ReelSource[] }) {
  const [query, setQuery] = useState("");
  const [src, setSrc] = useState<ReelSource | null>(null);
  const [top, setTop] = useState("");
  const [title, setTitle] = useState("");
  const [sub, setSub] = useState("");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(60);
  const [duration, setDuration] = useState(0);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [corsOk, setCorsOk] = useState<boolean | null>(null);

  const [surah, setSurah] = useState<number>(0);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [ayat, setAyat] = useState<Ayah[]>([]);
  const [timings, setTimings] = useState<{ ayah: number; start: number; end: number }[]>([]);
  const [cues, setCues] = useState<Cue[]>([]);
  const [syncing, setSyncing] = useState(false);

  const [status, setStatus] = useState<"idle" | "recording" | "done">("idle");
  const [result, setResult] = useState<{ url: string; name: string; mp4: boolean } | null>(null);
  const [error, setError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const graph = useRef<{ ctx: AudioContext; gain: GainNode; analyser: AnalyserNode } | null>(null);
  const painter = useRef<Painter | null>(null);
  const bars = useRef<number[]>(Array(44).fill(0.1));
  const scene = useRef<Scene>({ top: "", more: "", title: "", sub: "", dur: 60, cues: [], units: new Map(), order: [], bars: bars.current, level: 0 });
  const recording = useRef(false);
  /** التشغيل بيقف لوحده عند نهاية الجزء بس لما بتسمع الجزء نفسه، مش وانت بتتفرج في التلاوة كلها */
  const segPlay = useRef(false);

  const results = useMemo(() => {
    const q = query.trim();
    const list = q ? sources.filter((s) => `${s.title} ${s.sub}`.includes(q)) : sources;
    return list.slice(0, 30);
  }, [query, sources]);

  /** أماكن التقسيم: "آية:رقم الكلمة" معناها اقسم بعد الكلمة دي */
  const [splits, setSplits] = useState<Set<string>>(new Set());
  const units = useMemo(() => {
    const out: Unit[] = [];
    for (const a of ayat) {
      if (a.n < from || a.n > to) continue;
      const words = a.text.split(/\s+/).filter(Boolean);
      const cuts = words.map((_, i) => i).filter((i) => i < words.length - 1 && splits.has(`${a.n}:${i}`));
      const bounds = [-1, ...cuts, words.length - 1];
      for (let k = 0; k < bounds.length - 1; k++) {
        out.push({ id: `${a.n}.${k}`, ayah: a.n, part: k, of: bounds.length - 1, text: words.slice(bounds[k] + 1, bounds[k + 1] + 1).join(" ") });
      }
    }
    return out;
  }, [ayat, from, to, splits]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const unitLabel = (u: Unit) => {
    const words = u.text.split(" ");
    const head = words.slice(0, 3).join(" ") + (words.length > 3 ? "…" : "");
    return `آية ${ar(u.ayah)}${u.of > 1 ? ` (${ar(u.part + 1)}/${ar(u.of)})` : ""}: ${head}`;
  };
  const toggleSplit = (n: number, i: number) =>
    setSplits((s) => {
      const next = new Set(s);
      const k = `${n}:${i}`;
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const len = Math.max(1, end - start);

  // كل اللي بيترسم بيتقري من هنا في كل فريم
  useEffect(() => {
    const more = src && (src.category === "fard" || src.category === "taraweeh") ? "الصلاة كاملة على " : "التلاوة كاملة على ";
    scene.current = { ...scene.current, top, more, title, sub, dur: len, cues, units: unitMap, order: units.map((u) => u.id) };
  }, [src, top, title, sub, len, cues, unitMap, units]);

  // الرسام والخطوط واللوجو: مرة واحدة
  useEffect(() => {
    let alive = true;
    (async () => {
      const fonts: Fonts = {
        quran: fontFamily("--font-amiri-quran", "serif"),
        ruqaa: fontFamily("--font-ruqaa", "serif"),
        plex: fontFamily("--font-plex", "sans-serif"),
      };
      await Promise.all([
        document.fonts.load(`64px ${fonts.quran}`, "تبارك"),
        document.fonts.load(`120px ${fonts.ruqaa}`, "صلاة"),
        document.fonts.load(`36px ${fonts.plex}`, "الصلاة"),
        document.fonts.load(`600 36px ${fonts.plex}`, "dosari"),
      ]).catch(() => {});
      const ctx = canvasRef.current?.getContext("2d");
      if (!alive || !ctx) return;
      const p = new Painter(ctx, fonts);
      p.setLogo(await loadImage("/images/logo.png"));
      p.setCover(null);
      painter.current = p;
    })();
    return () => {
      alive = false;
    };
  }, []);

  // حلقة الرسم: المعاينة والفيديو نفس الرسمة بالظبط
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const freq = new Uint8Array(128);
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (!recording.current && ts - last < 1000 / FPS) return;
      last = ts;
      const a = audioRef.current;
      const g = graph.current;
      const t = a ? a.currentTime - start : 0;
      const b = bars.current;
      if (g && a && !a.paused) {
        g.analyser.getByteFrequencyData(freq);
        let sum = 0;
        for (let i = 0; i < b.length; i++) {
          // الترددات الواطية في النص، والعالية على الأطراف
          const bin = 2 + Math.floor(Math.abs(i - (b.length - 1) / 2) * 2.2);
          const v = freq[bin] / 255;
          b[i] = b[i] * 0.4 + v * 0.6;
          sum += b[i];
        }
        scene.current.level = sum / b.length;
      } else {
        for (let i = 0; i < b.length; i++) b[i] = b[i] * 0.9 + 0.08 * 0.1;
        scene.current.level *= 0.9;
      }
      painter.current?.draw(Math.max(0, t), scene.current);
      if (a) setNow(a.currentTime);
      // الفيديو بيقف لوحده عند نهاية المقطع
      if (a && !a.paused && segPlay.current && a.currentTime >= end && !recording.current) {
        a.pause();
        segPlay.current = false;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [start, end]);

  /** اختيار تلاوة: صوت جديد + غلاف + بيانات */
  const pick = useCallback(async (s: ReelSource) => {
    setSrc(s);
    setTop(TOP_LINE[s.category] ?? "");
    setTitle(s.title);
    setSub(s.sub);
    setCues([]);
    setSplits(new Set());
    setSyncing(false);
    setResult(null);
    setError("");
    setStart(0);
    setEnd(60);
    setCorsOk(null);
    const first = s.surahs[0] ?? 0;
    setSurah(first);
    setFrom(1);
    setTo(1);

    // الصوت لازم يعدّي على AudioContext عشان يتسجّل في الفيديو، وده محتاج إذن CORS من R2
    try {
      const r = await fetch(corsUrl(s.audio), { method: "HEAD", mode: "cors" });
      setCorsOk(r.ok || r.status === 405);
    } catch {
      setCorsOk(false);
    }

    audioRef.current?.pause();
    const a = new Audio();
    a.crossOrigin = "anonymous";
    a.preload = "auto";
    a.src = corsUrl(s.audio);
    a.onloadedmetadata = () => {
      setDuration(a.duration);
      setEnd(Math.min(60, a.duration));
    };
    a.onplay = () => setPlaying(true);
    a.onpause = () => setPlaying(false);
    audioRef.current = a;
    if (!graph.current) {
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      gain.connect(analyser);
      analyser.connect(ctx.destination);
      graph.current = { ctx, gain, analyser };
    }
    ctxSource(a);

    const img = await loadImage(s.cover || FALLBACK_COVER);
    painter.current?.setCover(img ?? (await loadImage(FALLBACK_COVER)));
  }, []);

  function ctxSource(a: HTMLAudioElement) {
    const g = graph.current!;
    const node = g.ctx.createMediaElementSource(a);
    node.connect(g.gain);
  }

  // نص السورة (وتوقيت المصحف لو موجود)
  useEffect(() => {
    if (!surah) {
      setAyat([]);
      setTimings([]);
      return;
    }
    let alive = true;
    fetch(`/api/ayahs/${surah}`)
      .then((r) => r.json())
      .then((d: { ayahs?: Ayah[]; timings?: { ayah: number; start: number; end: number }[] }) => {
        if (!alive) return;
        setAyat(d.ayahs ?? []);
        setTimings(d.timings ?? []);
      })
      .catch(() => alive && setError("نص السورة متحمّلش. جرّب تاني."));
    return () => {
      alive = false;
    };
  }, [surah]);

  /** تشغيل حر في التلاوة كلها (من غير وقفة عند نهاية الجزء) */
  async function playFree() {
    segPlay.current = false;
    const a = audioRef.current;
    if (!a) return;
    await graph.current?.ctx.resume();
    await a.play().catch(() => {});
  }

  /** البداية من هنا: لو النهاية بقت قبل البداية أو بعيدة أوي، بتتنقل لبعد البداية بدقيقة */
  function startAt(t: number) {
    const s0 = Math.max(0, Math.min(t, (duration || t + 1) - 1));
    setStart(s0);
    if (end <= s0 + 1 || end - s0 > MAX_LEN) setEnd(Math.min(s0 + 60, duration || s0 + 60));
  }
  function endAt(t: number) {
    if (t <= start + 1) {
      setError("النهاية لازم تبقى بعد البداية. شغّل التلاوة لحد آخر الجزء ودوس «النهاية هنا».");
      return;
    }
    setError("");
    setEnd(Math.min(t, start + MAX_LEN, duration || t));
  }

  async function playFrom(t: number) {
    segPlay.current = true;
    const a = audioRef.current;
    if (!a) return;
    await graph.current?.ctx.resume();
    a.currentTime = t;
    await a.play().catch(() => {});
  }

  /* التوقيت بالإيد */
  const rel = () => (audioRef.current ? audioRef.current.currentTime - start : 0);
  const addCue = useCallback(
    (kind: "next" | "more" | "same" | "back" | number) => {
      const t = Math.max(0, rel());
      setCues((list) => {
        const before = list.filter((c) => c.t < t - 0.05);
        const last = before[before.length - 1];
        if (!units.length) return list;
        const order = units.map((u) => u.id);
        const [i, end] = last ? cueSpan(last, order) : [-1, -1];
        // رقم جروب: شاشة جديدة بتبدأ من الجروب ده (لما الشيخ يرجع يعيد من نص الآية)
        if (typeof kind === "number") {
          const j = Math.max(0, Math.min(units.length - 1, kind - 1));
          return [...before, { t, unit: units[j].id }];
        }
        // «كمّل»: نفس البداية، والنهاية بتزيد جزء
        if (kind === "more" && last) {
          const j = Math.min(units.length - 1, end + 1);
          return [...before, { t, unit: last.unit, to: units[j].id, cont: true }];
        }
        if (kind === "same" && last) return [...before, { t, unit: last.unit, ...(last.to ? { to: last.to } : {}) }];
        const j = kind === "back" ? Math.max(0, i - 1) : Math.min(units.length - 1, end + 1);
        return [...before, { t, unit: units[j].id }];
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [units, start],
  );

  useEffect(() => {
    if (!syncing) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" || e.key === "n" || e.key === "ArrowLeft") {
        e.preventDefault();
        addCue("next");
      } else if (e.key === "r") addCue("same");
      else if (e.key === "b" || e.key === "ArrowRight") addCue("back");
      else if (/^[1-9]$/.test(e.key)) addCue(Number(e.key));
      else if (e.key === "c" || e.key === "Enter") {
        e.preventDefault();
        addCue("more");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [syncing, addCue]);

  function startSync() {
    setCues([]);
    setSyncing(true);
    playFrom(start);
  }

  function autoTimings() {
    const list = timings
      .filter((x) => x.ayah >= from && x.ayah <= to)
      .flatMap((x) => {
        // لو الآية متقسمة: الوقت بيتوزع على الأجزاء على قد عدد كلماتها
        const parts = units.filter((u) => u.ayah === x.ayah);
        const total = parts.reduce((n, u) => n + u.text.split(" ").length, 0) || 1;
        let acc = 0;
        return parts.map((u) => {
          const t = (x.start + ((x.end - x.start) * acc) / total) / 1000 - start;
          acc += u.text.split(" ").length;
          return { t, unit: u.id };
        });
      })
      .filter((c) => c.t >= 0 && c.t < len);
    setCues(list);
  }

  const nudge = (i: number, d: number) =>
    setCues((l) => l.map((c, j) => (j === i ? { ...c, t: Math.max(0, +(c.t + d).toFixed(2)) } : c)).sort((a, b) => a.t - b.t));
  const setCueUnit = (i: number, unit: string) =>
    setCues((l) =>
      l.map((c, j) => {
        if (j !== i) return c;
        // لو "لحد" بقت قبل البداية الجديدة، بتتشال
        const keepTo = c.to && units.findIndex((u) => u.id === c.to) > units.findIndex((u) => u.id === unit);
        return { t: c.t, unit, ...(keepTo ? { to: c.to } : {}) };
      }),
    );
  const setCueTo = (i: number, to: string) => setCues((l) => l.map((c, j) => (j === i ? (to === c.unit ? { t: c.t, unit: c.unit } : { ...c, to }) : c)));
  const dropCue = (i: number) => setCues((l) => l.filter((_, j) => j !== i));

  /* تطليع الفيديو */
  async function record() {
    const a = audioRef.current;
    const g = graph.current;
    const canvas = canvasRef.current;
    if (!a || !g || !canvas) return;
    setError("");
    setResult(null);
    const mime = MIMES.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
    if (!mime) {
      setError("المتصفح ده مبيعرفش يسجّل فيديو. افتح الصفحة من كروم أو سفاري على الكمبيوتر.");
      return;
    }
    await g.ctx.resume();
    let video: MediaStream;
    try {
      video = canvas.captureStream(FPS);
    } catch {
      setError("الغلاف متحمّلش بإذن CORS، فالمتصفح منع تسجيل الفيديو. شوف التنبيه فوق عن إعداد R2.");
      return;
    }
    const dest = g.ctx.createMediaStreamDestination();
    g.gain.connect(dest);
    const stream = new MediaStream([...video.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const finished = new Promise<void>((r) => (rec.onstop = () => r()));

    setSyncing(false);
    setStatus("recording");
    a.pause();
    a.currentTime = start;
    await new Promise((r) => (a.onseeked = r));
    a.onseeked = null;
    recording.current = true;
    const t0 = g.ctx.currentTime;
    g.gain.gain.cancelScheduledValues(t0);
    g.gain.gain.setValueAtTime(0, t0);
    g.gain.gain.linearRampToValueAtTime(1, t0 + 0.3);
    g.gain.gain.setValueAtTime(1, t0 + Math.max(0.3, len - 0.6));
    g.gain.gain.linearRampToValueAtTime(0, t0 + len);
    rec.start(250);
    await a.play();
    await new Promise<void>((r) => {
      const check = () => (a.currentTime >= end || a.ended ? r() : requestAnimationFrame(check));
      check();
    });
    a.pause();
    await new Promise((r) => setTimeout(r, 150));
    rec.stop();
    await finished;
    recording.current = false;
    g.gain.disconnect(dest);
    g.gain.gain.cancelScheduledValues(g.ctx.currentTime);
    g.gain.gain.setValueAtTime(1, g.ctx.currentTime);

    const mp4 = mime.startsWith("video/mp4");
    const blob = new Blob(chunks, { type: mime.split(";")[0] });
    const name = `reel-${src?.id ?? "dosari"}.${mp4 ? "mp4" : "webm"}`;
    setResult({ url: URL.createObjectURL(blob), name, mp4 });
    setStatus("done");
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-5">
        {/* ١. التلاوة */}
        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="text-base font-semibold">١. اختار التلاوة</h2>
          <input className={input} placeholder="دوّر باسم الصلاة أو السورة…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
            {results.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => pick(s)}
                className={`flex flex-col items-start rounded-xl px-3 py-2 text-start text-sm transition-colors ${
                  src?.id === s.id ? "bg-gold/[.14] text-gold-soft" : "hover:bg-fg/[.04]"
                }`}
              >
                <span className="font-semibold">{s.title}</span>
                {s.sub && <span className="text-xs text-muted">{s.sub}</span>}
              </button>
            ))}
            {!results.length && <p className="p-3 text-sm text-muted">مفيش نتايج.</p>}
          </div>
          {corsOk === false && (
            <div className="flex flex-col gap-2 rounded-2xl border border-[#E5636B]/40 bg-[#E5636B]/[.08] p-4 text-sm leading-7">
              <b>الصوت مش هيتسجّل في الفيديو لسه</b>
              <span>
                محتاج تسمح للموقع يقرا ملفات R2 مرة واحدة: من Cloudflare ← R2 ← البكت <b>audio</b> ← Settings ← CORS Policy ← Add CORS policy، والصق ده واحفظ، وبعدين اعمل ريفرش للصفحة:
              </span>
              <pre dir="ltr" className="overflow-x-auto rounded-xl bg-ink p-3 text-xs">
                {CORS_RULE}
              </pre>
            </div>
          )}
        </section>

        {src && (
          <>
            {/* ٢. الكلام */}
            <section className={`${card} grid gap-3 p-5 sm:grid-cols-2`}>
              <h2 className="text-base font-semibold sm:col-span-2">٢. الكلام اللي على الريل</h2>
              <label className={field}>
                العنوان
                <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className={field}>
                السطر اللي تحته
                <input className={input} value={sub} onChange={(e) => setSub(e.target.value)} />
              </label>
            </section>

            {/* ٣. الجزء */}
            <section className={`${card} flex flex-col gap-3 p-5`}>
              <h2 className="text-base font-semibold">٣. حدد الجزء</h2>
              <p className="text-sm text-muted">
                شغّل التلاوة، ولما توصل للمكان اللي عايزه دوس «البداية من هنا»، وبعدين «النهاية هنا». الريل ممكن يوصل لـ {ar(MAX_LEN / 60)} دقايق، بس من ٣٠ لـ ٦٠ ثانية هو الأحسن.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btnSec} onClick={() => (playing ? audioRef.current?.pause() : playFree())}>
                  {playing ? "إيقاف" : "تشغيل"}
                </button>
                <span dir="ltr" className="tabular-nums text-sm text-muted">
                  {fmt(now)} / {fmt(duration)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.1}
                value={now}
                onChange={(e) => {
                  segPlay.current = false;
                  if (audioRef.current) audioRef.current.currentTime = Number(e.target.value);
                }}
                className="w-full accent-[#CDAA62]"
                dir="ltr"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className={field}>
                  البداية
                  <div className="flex gap-2">
                    <TimeInput value={start} onChange={startAt} />
                    <button type="button" className={btnSec} onClick={() => startAt(audioRef.current?.currentTime ?? 0)}>
                      البداية من هنا
                    </button>
                  </div>
                </div>
                <div className={field}>
                  النهاية
                  <div className="flex gap-2">
                    <TimeInput value={end} onChange={endAt} />
                    <button
                      type="button"
                      className={btnSec}
                      onClick={() => endAt(audioRef.current?.currentTime ?? 0)}
                    >
                      النهاية هنا
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">طول الريل: {fmt(len)}</span>
                <button type="button" className={btnSec} onClick={() => playFrom(start)}>
                  اسمع الجزء
                </button>
              </div>
            </section>

            {/* ٤. الآيات */}
            <section className={`${card} flex flex-col gap-3 p-5`}>
              <h2 className="text-base font-semibold">٤. الآيات (اختياري)</h2>
              <p className="text-sm text-muted">لو سيبتها من غير آيات، الريل بيطلع بالعنوان كبير والموجة.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={field}>
                  السورة
                  <select className={input} value={surah} onChange={(e) => (setSurah(Number(e.target.value)), setFrom(1), setTo(1), setCues([]), setSplits(new Set()))}>
                    <option value={0}>من غير آيات</option>
                    {SURAH_NAMES.map((n, i) => (
                      <option key={n} value={i + 1}>
                        {ar(i + 1)}. {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={field}>
                  من آية
                  <input
                    className={input}
                    type="number"
                    min={1}
                    max={ayat.length || 1}
                    value={from}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(Number(e.target.value) || 1, ayat.length || 1));
                      setFrom(v);
                      if (to < v) setTo(v);
                    }}
                  />
                </label>
                <label className={field}>
                  لحد آية
                  <input
                    className={input}
                    type="number"
                    min={from}
                    max={ayat.length || 1}
                    value={to}
                    onChange={(e) => setTo(Math.max(from, Math.min(Number(e.target.value) || from, ayat.length || from)))}
                  />
                </label>
              </div>

              {!!surah && ayat.length > 0 && (
                <>
                  <div className="flex flex-col gap-2">
                    <span className="text-sm text-muted">
                      لو الآية طويلة، دوس على الكلمة اللي عايز تقسم بعدها: كل جزء هيظهر لوحده في وقته. ودوس تاني على نفس الكلمة علشان تشيل التقسيم.
                    </span>
                    <div className="rounded-2xl bg-ink p-4 font-quran text-xl leading-[2.4]">
                      {ayat
                        .filter((x) => x.n >= from && x.n <= to)
                        .map((x) => {
                          const words = x.text.split(/\s+/).filter(Boolean);
                          return (
                            <span key={x.n}>
                              {words.map((w, i) => (
                                <span key={i}>
                                  {(i === 0 || splits.has(`${x.n}:${i - 1}`)) && units.length > 1 && (
                                    <sup className="mx-0.5 font-sans text-xs font-bold text-gold">
                                      {ar(units.findIndex((u) => u.ayah === x.n && u.part === words.slice(0, i).filter((_, j) => splits.has(`${x.n}:${j}`)).length) + 1)}
                                    </sup>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => i < words.length - 1 && toggleSplit(x.n, i)}
                                    className="rounded-md px-0.5 transition-colors hover:bg-gold/[.14]"
                                  >
                                    {w}
                                  </button>
                                  {splits.has(`${x.n}:${i}`) && <span className="mx-1 font-sans font-bold text-gold">|</span>}{" "}
                                </span>
                              ))}
                              <span className="text-gold">﴿{ar(x.n)}﴾</span>{" "}
                            </span>
                          );
                        })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 rounded-2xl border border-line p-4 text-sm leading-7">
                    <b>توقيت الآيات</b>
                    <span className="text-muted">
                      دوس «ابدأ التوقيت»، والجزء هيشتغل من أوله. كل ما الشيخ يبدأ آية (أو جزء من آية لو قسمتها) دوس الزرار المناسب. ولو ضغطة اتأخرت، ظبّطها من الجدول تحت.
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={btnSec} onClick={startSync}>
                        {cues.length ? "ابدأ التوقيت من الأول" : "ابدأ التوقيت"}
                      </button>
                      {src.category === "mushaf" && timings.length > 0 && (
                        <button type="button" className={btnSec} onClick={autoTimings}>
                          توقيت تلقائي (المصحف)
                        </button>
                      )}
                    </div>
                    {syncing && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button type="button" className={btnPri} onClick={() => addCue("next")}>
                          الجاية <kbd className="text-xs opacity-70">مسافة</kbd>
                        </button>
                        <button type="button" className={btnPri} onClick={() => addCue("more")}>
                          كمّل <kbd className="text-xs opacity-70">C</kbd>
                        </button>
                        <button type="button" className={btnSec} onClick={() => addCue("same")}>
                          إعادة نفس الجزء <kbd className="text-xs opacity-70">R</kbd>
                        </button>
                        <button type="button" className={btnSec} onClick={() => addCue("back")}>
                          رجع للي قبله <kbd className="text-xs opacity-70">B</kbd>
                        </button>
                        <button type="button" className={chip()} onClick={() => (setSyncing(false), audioRef.current?.pause())}>
                          خلصت
                        </button>
                        {units.length > 1 && (
                          <div className="flex w-full flex-col gap-2 pt-2">
                            <span className="text-muted">لو الشيخ رجع يعيد من نص الآية، دوس رقم الجروب اللي رجع له (أو الرقم ده في الكيبورد):</span>
                            <div className="flex flex-wrap gap-2">
                              {units.map((u, n) => (
                                <button key={u.id} type="button" className={chip()} onClick={() => addCue(n + 1)}>
                                  <b className="text-gold">{ar(n + 1)}</b>
                                  <span className="font-quran">{u.text.split(" ").slice(0, 3).join(" ")}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {cues.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {cues.map((c, i) => (
                        <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-fg/[.03] px-3 py-2 text-sm">
                          <button type="button" dir="ltr" className="w-16 tabular-nums text-gold-soft" title="اسمعها" onClick={() => playFrom(start + Math.max(0, c.t - 1))}>
                            {fmt(c.t)}
                          </button>
                          <span className="text-xs text-muted">من</span>
                          <select className={`${input} !min-h-9 w-56`} value={c.unit} onChange={(e) => setCueUnit(i, e.target.value)}>
                            {!unitMap.has(c.unit) && <option value={c.unit}>—</option>}
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {unitLabel(u)}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs text-muted">لحد</span>
                          <select className={`${input} !min-h-9 w-56`} value={c.to ?? c.unit} onChange={(e) => setCueTo(i, e.target.value)}>
                            {units.slice(Math.max(0, units.findIndex((u) => u.id === c.unit))).map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.id === c.unit ? "نفس الجزء بس" : unitLabel(u)}
                              </option>
                            ))}
                          </select>
                          {i > 0 && cues[i - 1].unit === c.unit && cues[i - 1].to === c.to && !c.cont && <span className="text-xs text-muted">إعادة</span>}
                          {i > 0 && (
                            <button
                              type="button"
                              className={chip(!!c.cont)}
                              title="لو متعلّمة: الكلام اللي قبلها بيفضل على الشاشة، والجديد بيتضاف جنبه"
                              onClick={() => setCues((l) => l.map((x, j) => (j === i ? { ...x, cont: !x.cont } : x)))}
                            >
                              يكمّل اللي قبله
                            </button>
                          )}
                          <span className="ms-auto flex gap-1">
                            <button type="button" className={chip()} onClick={() => nudge(i, -0.25)}>
                              أبدر ¼ ث
                            </button>
                            <button type="button" className={chip()} onClick={() => nudge(i, 0.25)}>
                              أأخر ¼ ث
                            </button>
                            <button type="button" className={chip()} onClick={() => dropCue(i)}>
                              شيل
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>

      {/* المعاينة */}
      <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
        <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-[340px] self-center rounded-3xl border border-line bg-ink" />
        {src && (
          <>
            <button type="button" className={btnSec} onClick={() => playFrom(start)} disabled={status === "recording"}>
              معاينة الريل
            </button>
            <button type="button" className={btnPri} onClick={record} disabled={status === "recording" || corsOk === false}>
              {status === "recording" ? `بيتسجّل… ${fmt(Math.max(0, now - start))} من ${fmt(len)}` : "اعمل الفيديو"}
            </button>
            {status === "recording" && <p className="text-xs leading-6 text-muted">خلّي الصفحة دي مفتوحة وقدامك لحد ما يخلص: الفيديو بيتسجّل في نفس وقت التشغيل.</p>}
            {result && (
              <div className="flex flex-col gap-2 text-sm leading-7">
                <a className={btnPri} href={result.url} download={result.name}>
                  نزّل الفيديو
                </a>
                {!result.mp4 && (
                  <span className="text-[#F0A49E]">المتصفح ده طلّع الفيديو WebM، وإنستجرام محتاج MP4. حدّث كروم لآخر نسخة أو جرّب من سفاري.</span>
                )}
              </div>
            )}
          </>
        )}
        {error && <p className="text-sm text-[#F0A49E]">{error}</p>}
      </aside>
    </div>
  );
}

function TimeInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(fmt(value));
  useEffect(() => setText(fmt(value)), [value]);
  return (
    <input
      dir="ltr"
      className={`${input} w-28 tabular-nums`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const v = parseTime(text);
        if (v === null) setText(fmt(value));
        else onChange(v);
      }}
    />
  );
}
