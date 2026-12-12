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

/** «الشيخ بدأ يقول الكلمة رقم w دلوقتي» (w = ترتيب الكلمة في الآيات المختارة كلها) */
interface Cue {
  t: number;
  w: number;
}
/** كلمة من الآيات المختارة. last = آخر كلمة في آيتها (رقم الآية بيلزق فيها) */
interface Word {
  ayah: number;
  text: string;
  last: boolean;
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
/** الكلمة بتاخد قد إيه لحد ما تظهر، وعرض الحافة الناعمة وهي بتتكتب */
const FADE = 0.75;
const FEATHER = 70;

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

/** الـ id من رابط تلاوة زي dosari-quran.com/fard/abc أو /en/taraweeh/abc?x=1، أو الـ id نفسه */
function linkId(q: string): string | null {
  try {
    const url = new URL(q.includes("://") ? q : `https://x/${q.replace(/^\/+/, "")}`);
    const parts = url.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1];
    return last ? decodeURIComponent(last) : null;
  } catch {
    return null;
  }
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
  words: Word[];
  screens: Screen[];
  bars: number[];
  level: number;
}
type Layout = {
  size: number;
  lineH: number;
  /** كام سطر في الصفحة: الكلام الطويل بيتقسم صفحات بدل ما الخط يصغر أوي */
  perPage: number;
  lines: { words: { i: number; w: string; width: number; textW: number; mark?: string; markW: number }[]; width: number }[];
};

/** ذرات النور: ثابتة من البداية (نفس الشكل في المعاينة والفيديو) */
const PARTICLES = (() => {
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 30 }, () => ({ x: rnd() * W, y: rnd() * H, s: 1.5 + rnd() * 3, v: 18 + rnd() * 36, ph: rnd() * 6 }));
})();

/**
 * «شاشة»: كلام بيفضل ظاهر لحد ما الشيخ يرجع يعيد أو يبدأ آية جديدة.
 * - دوسة على كلمة بعد اللي قبلها في نفس الآية: نفس الشاشة بتكمّل.
 * - دوسة على كلمة قبلها أو هي نفسها (الشيخ رجع يعيد): شاشة جديدة من الكلمة دي، واللي قبلها بتخلص عند آخر كلمة اتداس عليها.
 * - دوسة في آية تانية: شاشة جديدة، واللي قبلها بتكمّل لحد آخر آيتها.
 * الكلمات اللي بين دوستين بتترسم على الوقت اللي بينهم، كل كلمة على قد حروفها.
 */
interface Screen {
  t: number;
  from: number;
  to: number;
  /** لكل كلمة في الشاشة: بتترسم من إمتى لحد إمتى */
  windows: Map<number, [number, number]>;
}
function buildScreens(cues: Cue[], words: Word[], dur: number): Screen[] {
  const list = cues.filter((c) => c.w >= 0 && c.w < words.length).sort((a, b) => a.t - b.t);
  const groups: Cue[][] = [];
  const ends: number[] = [];
  const ayahEnd = (w: number) => {
    let e = w;
    while (e < words.length - 1 && !words[e].last) e++;
    return e;
  };
  list.forEach((c, k) => {
    const prev = list[k - 1];
    const back = prev && c.w <= prev.w;
    const otherAyah = prev && words[c.w].ayah !== words[prev.w].ayah;
    if (!prev || back || otherAyah) {
      if (prev) ends.push(back ? prev.w : ayahEnd(prev.w));
      groups.push([c]);
    } else groups[groups.length - 1].push(c);
  });
  if (list.length) ends.push(ayahEnd(list[list.length - 1].w));
  return groups.map((g, n) => {
    const until = n + 1 < groups.length ? groups[n + 1][0].t : dur;
    const to = Math.max(ends[n], g[g.length - 1].w);
    const windows = new Map<number, [number, number]>();
    g.forEach((c, j) => {
      const stop = j + 1 < g.length ? g[j + 1].w - 1 : to;
      const tEnd = j + 1 < g.length ? g[j + 1].t : until;
      for (let w = c.w; w <= stop; w++) windows.set(w, [c.t, tEnd]);
    });
    return { t: g[0].t, from: g[0].w, to, windows };
  });
}

class Painter {
  private bg: HTMLCanvasElement | null = null;
  private cover: HTMLImageElement | null = null;
  private logo: HTMLCanvasElement | null = null;
  private layouts = new Map<string, Layout>();
  /** الغلاف بظله وحافته: بيترسم مرة واحدة لكل مقاس (الظل أتقل حاجة في الرسم) */
  private cardCache: { key: string; canvas: HTMLCanvasElement } | null = null;
  private cardImage(cw: number, ch: number): HTMLCanvasElement {
    const key = `${cw}x${ch}`;
    if (this.cardCache?.key === key) return this.cardCache.canvas;
    const pad = 160;
    const c = document.createElement("canvas");
    c.width = cw + pad * 2;
    c.height = ch + pad * 2;
    const x = c.getContext("2d")!;
    x.shadowColor = "rgba(0,0,0,.6)";
    x.shadowBlur = 80;
    x.shadowOffsetY = 40;
    x.beginPath();
    x.roundRect(pad, pad, cw, ch, 40);
    x.fillStyle = "#132A22";
    x.fill();
    x.shadowColor = "transparent";
    x.save();
    x.clip();
    const img = this.cover;
    if (img) {
      const sc = Math.max(cw / img.width, ch / img.height);
      x.drawImage(img, pad + (cw - img.width * sc) / 2, pad + (ch - img.height * sc) / 2, img.width * sc, img.height * sc);
    }
    x.restore();
    x.lineWidth = 2;
    x.strokeStyle = "rgba(205,170,98,.4)";
    x.stroke();
    this.cardCache = { key, canvas: c };
    return c;
  }
  /** لوحة صغيرة لرسم الكلمة اللي بتتكتب دلوقتي بحافة ناعمة */
  private wordCanvas = document.createElement("canvas");

  constructor(private ctx: CanvasRenderingContext2D, private fonts: Fonts) {}

  setCover(img: HTMLImageElement | null) {
    this.cover = img;
    this.cardCache = null;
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
   * تقسيم الكلام على سطور (من اليمين للشمال)، والخط بيصغر لو الكلام طويل.
   * رقم الآية لازق في آخر كلمة منها: كلمة واحدة في الحساب، فمبيتفصلش عنها على سطر لوحده ولا بيظهر لوحده.
   */
  private layout(key: string, tokens: { i: number; w: string; mark?: string }[]): Layout {
    const hit = this.layouts.get(key);
    if (hit) return hit;
    const { ctx } = this;
    let out: Layout | null = null;
    // سطر واحد بس على الشاشة، بخط ثابت: الكلام بيتقسم سطور على قد العرض، وكل سطر بيظهر لوحده
    for (const size of [64]) {
      ctx.font = `${size}px ${this.fonts.quran}`;
      const space = ctx.measureText(" ").width + SPACE;
      const lineH = size * LINE;
      const maxLines = 1;
      const lines: Layout["lines"] = [];
      let cur: Layout["lines"][number] = { words: [], width: 0 };
      for (const tk of tokens) {
        const textW = ctx.measureText(tk.w).width;
        const markW = tk.mark ? ctx.measureText(tk.mark).width : 0;
        const width = textW + (tk.mark ? space + markW : 0);
        const next = cur.words.length ? cur.width + space + width : width;
        if (next > AYAH_W && cur.words.length) {
          lines.push(cur);
          cur = { words: [], width: 0 };
        }
        cur.width = cur.words.length ? cur.width + space + width : width;
        cur.words.push({ i: tk.i, w: tk.w, width, textW, mark: tk.mark, markW });
      }
      lines.push(cur);
      out = { size, lineH, lines, perPage: maxLines };
      if (lines.length <= maxLines) break;
    }
    this.layouts.set(key, out!);
    return out!;
  }

  /**
   * الكلمات بتترسم على مدة ظهور الجزء كله (لحد الظهور اللي بعده)، كل كلمة على قد حروفها، فتطلع تقريبًا مع صوت الشيخ.
   * كل كلمة بتتكتب من اليمين للشمال بحافة ناعمة، وبتطلع لفوق شوية، والكلمة اللي بعدها بتبدأ قبل ما اللي قبلها تخلص.
   */
  private drawScreen(sc: Screen | undefined, words: Word[], t: number, alpha: number, lift: number) {
    if (!sc) return;
    const { ctx } = this;
    const tokens = [];
    for (let i = sc.from; i <= sc.to; i++) tokens.push({ i, w: words[i].text, mark: words[i].last ? `﴿${ar(words[i].ayah)}﴾` : undefined });
    const L = this.layout(`${sc.from}-${sc.to}|${tokens.map((x) => x.w).join(" ")}`, tokens);
    const weight = (w: string) => w.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").length || 1;
    // كل دوسة بتوزّع وقتها على كلماتها، على قد حروفها
    const starts = new Map<number, number>();
    const byWindow = new Map<string, number[]>();
    for (const [i, w] of sc.windows) {
      const k = `${w[0]}`;
      if (!byWindow.has(k)) byWindow.set(k, []);
      byWindow.get(k)!.push(i);
    }
    for (const idx of byWindow.values()) {
      idx.sort((x, y) => x - y);
      const [from, until] = sc.windows.get(idx[0])!;
      const span = Math.max(0.5, (until - from) * 0.9);
      const total = idx.reduce((n, i) => n + weight(words[i].text), 0) || 1;
      let acc = 0;
      for (const i of idx) {
        starts.set(i, from + (span * acc) / total - 0.15);
        acc += weight(words[i].text);
      }
    }

    // الصفحة الحالية: اللي فيها آخر كلمة بدأت تترسم. الصفحة اللي قبلها بتختفي بهدوء أول ما الجديدة تبدأ
    const pageOf = (n: number) => Math.floor(n / L.perPage);
    let page = 0;
    L.lines.forEach((line, n) => {
      if (line.words.some((wd) => (starts.get(wd.i) ?? Infinity) <= t)) page = Math.max(page, pageOf(n));
    });
    const firstOfPage = L.lines[page * L.perPage]?.words[0];
    const turnedAt = firstOfPage ? starts.get(firstOfPage.i) ?? 0 : 0;
    const turn = page > 0 ? ease(seg(t, turnedAt, turnedAt + 0.35)) : 1;
    const pages: [number, number][] = turn < 1 ? [[page - 1, (1 - turn) * alpha], [page, alpha]] : [[page, alpha]];
    for (const [pg, pa] of pages) {
      const lines = L.lines.slice(pg * L.perPage, (pg + 1) * L.perPage);
      this.drawLines(L, lines, starts, pg < page ? 9999 : t, pa, lift + (pg < page ? 20 * turn : 0));
    }
  }

  /** سطور صفحة واحدة، في نص مكان الآيات */
  private drawLines(L: Layout, lines: Layout["lines"], starts: Map<number, number>, t: number, alpha: number, lift: number) {
    const { ctx } = this;
    const blockH = lines.length * L.lineH;
    let y0 = AYAH_TOP + (AYAH_H - blockH) / 2 + L.lineH / 2 - lift;
    ctx.font = `${L.size}px ${this.fonts.quran}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.direction = "rtl";
    const space = ctx.measureText(" ").width + SPACE;
    const top = -L.size;
    const h = L.size * 2;
    for (const line of lines) {
      let x = W / 2 + line.width / 2;
      for (const wd of line.words) {
        x -= wd.width;
        // الكلمة بتبدأ قبل وقتها بشوية، عشان الحركة تبقى متصلة مش نطّات
        const at = starts.get(wd.i);
        const raw = at === undefined ? 0 : seg(t, at, at + FADE);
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
    ctx.drawImage(this.cardImage(cw, ch), cx - 160, cy - 160);
    // اللمعة: مقصوصة على شكل الغلاف (من غير ظل، فخفيفة)
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 40);
    ctx.clip();
    const sx = cx - 300 + 1500 * seg(t % 4.5, 0.8, 2.0);
    const sheen = ctx.createLinearGradient(sx, 0, sx + 180, 0);
    sheen.addColorStop(0, "rgba(255,240,200,0)");
    sheen.addColorStop(0.5, "rgba(255,240,200,.3)");
    sheen.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(cx, cy, cw, ch);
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
      const screens = s.screens;
      let k = -1;
      for (let i = 0; i < screens.length; i++) if (screens[i].t <= t) k = i;
      if (k >= 0) {
        // الشاشة الجديدة بتمسح اللي قبلها بهدوء
        const out = ease(seg(t, screens[k].t, screens[k].t + 0.35));
        if (k > 0 && out < 1) this.drawScreen(screens[k - 1], s.words, 9999, 1 - out, 20 * out);
        this.drawScreen(screens[k], s.words, t, 1, 0);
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

  const [status, setStatus] = useState<"idle" | "loading" | "recording" | "done">("idle");
  const [result, setResult] = useState<{ url: string; name: string; mp4: boolean } | null>(null);
  const [error, setError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const graph = useRef<{ ctx: AudioContext; gain: GainNode; analyser: AnalyserNode } | null>(null);
  const painter = useRef<Painter | null>(null);
  const bars = useRef<number[]>(Array(44).fill(0.1));
  const scene = useRef<Scene>({ top: "", more: "", title: "", sub: "", dur: 60, cues: [], words: [], screens: [], bars: bars.current, level: 0 });
  const recording = useRef(false);
  /** التشغيل بيقف لوحده عند نهاية الجزء بس لما بتسمع الجزء نفسه، مش وانت بتتفرج في التلاوة كلها */
  const segPlay = useRef(false);

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) return sources.slice(0, 30);
    // رابط تلاوة من الموقع (أو الـ id بتاعها): بنطلّعها هي بالظبط، أيًا كان ترتيبها
    const id = linkId(q);
    if (id) {
      const hit = sources.filter((s) => s.id === id);
      if (hit.length) return hit;
    }
    return sources.filter((s) => `${s.title} ${s.sub}`.includes(q)).slice(0, 30);
  }, [query, sources]);

  /** كل كلمات الآيات المختارة ورا بعض */
  const words = useMemo(() => {
    const out: Word[] = [];
    for (const a of ayat) {
      if (a.n < from || a.n > to) continue;
      const ws = a.text.split(/\s+/).filter(Boolean);
      ws.forEach((text, i) => out.push({ ayah: a.n, text, last: i === ws.length - 1 }));
    }
    return out;
  }, [ayat, from, to]);
  const len = Math.max(1, end - start);

  // كل اللي بيترسم بيتقري من هنا في كل فريم
  useEffect(() => {
    const more = src && (src.category === "fard" || src.category === "taraweeh") ? "الصلاة كاملة على " : "التلاوة كاملة على ";
    scene.current = { ...scene.current, top, more, title, sub, dur: len, cues, words, screens: buildScreens(cues, words, len) };
  }, [src, top, title, sub, len, cues, words]);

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
    let lastUi = 0;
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
      // الصفحة كلها بتتحدّث 4 مرات في الثانية بس (مش مع كل فريم): ده كان أكبر سبب في تقطيع الفيديو
      if (a && ts - lastUi > 250) {
        lastUi = ts;
        setNow(a.currentTime);
      }
      // الصوت بيعلى في أول الريل ويوطى في آخره، على حسب مكان التشغيل (مش الساعة)، فلو التحميل وقّف مبيتلخبطش
      if (recording.current && g && a) {
        const tt = a.currentTime - start;
        g.gain.gain.value = Math.max(0, Math.min(1, tt / 0.3, (end - start - tt) / 0.6));
      }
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
  /** دوسة على كلمة وانت بتوقّت = «الشيخ بدأ يقول الكلمة دي دلوقتي» */
  function tapWord(w: number) {
    if (!syncing) return;
    const t = Math.max(0, rel());
    setCues((list) => [...list.filter((c) => c.t < t - 0.05), { t, w }]);
  }

  function startSync() {
    setCues([]);
    setSyncing(true);
    playFrom(start);
  }

  function autoTimings() {
    // المصحف: أول كلمة في كل آية في وقتها
    const list: Cue[] = [];
    for (const x of timings) {
      if (x.ayah < from || x.ayah > to) continue;
      const w = words.findIndex((wd) => wd.ayah === x.ayah);
      const t = x.start / 1000 - start;
      if (w >= 0 && t >= 0 && t < len) list.push({ t, w });
    }
    setCues(list);
  }

  const nudge = (i: number, d: number) =>
    setCues((l) => l.map((c, j) => (j === i ? { ...c, t: Math.max(0, +(c.t + d).toFixed(2)) } : c)).sort((a, b) => a.t - b.t));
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
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const finished = new Promise<void>((r) => (rec.onstop = () => r()));

    setSyncing(false);
    setStatus("loading");
    a.pause();
    segPlay.current = false;
    a.currentTime = start;
    await new Promise((r) => (a.onseeked = r));
    a.onseeked = null;
    // نستنى الجزء يتحمّل من النت قبل ما نبدأ (لحد 40 ثانية)، عشان التسجيل ميقفش في النص
    const loaded = () => {
      for (let i = 0; i < a.buffered.length; i++) if (a.buffered.start(i) <= start + 0.2 && a.buffered.end(i) >= Math.min(end, a.duration) - 0.2) return true;
      return false;
    };
    for (let waited = 0; !loaded() && waited < 40000; waited += 300) await new Promise((r) => setTimeout(r, 300));
    // ولو وقف يحمّل برضه: التسجيل بيقف معاه ويكمّل لما يرجع، فمفيش سكوت ولا صورة واقفة
    const onWait = () => rec.state === "recording" && rec.pause();
    const onPlay = () => rec.state === "paused" && rec.resume();
    a.addEventListener("waiting", onWait);
    a.addEventListener("playing", onPlay);
    setStatus("recording");
    recording.current = true;
    g.gain.gain.value = 0;
    rec.start(250);
    await a.play();
    await new Promise<void>((r) => {
      const check = () => (a.currentTime >= end || a.ended ? r() : requestAnimationFrame(check));
      check();
    });
    a.pause();
    await new Promise((r) => setTimeout(r, 150));
    a.removeEventListener("waiting", onWait);
    a.removeEventListener("playing", onPlay);
    if (rec.state === "paused") rec.resume();
    rec.stop();
    await finished;
    recording.current = false;
    g.gain.disconnect(dest);
    g.gain.gain.value = 1;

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
          <input className={input} placeholder="دوّر باسم الصلاة أو السورة، أو الصق رابط التلاوة من الموقع…" value={query} onChange={(e) => setQuery(e.target.value)} />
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
            {!results.length && (
              <p className="p-3 text-sm text-muted">
                {query.includes("/") ? "مالقيتش التلاوة دي. اتأكد من الرابط، ولو التلاوة فيديو يوتيوب بس من غير ملف صوت، مش هينفع يتعمل منها ريل." : "مفيش نتايج."}
              </p>
            )}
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
                  <select className={input} value={surah} onChange={(e) => (setSurah(Number(e.target.value)), setFrom(1), setTo(1), setCues([]))}>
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

              {!!surah && words.length > 0 && (
                <>
                  <div className="flex flex-col gap-2 rounded-2xl border border-line p-4 text-sm leading-7">
                    <b>توقيت الآيات</b>
                    <span className="text-muted">
                      دوس «ابدأ التوقيت»، واسمع، و<b>دوس على الكلمة لما الشيخ يقولها</b>. مش لازم كل كلمة:
                    </span>
                    <ul className="list-disc ps-5 text-muted">
                      <li>أول كلمة بيبدأ بيها</li>
                      <li>الكلمة اللي <b>بعد</b> أي مد</li>
                      <li>آخر كلمة قبل ما يرجع يعيد، ولما يرجع: الكلمة اللي رجع لها</li>
                    </ul>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={btnPri} onClick={startSync}>
                        {cues.length ? "ابدأ التوقيت من الأول" : "ابدأ التوقيت"}
                      </button>
                      {syncing && (
                        <button type="button" className={btnSec} onClick={() => (setSyncing(false), audioRef.current?.pause())}>
                          خلصت
                        </button>
                      )}
                      {src.category === "mushaf" && timings.length > 0 && (
                        <button type="button" className={btnSec} onClick={autoTimings}>
                          توقيت تلقائي (المصحف)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className={`rounded-2xl bg-ink p-4 font-quran text-2xl leading-[2.4] ${syncing ? "ring-2 ring-gold/60" : ""}`}>
                    {words.map((wd, i) => {
                      const last = cues[cues.length - 1];
                      return (
                        <span key={i}>
                          <button
                            type="button"
                            disabled={!syncing}
                            onClick={() => tapWord(i)}
                            className={`rounded-lg px-1 transition-colors ${syncing ? "hover:bg-gold/25" : ""} ${last && last.w === i ? "bg-gold/30" : ""}`}
                          >
                            {wd.text}
                          </button>
                          {wd.last && <span className="text-gold"> ﴿{ar(wd.ayah)}﴾</span>}{" "}
                        </span>
                      );
                    })}
                  </div>

                  {cues.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {cues.map((c, i) => {
                        const fresh = buildScreens(cues.slice(0, i + 1), words, len).length > buildScreens(cues.slice(0, i), words, len).length;
                        return (
                          <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-fg/[.03] px-3 py-2 text-sm">
                            <button type="button" dir="ltr" className="w-16 tabular-nums text-gold-soft" title="اسمعها" onClick={() => playFrom(start + Math.max(0, c.t - 1))}>
                              {fmt(c.t)}
                            </button>
                            <span className="font-quran text-lg">{words[c.w]?.text}</span>
                            {fresh && i > 0 && <span className="text-xs text-gold">شاشة جديدة</span>}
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
                        );
                      })}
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
            <button type="button" className={btnSec} onClick={() => playFrom(start)} disabled={status === "recording" || status === "loading"}>
              معاينة الريل
            </button>
            <button type="button" className={btnPri} onClick={record} disabled={status === "recording" || status === "loading" || corsOk === false}>
              {status === "loading" ? "بيحمّل الصوت…" : status === "recording" ? `بيتسجّل… ${fmt(Math.max(0, now - start))} من ${fmt(len)}` : "اعمل الفيديو"}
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
