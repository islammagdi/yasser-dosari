"use client";

import { INSTAGRAM } from "@/lib/site";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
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
  /** شاشة جديدة تبدأ من الكلمة دي (حتى لو في نص الآية) */
  brk?: boolean;
  /** «جملة جملة» بقايمة شاشات: الشاشة دي بتخلص عند الكلمة دي، ورقمها في القايمة */
  to?: number;
  s?: number;
  /** «ظبط الكلمات»: وقت بداية نطق كل كلمة في الشاشة دي (بالترتيب، من أول كلمة)، للتلوين بس */
  wt?: (number | null)[];
}
/** كلمة من الآيات المختارة. last = آخر كلمة في آيتها (رقم الآية بيلزق فيها) */
interface Word {
  ayah: number;
  text: string;
  last: boolean;
  /** الجملة بتخلص هنا (علامة وقف بعد الكلمة): «جملة جملة» بيقسم عندها */
  stop?: boolean;
}
/** أحجام الكلام: الآيات والعنوان والوصف (١ = الحجم العادي)، والوصف يظهر ولا لا */
interface Look {
  text: number;
  title: number;
  sub: number;
  showSub: boolean;
  /** الصورة بتظهر من السواد وبتختفي فيه (ثواني، 0 = من غير) */
  fadeIn: number;
  fadeOut: number;
  /** الكلمة اللي بتتقري بتتلوّن دهبي من اليمين للشمال */
  fill: boolean;
  /** الصوت بيعلى في الأول ويوطى في الآخر (ثواني) */
  audioIn: number;
  audioOut: number;
  /** الفيديو أو الصورة الخلفية: زووم بطيء ونور وحبيبات وإطار غامق (روح للريل) */
  vfx?: boolean;
}
const LOOK: Look = { text: 1, title: 1, sub: 1, showSub: true, fill: true, fadeIn: 0.6, fadeOut: 0.8, audioIn: 0.3, audioOut: 0.6, vfx: true };
/** مؤثرات الصوت: كل واحد يتفعّل لوحده وبقوة من 0 لـ 1 */
interface Fx {
  reverb: boolean;
  reverbAmt: number;
  warm: boolean;
  warmAmt: number;
  clear: boolean;
  clearAmt: number;
  level: boolean;
  /** شيل الصدى: بيوطّي ذيل الصدى والزنّة بين الكلمات، فيفضل صوت الشيخ ناشف */
  dry?: boolean;
  dryAmt?: number;
}
const FX: Fx = { reverb: false, reverbAmt: 0.35, warm: false, warmAmt: 0.5, clear: false, clearAmt: 0.5, level: false, dry: false, dryAmt: 0.7 };

/** سلسلة المؤثرات: داخل ← تنضيف الواطي ← دفا ← وضوح ← توازن ← (جاف + صدى) ← خارج */
interface FxChain {
  input: GainNode;
  hp: BiquadFilterNode;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  /** شيل الصدى: تقليل «الطنين» الواطي اللي الصدى بيراكمه */
  mud: BiquadFilterNode;
  /** مكان «شيل الصدى» (worklet بيتحط بين الاتنين دول لما يتحمّل) */
  gateIn: GainNode;
  gateOut: GainNode;
  dryer?: AudioWorkletNode;
  comp: DynamicsCompressorNode;
  makeup: GainNode;
  dry: GainNode;
  wet: GainNode;
  output: GainNode;
}
function makeFx(ctx: BaseAudioContext): FxChain {
  const input = ctx.createGain();
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 20;
  const low = ctx.createBiquadFilter();
  low.type = "lowshelf";
  low.frequency.value = 220;
  const mid = ctx.createBiquadFilter();
  mid.type = "peaking";
  mid.frequency.value = 3200;
  mid.Q.value = 0.9;
  const mud = ctx.createBiquadFilter();
  mud.type = "peaking";
  mud.frequency.value = 320;
  mud.Q.value = 1.1;
  const gateIn = ctx.createGain();
  const gateOut = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  const makeup = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  const output = ctx.createGain();
  // صدى زي صدى المسجد: ضوضاء بتخفت على ثانيتين ونص، مختلفة شوية في كل ودن
  const conv = ctx.createConvolver();
  const len = Math.round(ctx.sampleRate * 2.6);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = rnd() * Math.pow(1 - i / len, 3.2) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
  }
  conv.buffer = ir;
  input.connect(hp);
  hp.connect(low);
  low.connect(mid);
  mid.connect(mud);
  mud.connect(gateIn);
  gateIn.connect(gateOut);
  gateOut.connect(comp);
  comp.connect(makeup);
  makeup.connect(dry);
  makeup.connect(conv);
  conv.connect(wet);
  dry.connect(output);
  wet.connect(output);
  return { input, hp, low, mid, mud, gateIn, gateOut, comp, makeup, dry, wet, output };
}

/**
 * «شيل الصدى»: بيتابع علو الصوت، ولما الشيخ يسكت أو الكلمة تخلص (اللي بيفضل هو ذيل الصدى) بيوطّيه بسرعة.
 * الحد بيمشي مع علو الصوت نفسه (أوطى من أعلى صوت قريب بكام dB)، فمش محتاج ظبط لكل تلاوة.
 * ميقدرش يشيل الصدى اللي متسجّل جوه الكلمة نفسها، لكن بيشيل الذيل اللي بين الكلمات والجمل، وده أكتر حاجة بتتسمع.
 */
const DRYER_JS = `class D extends AudioWorkletProcessor{static get parameterDescriptors(){return[{name:"amount",defaultValue:0,minValue:0,maxValue:1,automationRate:"k-rate"}]}
constructor(){super();const r=sampleRate;this.e=0;this.p=1e-4;this.g=1;this.aA=Math.exp(-1/(.003*r));this.aR=Math.exp(-1/(.04*r));this.pD=Math.exp(-1/(2*r));this.gO=Math.exp(-1/(.002*r));this.gC=Math.exp(-1/(.03*r))}
process(I,O,P){const i=I[0],o=O[0];if(!i||!i.length)return true;const a=P.amount[0],n=i[0].length;
if(a<=0){for(let c=0;c<o.length;c++)o[c].set(i[Math.min(c,i.length-1)]);this.g=1;return true}
const th=Math.pow(10,(-5-9*a)/20),fl=Math.pow(10,-(12+28*a)/20),ra=1+7*a;
for(let k=0;k<n;k++){let x=0;for(let c=0;c<i.length;c++){const v=Math.abs(i[c][k]);if(v>x)x=v}
this.e=x>this.e?this.aA*this.e+(1-this.aA)*x:this.aR*this.e+(1-this.aR)*x;
this.p=Math.max(this.e,this.p*this.pD,1e-4);const t=this.p*th;let g=1;
if(this.e<t)g=Math.max(fl,Math.pow(this.e/t,ra-1));
this.g=g>this.g?this.gO*this.g+(1-this.gO)*g:this.gC*this.g+(1-this.gC)*g;
for(let c=0;c<o.length;c++)o[c][k]=i[Math.min(c,i.length-1)][k]*this.g}return true}}
registerProcessor("yd-dryer",D);`;
/** بيحط «شيل الصدى» في السلسلة (مرة واحدة). لو المتصفح مش بيدعم AudioWorklet، الصوت بيعدّي زي ما هو */
async function installDryer(ctx: AudioContext, c: FxChain) {
  if (c.dryer || !ctx.audioWorklet) return;
  const url = URL.createObjectURL(new Blob([DRYER_JS], { type: "application/javascript" }));
  try {
    await ctx.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(ctx, "yd-dryer", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
    c.gateIn.disconnect(c.gateOut);
    c.gateIn.connect(node);
    node.connect(c.gateOut);
    c.dryer = node;
  } catch {
    /* من غير «شيل الصدى» */
  } finally {
    URL.revokeObjectURL(url);
  }
}
function applyFx(c: FxChain, fx: Fx) {
  const dryAmt = fx.dry ? fx.dryAmt ?? 0.7 : 0;
  c.hp.frequency.value = fx.dry ? 100 : fx.clear ? 70 : 20;
  // الصدى بيتراكم في الواطي (طنين ورا الصوت): بنقلّله على قد القوة
  c.mud.gain.value = fx.dry ? -(3 + 6 * dryAmt) : 0;
  c.dryer?.parameters.get("amount")?.setValueAtTime(dryAmt, c.dryer.context.currentTime);
  c.low.gain.value = fx.warm ? 2 + 6 * fx.warmAmt : 0;
  c.mid.gain.value = fx.clear ? 1.5 + 4.5 * fx.clearAmt : 0;
  c.comp.threshold.value = fx.level ? -26 : 0;
  c.comp.ratio.value = fx.level ? 3.5 : 1;
  c.comp.knee.value = fx.level ? 12 : 0;
  c.comp.attack.value = 0.01;
  c.comp.release.value = 0.25;
  c.makeup.gain.value = fx.level ? 1.6 : 1;
  c.wet.gain.value = fx.reverb ? 0.15 + 0.55 * fx.reverbAmt : 0;
  c.dry.gain.value = fx.reverb ? 1 - 0.25 * fx.reverbAmt : 1;
}
/** صورة أو فيديو من عندك بدل الغلاف. from = الفيديو يبدأ من ثانية كام */
interface Backdrop {
  el: HTMLImageElement | HTMLVideoElement;
  from: number;
  /** الجزء اللي فيه صورة فعلًا (من غير الحواف السودا اللي في الفيديو نفسه)، بالبكسل */
  crop?: { x: number; y: number; w: number; h: number };
}

/**
 * فيديوهات كتير (تسجيل شاشة، تيك توك، فيديو عرضي متحوّل طولي) جواها حواف سودا على الجنب أو فوق وتحت.
 * بناخد كام فريم من الفيديو، ونشوف من كل ناحية لحد فين الأعمدة/الصفوف «سودا تقريبًا» في كل الفريمات،
 * ونقص عندها. الحواف دي فيها ساعات نقط ضغط (تشويش)، فالعمود بيتحسب أسود لو ٩٠٪ منه غامق.
 */
async function detectBars(v: HTMLVideoElement): Promise<Backdrop["crop"]> {
  const vw = v.videoWidth;
  const vh = v.videoHeight;
  if (!vw || !vh) return undefined;
  const S = 160 / Math.max(vw, vh);
  const cw = Math.max(16, Math.round(vw * S));
  const ch = Math.max(16, Math.round(vh * S));
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return undefined;
  const keep = v.currentTime;
  const dur = v.duration || 0;
  const times = dur > 2 ? [0.2, 0.45, 0.7].map((f) => f * dur) : [0];
  let L = cw, R = cw, T = ch, B = ch;
  for (const tm of times) {
    await new Promise<void>((r) => {
      const done = () => (v.removeEventListener("seeked", done), r());
      v.addEventListener("seeked", done);
      v.currentTime = tm;
      window.setTimeout(done, 1500);
    });
    x.drawImage(v, 0, 0, cw, ch);
    const d = x.getImageData(0, 0, cw, ch).data;
    const dark = (i: number) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2] < 40;
    const col = (cx: number) => {
      let n = 0;
      for (let y = 0; y < ch; y++) if (dark((y * cw + cx) * 4)) n++;
      return n >= ch * 0.9;
    };
    const row = (cy: number) => {
      let n = 0;
      for (let xx = 0; xx < cw; xx++) if (dark((cy * cw + xx) * 4)) n++;
      return n >= cw * 0.9;
    };
    let l = 0;
    while (l < cw / 2 && col(l)) l++;
    let r = 0;
    while (r < cw / 2 && col(cw - 1 - r)) r++;
    let t = 0;
    while (t < ch / 2 && row(t)) t++;
    let b = 0;
    while (b < ch / 2 && row(ch - 1 - b)) b++;
    // أقل قص في كل الفريمات: عشان مشهد غامق ميتقصش بالغلط
    L = Math.min(L, l);
    R = Math.min(R, r);
    T = Math.min(T, t);
    B = Math.min(B, b);
  }
  v.currentTime = keep;
  // هامش صغير جوه عشان خط رمادي على الحافة ميفضلش ظاهر
  const pad = 2;
  const lx = L ? L + pad : 0, rx = R ? R + pad : 0, ty = T ? T + pad : 0, by = B ? B + pad : 0;
  if (!lx && !rx && !ty && !by) return undefined;
  const crop = { x: (lx / cw) * vw, y: (ty / ch) * vh, w: ((cw - lx - rx) / cw) * vw, h: ((ch - ty - by) / ch) * vh };
  // لو القص هياكل أكتر من نص الفيديو، غالبًا الفيديو كله غامق: منقصش
  return crop.w > vw * 0.4 && crop.h > vh * 0.4 ? crop : undefined;
}
/** علامات الوقف في المصحف بتيجي كلمة لوحدها: بنلزقها في الكلمة اللي قبلها */
const WAQF = /^[\u06D6-\u06DC\u06E9]+$/;
/** الفيديو اللي في الخلفية يبقى فين لما الريل عند ثانية t (ولو أقصر من الريل بيلف من الأول) */
function videoAt(v: HTMLVideoElement, from: number, t: number) {
  const span = Math.max(0.5, (v.duration || 0) - from);
  return from + (((t % span) + span) % span);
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
/** الريل المقسوم: كل نص 1080×960، وبين كل دور والتاني سكوت قصير */
const HALF_H = 960;
const GAP = 0.25;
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
const corsUrl = (u: string) => (u.startsWith("/") || u.startsWith("blob:") ? u : `${u}${u.includes("?") ? "&" : "?"}reel=1`);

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
  /** كلام عادي (خطبة أو درس): خط عادي ومن غير أرقام آيات */
  plain: boolean;
  /** جملة جملة بدل كلمة كلمة */
  phrase: boolean;
  /** أحجام الكلام (١ = الحجم العادي)، والوصف يظهر ولا لا */
  look: Look;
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
  /** «ظبط الكلمات»: الكلمة بدأت تتنطق إمتى (اللي مش موجودة هنا بتتقسم على قد حروفها بين اللي قبلها واللي بعدها) */
  marks?: Map<number, number>;
}
function buildScreens(cues: Cue[], words: Word[], dur: number, phrase = false): Screen[] {
  const list = cues.filter((c) => c.w >= 0 && c.w < words.length).sort((a, b) => a.t - b.t);
  const groups: Cue[][] = [];
  const ends: number[] = [];
  const ayahEnd = (w: number) => {
    let e = w;
    while (e < words.length - 1 && !words[e].last) e++;
    return e;
  };
  /** آخر كلمة في الجملة: عند تقسيم (علامة وقف أو تقسيمك) أو آخر الآية */
  const phraseEnd = (w: number) => {
    let e = w;
    while (e < words.length - 1 && !words[e].last && !words[e].stop) e++;
    return e;
  };
  // جملة جملة: كل دوسة شاشة لوحدها، لحد آخر جملتها. ولو الدوسة اللي بعدها جوه نفس الجملة (قسمت وانت بتوقّت)، لحد الكلمة اللي قبلها.
  // كده لو الشيخ كرر أول الجملة ورجع، الشاشة بتعرض الجملة بس مش الآية كلها
  if (phrase) {
    return list.map((c, k) => {
      const nx = list[k + 1];
      const end = phraseEnd(c.w);
      // شاشة من قايمتك: من أول كلمة لآخر كلمة انت حددتها بالظبط
      const to = c.to != null ? Math.max(c.w, Math.min(c.to, words.length - 1)) : nx && nx.w > c.w && nx.w <= end ? nx.w - 1 : end;
      const until = nx ? nx.t : dur;
      const windows = new Map<number, [number, number]>();
      for (let w = c.w; w <= to; w++) windows.set(w, [c.t, until]);
      const marks = new Map<number, number>();
      c.wt?.forEach((x, j) => x != null && c.w + j <= to && marks.set(c.w + j, x));
      return { t: c.t, from: c.w, to, windows, marks };
    });
  }
  list.forEach((c, k) => {
    const prev = list[k - 1];
    const back = prev && c.w <= prev.w;
    const otherAyah = prev && words[c.w].ayah !== words[prev.w].ayah;
    if (!prev || back || otherAyah || c.brk) {
      if (prev) ends.push(back ? prev.w : otherAyah ? ayahEnd(prev.w) : c.w - 1);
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
  /** نفس اللوجو أبيض: علامة مائية فوق صورتك */
  private logoWhite: HTMLCanvasElement | null = null;
  /** صورتك مغبّشة للخلفية، وظل المربع اللي فيه صورتك (بيترسموا مرة واحدة) */
  private bdBlur: HTMLCanvasElement | null = null;
  private frameCache: { key: string; canvas: HTMLCanvasElement } | null = null;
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
  /** الريل ده كلام عادي مش آيات */
  private plain = false;
  private wordFont(size: number) {
    return this.plain ? `600 ${size - 8}px ${this.fonts.plex}` : `${size}px ${this.fonts.quran}`;
  }

  constructor(private ctx: CanvasRenderingContext2D, private fonts: Fonts) {}

  setCover(img: HTMLImageElement | null) {
    this.cover = img;
    this.cardCache = null;
    this.bg = blurred(img);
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
    const wc = document.createElement("canvas");
    wc.width = c.width;
    wc.height = c.height;
    const wx = wc.getContext("2d")!;
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = 255;
      d.data[i + 1] = 255;
      d.data[i + 2] = 255;
    }
    wx.putImageData(d, 0, 0);
    this.logoWhite = wc;
  }

  /** الريل ده «جملة جملة» (الجملة كلها بتظهر مرة واحدة) مش «كلمة كلمة» */
  private phrase = false;
  /** «جملة جملة»: الجملة دي هتطلع كام صفحة على الريل (كل صفحة سطرين بالكتير) بالحجم والخلفية الحاليين */
  phrasePages(tokens: { w: string; mark?: string }[], scale: number, plain: boolean): number {
    const keep = [this.phrase, this.textScale, this.plain] as const;
    this.phrase = true;
    this.textScale = scale;
    this.plain = plain;
    const L = this.layout(`probe|${plain ? "p" : "q"}${this.backdrop ? "b" : ""}${scale}|${tokens.map((x) => x.w + (x.mark ?? "")).join(" ")}`, tokens.map((x, i) => ({ i, ...x })));
    [this.phrase, this.textScale, this.plain] = keep;
    return Math.ceil(L.lines.length / L.perPage);
  }
  /** صورة أو فيديو من عندك بدل الغلاف */
  private backdrop: Backdrop | null = null;
  /** حجم الآيات (١ = العادي) */
  private textScale = 1;
  /** التلوين الدهبي للكلمة اللي بتتقري */
  private fillOn = true;
  /** مكان الآيات: بيتغيّر لو فيه خلفية من عندك */
  private ayTop = AYAH_TOP;
  private ayH = AYAH_H;

  setBackdrop(b: Backdrop | null) {
    this.backdrop = b;
    this.bdBlur = b && !(b.el instanceof HTMLVideoElement) ? blurred(b.el) : null;
  }

  /** ظل المربع اللي فيه صورتك: أتقل حاجة في الرسم، فبيترسم مرة واحدة لكل مقاس */
  private frame(cw: number, ch: number): HTMLCanvasElement {
    const key = `${cw}x${ch}`;
    if (this.frameCache?.key === key) return this.frameCache.canvas;
    const pad = 160;
    const c = document.createElement("canvas");
    c.width = cw + pad * 2;
    c.height = ch + pad * 2;
    const x = c.getContext("2d")!;
    x.shadowColor = "rgba(0,0,0,.65)";
    x.shadowBlur = 90;
    x.shadowOffsetY = 40;
    x.beginPath();
    x.roundRect(pad, pad, cw, ch, 48);
    x.fillStyle = "#132A22";
    x.fill();
    this.frameCache = { key, canvas: c };
    return c;
  }

  /** صورتك في مربع: بتطلع وتطفو، والصورة جواه بتقرّب وتتحرك ببطء، ولمعة كل شوية، وعليها اللوجو علامة مائية */
  private drawPhotoCard(t: number, dur: number, top: number, cw: number, ch: number, level: number) {
    const { ctx } = this;
    const el = this.backdrop!.el as HTMLImageElement;
    const c = ease(seg(t, 0.1, 1.0));
    const cx = (W - cw) / 2;
    const cy = top + 50 * (1 - c) + 8 * Math.sin(t * 1.1);
    const scale = (0.92 + 0.08 * c) * (1 + 0.012 * level);
    ctx.save();
    ctx.globalAlpha = c;
    ctx.translate(W / 2, cy + ch / 2);
    ctx.rotate(0.006 * Math.sin(t * 0.7));
    ctx.scale(scale, scale);
    ctx.translate(-W / 2, -(cy + ch / 2));
    ctx.drawImage(this.frame(cw, ch), cx - 160, cy - 160);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 48);
    ctx.clip();
    const w = el.naturalWidth;
    const h = el.naturalHeight;
    if (w && h) {
      // تقريب بطيء طول الريل، مع حركة خفيفة يمين وشمال
      const k = clamp01(t / Math.max(1, dur));
      // زووم لجوه طول الريل + «نَفَس» بطيء كل ١٨ ثانية تقريبًا، فالحركة باينة حتى في ريل طويل
      const zs = Math.max(cw / w, ch / h) * (this.vfx ? 1.06 + 0.12 * k + 0.04 * Math.sin(t * 0.35) : 1.04 + 0.1 * k);
      const dx = (this.vfx ? 34 : 18) * Math.sin(t * 0.25);
      const dy = (this.vfx ? -30 : -14) * k + (this.vfx ? 10 * Math.cos(t * 0.21) : 0);
      ctx.drawImage(el, cx + (cw - w * zs) / 2 + dx, cy + (ch - h * zs) / 2 + dy, w * zs, h * zs);
    }
    // تعتيم خفيف تحت، وظل ناعم ورا اللوجو، عشان يبان حتى لو الصورة فاتحة في المكان ده
    const g = ctx.createLinearGradient(0, cy + ch * 0.55, 0, cy + ch);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = g;
    ctx.fillRect(cx, cy, cw, ch);
    const lcy = cy + ch - 90;
    ctx.save();
    ctx.translate(W / 2, lcy);
    ctx.scale(1, 0.38);
    const spot = ctx.createRadialGradient(0, 0, 0, 0, 0, 280);
    spot.addColorStop(0, "rgba(0,0,0,.42)");
    spot.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spot;
    ctx.fillRect(-300, -300, 600, 600);
    ctx.restore();
    // اللمعة
    const sx = cx - 400 + 1700 * seg(t % 5, 1.0, 2.4);
    const sheen = ctx.createLinearGradient(sx, cy, sx + 240, cy + 120);
    sheen.addColorStop(0, "rgba(255,245,220,0)");
    sheen.addColorStop(0.5, "rgba(255,245,220,.22)");
    sheen.addColorStop(1, "rgba(255,245,220,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.restore();
    // حافة دهبي رفيعة
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 48);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(205,170,98,.55)";
    ctx.stroke();
    // اللوجو علامة مائية أبيض تحت الصورة
    if (this.logoWhite) {
      const lw = 300;
      const lh = (this.logoWhite.height / this.logoWhite.width) * lw;
      ctx.shadowColor = "rgba(0,0,0,.8)";
      ctx.shadowBlur = 20;
      ctx.globalAlpha = c * ease(seg(t, 0.8, 1.5)) * 0.85;
      ctx.drawImage(this.logoWhite, (W - lw) / 2, cy + ch - lh - 40, lw, lh);
    }
    ctx.restore();
  }

  /** النجمة الثمانية (مربعين فوق بعض) بتلف ببطء */
  private star(t: number, cx: number, cy: number, size: number, alpha: number) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha * ease(seg(t, 0, 1.2));
    ctx.translate(cx, cy);
    ctx.rotate((t * 4 * Math.PI) / 180);
    ctx.strokeStyle = "#CDAA62";
    ctx.lineWidth = 2;
    for (const a of [0, Math.PI / 4]) {
      ctx.save();
      ctx.rotate(a);
      ctx.strokeRect(-size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.restore();
  }

  /** ذرات نور طالعة لفوق */
  /** حركة وتأثيرات على خلفيتك (Look.vfx) */
  private vfx = true;
  private vignetteC: HTMLCanvasElement | null = null;
  private grainP: CanvasPattern | null = null;
  /**
   * روح للخلفية: نور دافي بيتحرك ببطء ويزيد مع الصوت، ذرّات نور، إطار غامق حوالين الشاشة، وحبيبات خفيفة زي الفيلم.
   * كله بيتحسب من الوقت t بس، فالمعاينة والتصدير نفس الشكل بالظبط.
   */
  private liveFx(t: number, level: number, dust: boolean) {
    const { ctx } = this;
    ctx.save();
    // نور دافي (light leak) من فوق، بيلف ببطء
    ctx.globalCompositeOperation = "screen";
    const lx = W * (0.72 + 0.18 * Math.sin(t * 0.11));
    const ly = 260 + 140 * Math.sin(t * 0.083);
    const leak = ctx.createRadialGradient(lx, ly, 0, lx, ly, 760);
    const a = 0.1 + 0.05 * Math.sin(t * 0.37) + 0.1 * level;
    leak.addColorStop(0, `rgba(240,190,120,${a.toFixed(3)})`);
    leak.addColorStop(1, "rgba(240,190,120,0)");
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, W, 1200);
    ctx.restore();
    if (dust) this.particles(t);
    // إطار غامق
    if (!this.vignetteC) {
      const c = document.createElement("canvas");
      c.width = W / 4;
      c.height = H / 4;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(c.width / 2, c.height * 0.45, c.width * 0.35, c.width / 2, c.height * 0.45, c.height * 0.62);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,.68)");
      x.fillStyle = g;
      x.fillRect(0, 0, c.width, c.height);
      this.vignetteC = c;
    }
    ctx.drawImage(this.vignetteC, 0, 0, W, H);
    // حبيبات: نفس النقش بيتزحزح كل فريم (٢٤ مرة في الثانية) فبيبان حي
    if (!this.grainP) {
      const c = document.createElement("canvas");
      c.width = c.height = 160;
      const x = c.getContext("2d")!;
      const d = x.createImageData(160, 160);
      let seed = 7;
      for (let i = 0; i < d.data.length; i += 4) {
        seed = (seed * 16807) % 2147483647;
        const v = (seed / 2147483647) * 255;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
        d.data[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      this.grainP = ctx.createPattern(c, "repeat");
    }
    if (this.grainP) {
      const f = Math.floor(t * 24);
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.globalCompositeOperation = "overlay";
      ctx.translate(-((f * 53) % 160), -((f * 97) % 160));
      ctx.fillStyle = this.grainP;
      ctx.fillRect(0, 0, W + 160, H + 160);
      ctx.restore();
    }
  }

  private particles(t: number) {
    const { ctx } = this;
    ctx.fillStyle = "#E7CD94";
    for (const p of PARTICLES) {
      const y = (((p.y - p.v * t) % H) + H) % H;
      ctx.globalAlpha = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.5 + p.ph));
      ctx.beginPath();
      ctx.arc(p.x + 12 * Math.sin(t * 0.8 + p.ph), y, p.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * تقسيم الكلام على سطور (من اليمين للشمال).
   * رقم الآية لازق في آخر كلمة منها: كلمة واحدة في الحساب، فمبيتفصلش عنها على سطر لوحده ولا بيظهر لوحده.
   * كلمة كلمة: سطر واحد بخط ثابت. جملة جملة: لحد سطرين، والخط بيصغر شوية لو الجملة طويلة.
   */
  private layout(key: string, tokens: { i: number; w: string; mark?: string }[]): Layout {
    const hit = this.layouts.get(key);
    if (hit) return hit;
    const { ctx } = this;
    const big = !!this.backdrop;
    const sizes = (this.phrase ? (big ? [80, 70, 62] : [72, 64, 56]) : [big ? 70 : 64]).map((x) => Math.round(x * this.textScale));
    const maxLines = this.phrase ? 2 : 1;
    let out: Layout | null = null;
    for (const size of sizes) {
      ctx.font = this.wordFont(size);
      const space = ctx.measureText(" ").width + SPACE;
      const lineH = size * (this.plain ? 1.7 : LINE);
      const lines: Layout["lines"] = [];
      let cur: Layout["lines"][number] = { words: [], width: 0 };
      for (const tk of tokens) {
        const textW = ctx.measureText(tk.w).width;
        const markW = tk.mark ? size * 0.95 : 0;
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
   * كلمة كلمة: الكلمات بتترسم على مدة ظهور الجزء كله (لحد الظهور اللي بعده)، كل كلمة على قد حروفها، فتطلع تقريبًا مع صوت الشيخ.
   * جملة جملة: الصفحة كلها بتظهر مرة واحدة في وقت أول كلمة فيها.
   */
  private drawScreen(sc: Screen | undefined, words: Word[], t: number, alpha: number, lift: number) {
    if (!sc) return;
    const tokens = [];
    for (let i = sc.from; i <= sc.to; i++) tokens.push({ i, w: words[i].text, mark: words[i].last && !this.plain ? ar(words[i].ayah) : undefined });
    const key = `${this.plain ? "p" : "q"}${this.phrase ? "f" : "w"}${this.backdrop ? "b" : ""}${this.textScale}|${sc.from}-${sc.to}|${tokens.map((x) => x.w).join(" ")}`;
    const L = this.layout(key, tokens);
    const weight = (w: string) => w.replace(/[ؐ-ًؚ-ٰٟۖ-ۭ\s]/g, "").length || 1;
    // كل دوسة بتوزّع وقتها على كلماتها، على قد حروفها، وآخر كلمة بتلحق تكمل قبل الدوسة اللي بعدها
    const starts = new Map<number, number>();
    const byWindow = new Map<string, number[]>();
    for (const [i, w] of sc.windows) {
      const k = `${w[0]}`;
      if (!byWindow.has(k)) byWindow.set(k, []);
      byWindow.get(k)!.push(i);
    }
    // التلوين: كل كلمة بتتلوّن على مدة قولها بالظبط، من أول دوسة لحد الدوسة اللي بعدها، على قد حروفها
    const fill = new Map<number, [number, number]>();
    for (const idx of byWindow.values()) {
      idx.sort((x, y) => x - y);
      const [from, until] = sc.windows.get(idx[0])!;
      const total = idx.reduce((n, i) => n + weight(words[i].text), 0) || 1;
      const lastW = weight(words[idx[idx.length - 1]].text) / total;
      const span = Math.max(0.3, Math.min((until - from) * 0.9, (until - from - FADE * 0.7) / Math.max(0.2, 1 - lastW)));
      let acc = 0;
      for (const i of idx) {
        starts.set(i, from + (span * acc) / total - 0.15);
        acc += weight(words[i].text);
      }
      // بداية تلوين كل كلمة: اللي ظبطتها من «ظبط الكلمات» في وقتها بالظبط، والباقي بيتقسم على قد حروفه
      // بين أقرب كلمة متظبطة قبله وأقرب واحدة بعده (ومن غير ظبط خالص = على قد الحروف من أول الشاشة لآخرها زي الأول)
      const T: (number | undefined)[] = idx.map((i) => sc.marks?.get(i));
      if (T[0] == null) T[0] = from;
      for (let j = 0; j < idx.length; ) {
        let k = j + 1;
        while (k < idx.length && T[k] == null) k++;
        const tA = T[j]!;
        const tB = k < idx.length ? Math.max(tA, T[k]!) : Math.max(tA + 0.2, until);
        const sum = idx.slice(j, k).reduce((n, i) => n + weight(words[i].text), 0) || 1;
        let a = 0;
        for (let m = j; m < k; m++) {
          T[m] = tA + ((tB - tA) * a) / sum;
          a += weight(words[idx[m]].text);
        }
        j = k;
      }
      idx.forEach((i, m) => {
        fill.set(i, [T[m]!, m + 1 < idx.length ? T[m + 1]! : Math.max(T[m]! + 0.2, until)]);
        // شاشة متظبطة كلماتها: الصفحة (لو الجملة على صفحتين) بتقلب على وقت نطق أول كلمة فيها
        if (sc.marks?.size) starts.set(i, T[m]! - 0.15);
      });
    }
    if (this.phrase) {
      for (let pg = 0; pg * L.perPage < L.lines.length; pg++) {
        const ws = L.lines.slice(pg * L.perPage, (pg + 1) * L.perPage).flatMap((l) => l.words);
        const first = Math.min(...ws.map((w) => starts.get(w.i) ?? Infinity));
        for (const w of ws) starts.set(w.i, first);
      }
    }

    // الصفحة الحالية: اللي فيها آخر كلمة بدأت تترسم. الصفحة اللي قبلها بتكمّل رسمها وهي بتختفي بهدوء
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
      this.drawLines(L, lines, starts, t, pa, lift + (pg < page ? 20 * turn : 0), fill);
    }
  }

  /** سطور صفحة واحدة، في نص مكان الآيات */
  private drawLines(L: Layout, lines: Layout["lines"], starts: Map<number, number>, t: number, alpha: number, lift: number, fill?: Map<number, [number, number]>) {
    const { ctx } = this;
    const blockH = lines.length * L.lineH;
    let y0 = this.ayTop + (this.ayH - blockH) / 2 + L.lineH / 2 - lift;
    ctx.save();
    ctx.font = this.wordFont(L.size);
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.direction = "rtl";
    if (this.backdrop) {
      // على صورة أو فيديو: ظل ناعم تحت الكلام عشان يتقري على أي خلفية
      ctx.shadowColor = "rgba(0,0,0,.75)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 4;
    }
    const space = ctx.measureText(" ").width + SPACE;
    const top = -L.size;
    const h = L.size * 2;
    // الدهبي فوق الأبيض، من يمين الكلمة لشمالها على قد ما اتقال منها
    const gold = (right: number, textW: number, w: string, y: number, i: number) => {
      const f = fill?.get(i);
      if (!this.fillOn || !f) return;
      const raw = clamp01((t - f[0]) / Math.max(0.05, f[1] - f[0]));
      if (raw <= 0) return;
      // ease in-out: بيبدأ هادي ويخلص هادي، وحافة الدهبي ناعمة (بتدوب على ٤٥ بكسل) بدل خط حاد
      const k = raw >= 1 ? 1 : smooth(raw);
      const fr = Math.min(0.6, 45 / Math.max(1, textW));
      const pos = k * (1 + fr);
      ctx.save();
      ctx.shadowColor = "transparent";
      if (pos >= 1 + fr - 1e-3) ctx.fillStyle = "#CDAA62";
      else {
        const g = ctx.createLinearGradient(right, 0, right - textW, 0);
        const a = Math.max(0, Math.min(0.998, pos - fr));
        const b = Math.min(1, Math.max(a + 1e-3, pos));
        g.addColorStop(0, "rgba(205,170,98,1)");
        g.addColorStop(a, "rgba(205,170,98,1)");
        g.addColorStop(b, "rgba(205,170,98,0)");
        if (b < 1) g.addColorStop(1, "rgba(205,170,98,0)");
        ctx.fillStyle = g;
      }
      ctx.fillText(w, right - textW, y);
      ctx.restore();
    };
    for (const line of lines) {
      let x = W / 2 + line.width / 2;
      for (const wd of line.words) {
        x -= wd.width;
        const at = starts.get(wd.i);
        const right = x + wd.width;
        if (this.phrase) {
          // الجملة كلها مرة واحدة: بتظهر وتطلع لفوق شوية
          const raw = at === undefined ? 0 : seg(t, at, at + 0.4);
          if (raw > 0) {
            const p = smooth(raw);
            const y = y0 + 14 * (1 - p);
            ctx.globalAlpha = alpha * p;
            ctx.fillStyle = "#F1EEE6";
            ctx.fillText(wd.w, right - wd.textW, y);
            gold(right, wd.textW, wd.w, y, wd.i);
            if (wd.mark) medallion(ctx, x + wd.markW / 2, y, L.size, wd.mark, this.fonts.plex);
          }
          x -= space;
          continue;
        }
        // الكلمة بتبدأ قبل وقتها بشوية، عشان الحركة تبقى متصلة مش نطّات
        const raw = at === undefined ? 0 : seg(t, at, at + FADE);
        if (raw > 0) {
          const p = smooth(raw);
          const y = y0 + 10 * (1 - p);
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
            if (wd.mark) medallion(tc, x - ox + wd.markW / 2, h / 2, L.size, wd.mark, this.fonts.plex);
            const edge = right - ox - (wd.width + 16 + FEATHER) * p;
            const g = tc.createLinearGradient(edge, 0, edge + FEATHER, 0);
            g.addColorStop(0, "rgba(0,0,0,0)");
            g.addColorStop(1, "rgba(0,0,0,1)");
            tc.globalCompositeOperation = "destination-in";
            tc.fillStyle = g;
            tc.fillRect(0, 0, tmp.width, tmp.height);
            ctx.globalAlpha = alpha * Math.min(1, raw * 2);
            ctx.drawImage(tmp, 0, 0, tw, th, ox, y + top, tw, th);
          } else {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = "#F1EEE6";
            ctx.fillText(wd.w, right - wd.textW, y);
            gold(right, wd.textW, wd.w, y, wd.i);
            if (wd.mark) medallion(ctx, x + wd.markW / 2, y, L.size, wd.mark, this.fonts.plex);
          }
        }
        x -= space;
      }
      y0 += L.lineH;
    }
    ctx.restore();
  }

  /** خلفيتك: بتملا الشاشة، والصورة بتقرّب ببطء، وتعتيم خفيف فوق وتحت عشان الكلام يتقري */
  private drawBackdrop(t: number, dur: number, level: number) {
    const { ctx } = this;
    const el = this.backdrop!.el;
    if (this.bdBlur) {
      // صورة: نفسها مغبّشة ورا، وبتتحرك ببطء، ونور دهبي ورا المربع بيزيد مع الصوت
      ctx.fillStyle = "#0D1512";
      ctx.fillRect(0, 0, W, H);
      const sc = 1.1 + 0.05 * Math.sin(t * 0.3);
      ctx.save();
      ctx.translate(W / 2 + 14 * Math.sin(t * 0.2), H / 2 + 10 * Math.cos(t * 0.25));
      ctx.scale(sc, sc);
      ctx.drawImage(this.bdBlur, -W / 2, -H / 2, W, H);
      ctx.restore();
      const shade = ctx.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, "rgba(13,21,18,.35)");
      shade.addColorStop(0.5, "rgba(13,21,18,.35)");
      // تحت أفتح من الأول: مكان الكلام عليه خلفية سودا خاصة بيه (في draw)
      shade.addColorStop(0.68, "rgba(13,21,18,.55)");
      shade.addColorStop(1, "rgba(13,21,18,.6)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(540, 600, 0, 540, 600, 620);
      glow.addColorStop(0, `rgba(205,170,98,${(0.12 + 0.25 * level).toFixed(3)})`);
      glow.addColorStop(1, "rgba(205,170,98,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 1300);
      if (this.vfx) this.liveFx(t, level, true);
      else this.particles(t);
      return;
    }
    const full = { x: 0, y: 0, w: el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth, h: el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight };
    const cr = this.backdrop!.crop ?? full;
    ctx.fillStyle = "#0D1512";
    ctx.fillRect(0, 0, W, H);
    if (cr.w && cr.h) {
      const prog = clamp01(t / Math.max(1, dur));
      const video = el instanceof HTMLVideoElement;
      // زووم بطيء لجوه وحركة خفيفة (والفيديو من غيرهم لو قفلت «حركة وتأثيرات»)
      const zoom = this.vfx ? 1.06 + 0.12 * prog + 0.04 * Math.sin(t * 0.35) : video ? 1 : 1.03 + 0.07 * prog;
      const sc = Math.max(W / cr.w, H / cr.h) * zoom;
      const dx = this.vfx ? 30 * Math.sin(t * 0.17) : 0;
      const dy = this.vfx ? 22 * Math.cos(t * 0.13) : 0;
      if (this.vfx) ctx.filter = "saturate(1.08) contrast(1.05)";
      ctx.drawImage(el, cr.x, cr.y, cr.w, cr.h, (W - cr.w * sc) / 2 + dx, (H - cr.h * sc) / 2 + dy, cr.w * sc, cr.h * sc);
      ctx.filter = "none";
    }
    const topG = ctx.createLinearGradient(0, 0, 0, 420);
    topG.addColorStop(0, "rgba(0,0,0,.55)");
    topG.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, 420);
    // تحت: الخلفية السودا بتاعة مكان الكلام بتترسم في draw
    if (this.vfx) this.liveFx(t, level, true);
  }

  /** الآيات: الشاشة الجديدة بتمسح اللي قبلها بهدوء، واللي قبلها بتكمّل آخر كلمة فيها وهي بتختفي (من غير ما تظهر مرة واحدة) */
  private drawAyat(t: number, s: Scene) {
    const screens = s.screens;
    let k = -1;
    for (let i = 0; i < screens.length; i++) if (screens[i].t <= t) k = i;
    if (k < 0) return;
    const out = ease(seg(t, screens[k].t, screens[k].t + 0.35));
    if (k > 0 && out < 1) this.drawScreen(screens[k - 1], s.words, t, 1 - out, 20 * out);
    this.drawScreen(screens[k], s.words, t, 1, 0);
  }

  /** نص شاشة المقارنة (1080×960): صورة التلاوة بتتحرك ببطء، واسمها، وآياتها. النص الواقف معتّم */
  drawHalf(t: number, s: Scene, active: boolean) {
    const { ctx, fonts } = this;
    const HH = HALF_H;
    this.plain = s.plain;
    this.phrase = s.phrase;
    this.textScale = s.look.text;
    this.fillOn = s.look.fill;
    this.ayTop = 380;
    this.ayH = 340;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.filter = "none";
    ctx.fillStyle = "#0D1512";
    ctx.fillRect(0, 0, W, HH);
    const el = this.backdrop?.el ?? this.cover;
    const fw = !el ? 0 : el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth || el.width;
    const fh = !el ? 0 : el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight || el.height;
    const cr = (this.backdrop?.el === el && this.backdrop?.crop) || { x: 0, y: 0, w: fw, h: fh };
    if (el && cr.w && cr.h) {
      const z = Math.max(W / cr.w, HH / cr.h) * (1.06 + 0.04 * Math.sin(t * 0.25));
      ctx.drawImage(el, cr.x, cr.y, cr.w, cr.h, (W - cr.w * z) / 2 + 14 * Math.sin(t * 0.2), (HH - cr.h * z) / 2, cr.w * z, cr.h * z);
    }
    const g = ctx.createLinearGradient(0, 0, 0, HH);
    g.addColorStop(0, "rgba(13,21,18,.6)");
    g.addColorStop(0.35, "rgba(13,21,18,.62)");
    g.addColorStop(1, "rgba(13,21,18,.92)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, HH);

    // اسم الصلاة والسطر اللي تحته
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.7)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 3;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillStyle = "#CDAA62";
    ctx.font = `${Math.round(72 * s.look.title)}px ${fonts.ruqaa}`;
    ctx.fillText(s.title, W / 2, 190);
    if (s.sub && s.look.showSub) {
      ctx.fillStyle = "#E7CD94";
      ctx.font = `${Math.round(34 * s.look.sub)}px ${fonts.plex}`;
      ctx.fillText(s.sub, W / 2, 190 + 36 * s.look.title + 34 * s.look.sub);
    }
    ctx.restore();

    if (s.cues.length) this.drawAyat(t, s);
    ctx.globalAlpha = 1;

    // الموجة الصغيرة للنص الشغال
    if (active) {
      const n = s.bars.length;
      const bx = 160;
      const bw = 760;
      const step = bw / n;
      const done = clamp01(t / s.dur);
      ctx.fillStyle = "#CDAA62";
      for (let i = 0; i < n; i++) {
        const bh = Math.max(8, 54 * s.bars[i]);
        ctx.globalAlpha = i / n < done ? 1 : 0.35;
        ctx.beginPath();
        ctx.roundRect(bx + bw - (i + 0.5) * step - 4, 815 - bh / 2, 8, bh, 4);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = "rgba(13,21,18,.58)";
      ctx.fillRect(0, 0, W, HH);
    }
    ctx.restore();
  }

  /** شاشة المقارنة كاملة: النصين فوق بعض، وبينهم خط دهبي، واللوجو فوق والرابط تحت */
  composeCompare(a: HTMLCanvasElement, b: HTMLCanvasElement, T: number, total: number) {
    const { ctx, fonts } = this;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.filter = "none";
    ctx.drawImage(a, 0, 0);
    ctx.drawImage(b, 0, HALF_H);
    ctx.fillStyle = "#CDAA62";
    ctx.fillRect(0, HALF_H - 2, W, 4);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (this.logoWhite) {
      const lw2 = 260;
      const lh = (this.logoWhite.height / this.logoWhite.width) * lw2;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(this.logoWhite, (W - lw2) / 2, 40, lw2, lh);
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "#F1EEE6";
    ctx.direction = "ltr";
    ctx.font = `600 32px ${fonts.plex}`;
    ctx.fillText(URL_LINE, W / 2, H - 60);
    const end = seg(T, total - 0.5, total);
    if (end > 0) {
      ctx.globalAlpha = end * 0.85;
      ctx.fillStyle = "#0D1512";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  draw(t: number, s: Scene) {
    const { ctx, fonts } = this;
    this.plain = s.plain;
    this.phrase = s.phrase;
    this.textScale = s.look.text;
    this.fillOn = s.look.fill;
    this.vfx = s.look.vfx !== false;
    const bd = this.backdrop;
    const photo = !!this.bdBlur;
    this.ayTop = photo ? 1300 : bd ? 1290 : AYAH_TOP;
    this.ayH = photo ? 300 : bd ? 330 : AYAH_H;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.filter = "none";

    if (bd) this.drawBackdrop(t, s.dur, s.level);
    else {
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

      this.particles(t);
    }
    ctx.globalAlpha = 1;

    const withAyat = s.cues.length > 0;
    // أماكن كل حاجة: مع الآيات الغلاف بيصغر ويطلع لفوق علشان الآية والعنوان ياخدوا مكانهم.
    // ومع خلفيتك: مفيش كارت، والكلام كله في التلت الأخير
    const P = photo
      ? withAyat
        ? { logo: 0, card: 110, wide: [840, 900], sq: 0, title: 1165, titleSize: 88, sub: 1245, subSize: 40, bars: 1655, url: 1770 }
        : { logo: 0, card: 190, wide: [860, 1000], sq: 0, title: 1330, titleSize: 116, sub: 1440, subSize: 46, bars: 1600, url: 1760 }
      : bd
      ? withAyat
        ? { logo: 190, card: 0, wide: [0, 0], sq: 0, title: 1170, titleSize: 64, sub: 1235, subSize: 32, bars: 1690, url: 1775 }
        : { logo: 190, card: 0, wide: [0, 0], sq: 0, title: 1330, titleSize: 112, sub: 1440, subSize: 42, bars: 1690, url: 1775 }
      : withAyat
        ? { logo: 280, card: 370, wide: [820, 461], sq: 440, title: 915, titleSize: 92, sub: 990, subSize: 34, bars: 1420, url: 1540 }
        : { logo: 300, card: 430, wide: [860, 484], sq: 470, title: 1040, titleSize: 120, sub: 1150, subSize: 44, bars: 1320, url: 1540 };

    // مكان الكلام على خلفيتك: سواد خفيف من تحت (٨٠٪) لحد فوق العنوان (١٠٪)، فالكلام يتقري على أي صورة أو فيديو
    if (bd) {
      // بتبدأ فوق العنوان بـ ١٠٪ وبتتقل بسرعة لحد ما توصل ٨٠٪ تحت الآيات، فالطبقة باينة ورا الكلام كله
      const top = P.title - 160;
      const g = ctx.createLinearGradient(0, top, 0, H);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.07, "rgba(0,0,0,.1)");
      g.addColorStop(0.3, "rgba(0,0,0,.5)");
      g.addColorStop(0.55, "rgba(0,0,0,.7)");
      g.addColorStop(1, "rgba(0,0,0,.8)");
      ctx.fillStyle = g;
      ctx.fillRect(0, top, W, H - top);
    }

    // الشعار
    const l = ease(seg(t, 0, 0.8));
    const mark = bd ? this.logoWhite : this.logo;
    if (mark && !photo) {
      const lw = bd ? 330 : 380;
      const lh = (mark.height / mark.width) * lw;
      ctx.globalAlpha = l * (bd ? 0.85 : 1);
      ctx.drawImage(mark, (W - lw) / 2, P.logo - lh / 2 + 20 * (1 - l), lw, lh);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.globalAlpha = 1;

    // كارت الغلاف: بيطلع ويطفو، وعليه لمعة كل شوية (مش موجود لو فيه خلفية من عندك)
    if (photo) {
      // نفس النجمة اللي في الشكل الافتراضي، ورا مربع الصورة وطالعة من حواليه
      this.star(t, W / 2, P.card + 150, 560, 0.4);
      this.drawPhotoCard(t, s.dur, P.card, P.wide[0], P.wide[1], s.level);
    }
    if (!bd) {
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
    }

    // العنوان الكبير والسطر اللي تحته (في الحالتين)
    ctx.save();
    if (bd) {
      ctx.shadowColor = "rgba(0,0,0,.7)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 3;
    }
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    const a = ease(seg(t, 0.6, 1.3));
    ctx.globalAlpha = a;
    ctx.fillStyle = "#CDAA62";
    // من غير وصف: العنوان بينزل مكانه شوية عشان المسافات تفضل متوازنة
    const showSub = !!s.sub && s.look.showSub;
    const titleY = showSub ? P.title : (P.title + P.sub) / 2;
    ctx.font = `${Math.round(P.titleSize * s.look.title)}px ${fonts.ruqaa}`;
    ctx.fillText(s.title, W / 2, titleY + 20 * (1 - a));
    if (showSub) {
      ctx.globalAlpha = ease(seg(t, 0.9, 1.5));
      ctx.fillStyle = withAyat ? "#E7CD94" : "#F1EEE6";
      ctx.font = `${Math.round(P.subSize * s.look.sub)}px ${fonts.plex}`;
      ctx.fillText(s.sub, W / 2, P.sub + (P.titleSize * (s.look.title - 1)) / 2 + (P.subSize * (s.look.sub - 1)) / 2);
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // الآيات
    if (withAyat) this.drawAyat(t, s);
    ctx.globalAlpha = 1;

    const done = clamp01(t / s.dur);
    if (bd && !photo) {
      // مع خلفيتك: خط دهبي رفيع بيتملا مع الوقت بدل الموجة الكبيرة
      const bx = 160;
      const bw = 760;
      ctx.fillStyle = "rgba(241,238,230,.25)";
      ctx.beginPath();
      ctx.roundRect(bx, P.bars - 3, bw, 6, 3);
      ctx.fill();
      ctx.fillStyle = "#CDAA62";
      ctx.beginPath();
      ctx.roundRect(bx + bw * (1 - done), P.bars - 3, bw * done, 6, 3);
      ctx.fill();
    } else {
      // الموجة: بتتحرك مع الصوت، وبتتلوّن مع تقدّم المقطع
      const n = s.bars.length;
      const bx = 110;
      const bw = 860;
      const by = P.bars;
      const bh = photo ? 64 : withAyat ? 100 : 120;
      const step = bw / n;
      const barW = photo ? 10 : 12;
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
    ctx.fillStyle = bd ? "#D5DCD8" : "#A3B1A9";
    ctx.fillText(s.more, left + uw + lw, y);
    // حساب إنستجرام تحت الرابط: أي حد يعيد نشر الريل يوصل للحساب
    ctx.direction = "ltr";
    ctx.textAlign = "center";
    ctx.font = `30px ${fonts.plex}`;
    ctx.fillStyle = "#CDAA62";
    ctx.fillText(`@${INSTAGRAM.handle}`, W / 2, y + 48);

    // الدخول والخروج: الصورة بتظهر من السواد في الأول، وبتختفي فيه في الآخر
    const lk = s.look;
    const black = Math.max(lk.fadeIn > 0 ? 1 - seg(t, 0, lk.fadeIn) : 0, lk.fadeOut > 0 ? seg(t, s.dur - lk.fadeOut, s.dur) : 0);
    if (black > 0) {
      ctx.globalAlpha = smooth(black);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }
}

/** نسخة صغيرة مغبّشة وغامقة من الصورة للخلفية: بتتعمل مرة واحدة وتتكبّر (أخف بكتير من تغبيش كل فريم) */
function blurred(img: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 270;
  c.height = 480;
  const x = c.getContext("2d")!;
  x.fillStyle = "#0D1512";
  x.fillRect(0, 0, c.width, c.height);
  const w = img?.naturalWidth || img?.width || 0;
  const h = img?.naturalHeight || img?.height || 0;
  if (img && w && h) {
    x.filter = "blur(10px) brightness(0.5)";
    const s = Math.max(c.width / w, c.height / h) * 1.2;
    x.drawImage(img, (c.width - w * s) / 2, (c.height - h * s) / 2, w * s, h * s);
    x.filter = "none";
  }
  return c;
}

/** رقم الآية في زخرفة: دايرة دهبي حواليها ٨ نقط، والرقم في النص */
function medallion(c: CanvasRenderingContext2D, cx: number, cy: number, size: number, label: string, font: string) {
  const r = size * 0.36;
  c.save();
  c.shadowColor = "transparent";
  c.strokeStyle = "#CDAA62";
  c.fillStyle = "#CDAA62";
  c.lineWidth = Math.max(2, size * 0.035);
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.stroke();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    c.beginPath();
    c.arc(cx + Math.cos(a) * r * 1.24, cy + Math.sin(a) * r * 1.24, size * 0.035, 0, Math.PI * 2);
    c.fill();
  }
  c.font = `600 ${Math.round(size * (label.length > 2 ? 0.3 : 0.38))}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.direction = "rtl";
  c.fillText(label, cx, cy + size * 0.02);
  c.restore();
}

/* ---------------------------------- الصفحة ---------------------------------- */

/* أنواع WebCodecs للصوت: مش موجودة في نسخة TypeScript بتاعة المشروع، فبناخدها من المتصفح بنفسنا */
type AudioEncoderConfig = { codec: string; sampleRate: number; numberOfChannels: number; bitrate?: number };
type AudioChunk = Parameters<Muxer<ArrayBufferTarget>["addAudioChunk"]>;
interface AudioEncoderLike {
  configure(c: AudioEncoderConfig): void;
  encode(d: { close(): void }): void;
  flush(): Promise<void>;
  close(): void;
}
interface AudioCodecs {
  AudioEncoder?: {
    new (init: { output: (...a: AudioChunk) => void; error: (e: unknown) => void }): AudioEncoderLike;
    isConfigSupported(c: AudioEncoderConfig): Promise<{ supported?: boolean }>;
  };
  AudioData?: new (init: {
    format: "f32-planar";
    sampleRate: number;
    numberOfFrames: number;
    numberOfChannels: number;
    timestamp: number;
    data: Float32Array;
  }) => { close(): void };
}
const audioCodecs = () => globalThis as unknown as AudioCodecs;

/** صلاة من الصلاتين في الريل المقسوم */
interface Take {
  src: ReelSource;
  audio: HTMLAudioElement;
  start: number;
  end: number;
  duration: number;
  cues: Cue[];
  title: string;
  sub: string;
  cover: HTMLImageElement | null;
}
/** دور واحد: صلاة take بتقرأ من t0 لحد t1 (من أول جزءها)، ويبدأ في الريل عند g0 */
interface Turn {
  take: 0 | 1;
  t0: number;
  t1: number;
  w0: number;
  w1: number;
  g0: number;
}

/**
 * الصلاتين بيتبادلوا: الأولى تقرأ جملة، والتانية تكمّل اللي بعدها من صلاتها، وهكذا.
 * الجمل = الكلمات اللي دست عليها في الصلاتين الاتنين (أول مرة يوصلها الشيخ). ولو الشيخ رجع يكرر:
 * keepRepeats = الدور بيكمّل لحد ما الشيخ يعدّي الجملة (والتكرار جواه)، وإلا الدور بيقف أول ما يرجع.
 */
function buildTurns(takes: [{ cues: Cue[]; len: number }, { cues: Cue[]; len: number }], words: Word[], byAyah: boolean, keepRepeats: boolean) {
  const sorted = takes.map((x) => [...x.cues].sort((a, b) => a.t - b.t));
  const fwd = (cs: Cue[]) => {
    const out: number[] = [];
    let last = -1;
    for (const c of cs) if (c.w > last) (out.push(c.w), (last = c.w));
    return out;
  };
  const inB = new Set(fwd(sorted[1]));
  let starts = fwd(sorted[0]).filter((w) => inB.has(w));
  if (byAyah) starts = starts.filter((w) => w === 0 || words[w - 1]?.last);
  const turns: Turn[] = [];
  const ptr = [0, 0];
  let g = 0;
  starts.forEach((w0, k) => {
    const w1 = (starts[k + 1] ?? words.length) - 1;
    for (const take of (k % 2 ? [1, 0] : [0, 1]) as (0 | 1)[]) {
      const cs = sorted[take];
      const ci = cs.findIndex((c) => c.w === w0 && c.t >= ptr[take] - 1e-6);
      if (ci < 0) continue;
      const t0 = cs[ci].t;
      let t1 = takes[take].len;
      let prev = cs[ci].w;
      for (let j = ci + 1; j < cs.length; j++) {
        const c = cs[j];
        if (c.w > w1 || (!keepRepeats && c.w < prev)) {
          t1 = c.t;
          break;
        }
        prev = c.w;
      }
      if (t1 - t0 < 0.3) continue;
      turns.push({ take, t0, t1, w0, w1, g0: g });
      g += t1 - t0 + GAP;
      ptr[take] = t1;
      break;
    }
  });
  return { turns, total: Math.max(0, g - GAP) };
}

const STEPS = ["التلاوة", "الجزء", "الآيات والتوقيت", "الشكل", "الصوت"];

/** الشغل المحفوظ لكل تلاوة على الجهاز */
const SAVE_KEY = "yd-reel-";
/**
 * «جملة جملة» بقايمة شاشات: انت بتكتب الشاشات بالترتيب اللي الشيخ قرأ بيه (حتى لو فيها تكرار)،
 * وكل ضغطة مسافة وانت بتوقّت بتظهر الشاشة اللي عليها الدور. sig = الآيات/الكلام اللي القايمة معمولة عليه
 */
interface Script {
  sig: string;
  list: { from: number; to: number }[];
}
interface Saved {
  top: string;
  title: string;
  sub: string;
  start: number;
  end: number;
  surah: number;
  from: number;
  to: number;
  speech: string;
  cues: Cue[];
  phrase?: boolean;
  /** «جملة جملة»: قايمة الشاشات اللي كتبتها (sig بيتأكد إنها لنفس الآيات) */
  script?: Script | null;
  look?: Partial<Look>;
  fx?: Partial<Fx>;
}

/** إعدادات MP4 (فيديو H.264 وصوت AAC) لو المتصفح بيعرف يعملها بنفسه (WebCodecs)، وإلا null */
async function encodeConfig(sampleRate: number): Promise<{ v: VideoEncoderConfig; au: AudioEncoderConfig } | null> {
  const { AudioEncoder, AudioData } = audioCodecs();
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined" || !AudioEncoder || !AudioData) return null;
  const au: AudioEncoderConfig = { codec: "mp4a.40.2", sampleRate, numberOfChannels: 2, bitrate: 192_000 };
  try {
    if (!(await AudioEncoder.isConfigSupported(au)).supported) return null;
  } catch {
    return null;
  }
  for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42002a"]) {
    const v: VideoEncoderConfig = { codec, width: W, height: H, bitrate: 10_000_000, framerate: FPS, avc: { format: "avc" } };
    try {
      if ((await VideoEncoder.isConfigSupported(v)).supported) return { v, au };
    } catch {
      /* اللي بعده */
    }
  }
  return null;
}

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
  /** السورة = -1: كلام عادي (خطبة أو درس) بيتكتب هنا، كل جملة في سطر */
  const [speech, setSpeech] = useState("");
  const plain = surah === -1;
  const [timings, setTimings] = useState<{ ayah: number; start: number; end: number }[]>([]);
  const [cues, setCues] = useState<Cue[]>([]);
  const [syncing, setSyncing] = useState(false);

  const [status, setStatus] = useState<"idle" | "loading" | "recording" | "rendering" | "done">("idle");
  const busy = status === "loading" || status === "recording" || status === "rendering";
  /** نسبة تجهيز الفيديو بعد ما الصوت يتسجّل */
  const [progress, setProgress] = useState(0);
  /** التوقيت: سرعة التشغيل وانت بتدوس، وتعويض التأخير بين ما تسمع الكلمة وصباعك يدوس */
  const [rate, setRate] = useState(1);
  /** طريقة الكتابة، والخلفية لو رفعت صورة أو فيديو */
  // «جملة جملة» بس: «كلمة كلمة» اتشالت (الريلز القديمة اللي اتعملت بيها بتفتح «جملة جملة»، ووقّتها تاني لو احتاجت)
  const phrase: boolean = true;
  const [script, setScript] = useState<Script | null>(null);
  /** وانت بتكتب شاشة: أول كلمة اخترتها (لحد ما تختار آخر كلمة) */
  const [pickStart, setPickStart] = useState<number | null>(null);
  /** الخطوة اللي انت فيها، والمعاينة ظاهرة جنبها في كل الخطوات */
  const [step, setStep] = useState(1);
  /** مكان المعاينة في الريل (ثواني من أوله) */
  const [previewT, setPreviewT] = useState(0);
  const [look, setLook] = useState<Look>(LOOK);
  /** الآيات المختارة دلوقتي: في الريل المقسوم الصلاة التانية بتاخدهم زي ما هم */
  const sharedRef = useRef({ surah: 0, from: 1, to: 1 });
  sharedRef.current = { surah, from, to };
  const [bgInfo, setBgInfo] = useState<{ name: string; video: boolean; dur: number; cropped?: boolean } | null>(null);
  const [bgFrom, setBgFrom] = useState(0);
  /** ملف صوت أو فيديو من جهازك بدل تلاوة من الموقع */
  const [localFile, setLocalFile] = useState<File | null>(null);
  /** روابط الملفات اللي اترفعت: بتتمسح لما تقفل الأداة بس، عشان ريل الصلاتين ممكن يكون فيه ملفين شغالين مع بعض */
  const localUrls = useRef<string[]>([]);
  useEffect(() => () => localUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  /** الفيديو اللي رفعته هو نفسه الخلفية: بيمشي مع الصوت (بيبدأ من نفس نقطة البداية) */
  const [bgLinked, setBgLinked] = useState(false);
  const backdrop = useRef<Backdrop | null>(null);
  /** الريل المقسوم: التاب، والصلاة اللي بتعدّلها دلوقتي، والصلاة التانية محفوظة هنا */
  const [tab, setTab] = useState<"one" | "two">("one");
  const tabRef = useRef<"one" | "two">("one");
  tabRef.current = tab;
  const [slot, setSlot] = useState<0 | 1>(0);
  const other = useRef<Take | null>(null);
  const [otherVer, setOtherVer] = useState(0);
  const [byAyah, setByAyah] = useState(false);
  const [keepRepeats, setKeepRepeats] = useState(true);
  /** تشغيل الريل المقسوم دور دور. manual = التسجيل هو اللي ماسك التشغيل */
  const splitPlay = useRef<{ k: number; phase: "idle" | "play" | "gap"; manual: boolean; gapAt: number; T: number }>({ k: 0, phase: "idle", manual: false, gapAt: 0, T: 0 });
  const halves = useRef<({ painter: Painter; canvas: HTMLCanvasElement; cover: HTMLImageElement | null; bd: Backdrop | null } | null)[]>([null, null]);
  const fontsRef = useRef<Fonts | null>(null);
  const coverImg = useRef<HTMLImageElement | null>(null);
  const bgUrl = useRef<string | null>(null);
  const [lag, setLag] = useState(0.15);
  const [result, setResult] = useState<{ url: string; name: string; mp4: boolean } | null>(null);
  const [error, setError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const graph = useRef<{ ctx: AudioContext; gain: GainNode; analyser: AnalyserNode; fx: FxChain } | null>(null);
  const [fx, setFx] = useState<Fx>(FX);
  const fxRef = useRef(fx);
  fxRef.current = fx;
  // المؤثرات بتتطبّق على طول، فبتسمعها في المعاينة وبتتسجّل زي ما هي
  useEffect(() => {
    if (graph.current) applyFx(graph.current.fx, fx);
  }, [fx]);
  const painter = useRef<Painter | null>(null);
  const bars = useRef<number[]>(Array(44).fill(0.1));
  const scene = useRef<Scene>({ top: "", more: "", title: "", sub: "", dur: 60, cues: [], words: [], plain: false, phrase: false, look: LOOK, screens: [], bars: bars.current, level: 0 });
  const recording = useRef(false);
  /** وقت تسجيل الصوت: كل فريم بنحفظ شكل الموجة عشان الفيديو يترسم بيها بعدين */
  const capture = useRef<{ on: boolean; snaps: { t: number; bars: number[]; level: number }[]; el?: HTMLAudioElement; origin?: number }>({ on: false, snaps: [] });
  /** وقت تجهيز الفيديو: الحلقة العادية بتسيب اللوحة للتجهيز */
  const rendering = useRef(false);
  /** آخر شغل محفوظ لكل تلاوة، عشان النهاية متترجعش لدقيقة لما الصوت يحمّل */
  const restored = useRef(false);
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

  /** قايمة الشاشات بتتربط بالآيات (أو الكلام) اللي اتعملت عليها: لو غيّرتها، القايمة بتتشال */
  const splitSig = plain ? `p:${speech.length}:${speech.slice(0, 60)}` : `${surah}:${from}-${to}`;
  /** كل كلمات الآيات المختارة ورا بعض (أو الكلام المكتوب: كل سطر بيتعامل زي آية) */
  const words = useMemo(() => {
    return baseWords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayat, from, to, plain, speech]);
  const screensList = phrase && script?.sig === splitSig ? script.list : [];
  function baseWords() {
    const out: Word[] = [];
    if (plain) {
      speech
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .forEach((l, n) => {
          const ws = l.split(/\s+/).filter(Boolean);
          ws.forEach((text, i) => out.push({ ayah: n + 1, text, last: i === ws.length - 1 }));
        });
      return out;
    }
    for (const a of ayat) {
      if (a.n < from || a.n > to) continue;
      const ws: Word[] = [];
      for (const tok of a.text.split(/\s+/).filter(Boolean)) {
        if (tok === "\u06DE") continue; // ۞ علامة الربع: مش كلمة
        const prev = ws[ws.length - 1];
        if (WAQF.test(tok) && prev) {
          prev.text += " " + tok;
          prev.stop = true;
        } else ws.push({ ayah: a.n, text: tok, last: false });
      }
      if (ws.length) ws[ws.length - 1].last = true;
      out.push(...ws);
    }
    return out;
  }
  /** الكلام من كلمة لكلمة: هيطلع كام صفحة على الريل (عشان ننبّه لو أطول من سطرين) */
  function pagesOf(a: number, b: number) {
    const p = painter.current;
    if (!p) return 1;
    const tokens = words.slice(a, b + 1).map((w) => ({ w: w.text, mark: w.last && !plain ? ar(w.ayah) : undefined }));
    return p.phrasePages(tokens, look.text, plain);
  }
  /** قبل التوقيت: أول دوسة = أول كلمة في الشاشة، والتانية = آخر كلمة، والشاشة بتتضاف لآخر القايمة */
  function pickWord(i: number) {
    if (pickStart === null) {
      setPickStart(i);
      return;
    }
    const seg = { from: Math.min(pickStart, i), to: Math.max(pickStart, i) };
    setScript({ sig: splitSig, list: [...screensList, seg] });
    setPickStart(null);
  }
  const editScript = (list: { from: number; to: number }[]) => setScript(list.length ? { sig: splitSig, list } : null);
  /** القايمة من علامات الوقف: كل جملة (لحد الوقف أو آخر الآية) شاشة */
  function scriptFromWaqf() {
    const list: { from: number; to: number }[] = [];
    let a = 0;
    words.forEach((w, i) => {
      if (w.stop || w.last) {
        list.push({ from: a, to: i });
        a = i + 1;
      }
    });
    editScript(list);
  }

  const len = Math.max(1, end - start);

  // كل اللي بيترسم بيتقري من هنا في كل فريم
  useEffect(() => {
    const more =
      src && (src.category === "fard" || src.category === "taraweeh")
        ? "الصلاة كاملة على "
        : src?.category === "lectures"
          ? "المقطع كامل على "
          : "التلاوة كاملة على ";
    scene.current = { ...scene.current, top, more, title, sub, dur: len, cues, words, plain, phrase, look, screens: buildScreens(cues, words, len, phrase) };
  }, [src, top, title, sub, len, cues, words, plain, phrase, look]);

  // الشغل بيتحفظ على الجهاز أول بأول
  useEffect(() => {
    if (!src) return;
    const t = setTimeout(() => {
      try {
        const v: Saved = { top, title, sub, start, end, surah, from, to, speech, cues, phrase, script, look, fx };
        localStorage.setItem(SAVE_KEY + src.id, JSON.stringify(v));
      } catch {
        /* تجاهل */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [src, top, title, sub, start, end, surah, from, to, speech, cues, phrase, script, look, fx]);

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
      fontsRef.current = fonts;
      const p = new Painter(ctx, fonts);
      p.setLogo(await loadImage("/images/logo.png"));
      p.setCover(null);
      p.setBackdrop(backdrop.current);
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
      if (rendering.current) return;
      if (!recording.current && ts - last < 1000 / FPS) return;
      last = ts;
      const a = audioRef.current;
      const g = graph.current;
      const t = a ? a.currentTime - start : 0;
      const b = bars.current;
      const C = tabRef.current === "two" ? split.current : null;
      const otherA = C ? takeAudio(1 - slotRef.current) : null;
      // فيديو الخلفية ماشي مع التلاوة
      const bd = backdrop.current;
      if (bd && bd.el instanceof HTMLVideoElement && bd.el.readyState >= 1) {
        const v = bd.el;
        const want = videoAt(v, bd.from, Math.max(0, t));
        const on = !!a && !a.paused;
        if (on && v.paused) v.play().catch(() => {});
        if (!on && !v.paused) v.pause();
        if (Math.abs(v.currentTime - want) > (on ? 0.4 : 0.05)) v.currentTime = want;
      }
      if (g && ((a && !a.paused) || (otherA && !otherA.paused))) {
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
        const ce = capture.current.el ?? a;
        if (capture.current.on && ce) capture.current.snaps.push({ t: ce.currentTime - (capture.current.origin ?? start), bars: b.slice(), level: scene.current.level });
      } else {
        for (let i = 0; i < b.length; i++) b[i] = b[i] * 0.9 + 0.08 * 0.1;
        scene.current.level *= 0.9;
      }
      if (C && C.turns.length) splitFns.current.draw(splitFns.current.time(ts));
      else painter.current?.draw(Math.max(0, t), scene.current);
      // الصفحة كلها بتتحدّث 4 مرات في الثانية بس (مش مع كل فريم): ده كان أكبر سبب في تقطيع الفيديو
      if (ts - lastUi > 250) {
        lastUi = ts;
        if (a) setNow(a.currentTime);
        setPreviewT(C && C.turns.length ? splitPlay.current.T : a ? a.currentTime - start : 0);
      }
      // الصوت بيعلى في أول الريل ويوطى في آخره، على حسب مكان التشغيل (مش الساعة)، فلو التحميل وقّف مبيتلخبطش
      // الصوت بيعلى ويوطى قبل المؤثرات (فالصدى بيكمّل طبيعي بعده)، في المعاينة والتسجيل زي بعض
      if (g && a && tabRef.current === "one" && !a.paused && (recording.current || segPlay.current || (capture.current.on && capture.current.el === a))) {
        const tt = a.currentTime - start;
        const lk = scene.current.look;
        const want = Math.max(0, Math.min(1, lk.audioIn > 0 ? tt / lk.audioIn : 1, lk.audioOut > 0 ? (end - start - tt) / lk.audioOut : 1));
        g.gain.gain.setTargetAtTime(want, g.ctx.currentTime, 0.015);
      } else if (g && g.gain.gain.value !== 1 && (!a || a.paused) && !capture.current.on) {
        g.gain.gain.setTargetAtTime(1, g.ctx.currentTime, 0.05);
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

  const slotRef = useRef<0 | 1>(0);
  slotRef.current = slot;
  /** الصلاة n: لو هي اللي بتعدّلها دلوقتي من المحرر، وإلا من المحفوظة */
  function takeOf(n: number): Take | null {
    if (n === slot) return src && audioRef.current ? { src, audio: audioRef.current, start, end, duration, cues, title, sub, cover: coverImg.current } : null;
    return other.current;
  }
  function takeAudio(n: number) {
    return n === slotRef.current ? audioRef.current : (other.current?.audio ?? null);
  }
  const takeA = takeOf(0);
  const takeB = takeOf(1);
  /** الأدوار: بتتحسب من توقيت الصلاتين */
  const split = useRef<{ turns: Turn[]; total: number; takes: [Take, Take] } | null>(null);
  const splitInfo = useMemo(() => {
    if (!takeA || !takeB) return null;
    const r = buildTurns(
      [
        { cues: takeA.cues, len: takeA.end - takeA.start },
        { cues: takeB.cues, len: takeB.end - takeB.start },
      ],
      words,
      byAyah,
      keepRepeats,
    );
    return { ...r, takes: [takeA, takeB] as [Take, Take] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeA?.src.id, takeB?.src.id, takeA?.cues, takeB?.cues, takeA?.start, takeA?.end, takeB?.start, takeB?.end, takeA?.title, takeB?.title, takeA?.sub, takeB?.sub, words, byAyah, keepRepeats, otherVer]);
  split.current = splitInfo;

  /** مشهد صلاة n (كلامها وتوقيتها، والشكل والآيات مشتركين) */
  function sceneOf(n: number, x: Take): Scene {
    if (n === slot) return scene.current;
    const lenX = x.end - x.start;
    return { ...scene.current, title: x.title, sub: x.sub, cues: x.cues, dur: lenX, screens: buildScreens(x.cues, words, lenX, phrase) };
  }
  const otherScene = useRef<{ key: unknown; scene: Scene } | null>(null);

  /** الثانية اللي الريل المقسوم واقف عندها، والتنقل من دور للتاني لوحده وقت المعاينة */
  function splitTime(ts: number) {
    const S = split.current;
    const P = splitPlay.current;
    if (!S) return 0;
    const turn = S.turns[P.k];
    if (P.phase === "play" && turn) {
      const x = S.takes[turn.take];
      P.T = turn.g0 + Math.max(0, x.audio.currentTime - x.start - turn.t0);
      if (!P.manual && (x.audio.currentTime >= x.start + turn.t1 || x.audio.ended)) {
        x.audio.pause();
        P.phase = "gap";
        P.gapAt = ts;
      }
    } else if (P.phase === "gap" && turn) {
      P.T = turn.g0 + (turn.t1 - turn.t0) + Math.min(GAP, (ts - P.gapAt) / 1000);
      if (!P.manual && ts - P.gapAt >= GAP * 1000) {
        P.k += 1;
        const nx = S.turns[P.k];
        if (nx) {
          const y = S.takes[nx.take];
          P.phase = "play";
          y.audio.currentTime = y.start + nx.t0;
          y.audio.play().catch(() => {});
        } else P.phase = "idle";
      }
    } else {
      // بتسمع أو بتوقّت صلاة لوحدها: الشاشة ماشية معاها
      const a = audioRef.current;
      if (a && !a.paused) {
        const lt = a.currentTime - start;
        const k = S.turns.findIndex((u) => u.take === slot && lt >= u.t0 && lt < u.t1);
        if (k >= 0) P.T = S.turns[k].g0 + (lt - S.turns[k].t0);
      }
    }
    return P.T;
  }

  /** بيرسم الريل المقسوم عند الثانية T: الصلاة الأولى فوق والتانية تحت، واللي عليها الدور منوّرة */
  function drawSplit(T: number) {
    const S = split.current;
    const main = painter.current;
    const fonts = fontsRef.current;
    if (!S || !main || !fonts) return;
    let k = S.turns.length - 1;
    for (let i = 0; i < S.turns.length; i++) if (S.turns[i].g0 <= T) k = i;
    if (T < (S.turns[0]?.g0 ?? 0)) k = 0;
    const cur = S.turns[k];
    const live = scene.current;
    for (const n of [0, 1] as const) {
      const x = S.takes[n];
      let h = halves.current[n];
      if (!h) {
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = HALF_H;
        h = { painter: new Painter(canvas.getContext("2d")!, fonts), canvas, cover: null, bd: null };
        halves.current[n] = h;
      }
      if (h.cover !== x.cover) {
        h.cover = x.cover;
        h.painter.setCover(x.cover);
      }
      if (h.bd !== backdrop.current) {
        h.bd = backdrop.current;
        h.painter.setBackdrop(backdrop.current);
      }
      // الدور الحالي: وقتها جوه صلاتها. واللي مش عليها الدور: واقفة عند آخر دور ليها
      const active = !!cur && cur.take === n && T < cur.g0 + (cur.t1 - cur.t0);
      let lt = 0;
      if (active) lt = cur.t0 + (T - cur.g0);
      else for (const u of S.turns) if (u.take === n && u.g0 <= T) lt = u.t1;
      let sc: Scene;
      if (n === slot) sc = live;
      else {
        const key = [x.cues, x.title, x.sub, words, phrase, live.look, live.plain];
        const c = otherScene.current;
        const same = !!c && Array.isArray(c.key) && c.key.length === key.length && key.every((v, i) => (c.key as unknown[])[i] === v);
        if (!same) otherScene.current = { key, scene: sceneOf(n, x) };
        sc = otherScene.current!.scene;
      }
      h.painter.drawHalf(lt, { ...sc, bars: live.bars, level: live.level }, active);
    }
    main.composeCompare(halves.current[0]!.canvas, halves.current[1]!.canvas, T, S.total);
  }

  // الحلقة بتنادي آخر نسخة من الدالتين دول
  const splitFns = useRef({ draw: drawSplit, time: splitTime });
  splitFns.current = { draw: drawSplit, time: splitTime };

  /** التنقل بين الصلاتين في التاب التاني: اللي كنت بتعدّلها بتتحفظ، والتانية بتتفتح في المحرر */
  function switchSlot(n: 0 | 1) {
    if (n === slot) return;
    audioRef.current?.pause();
    other.current?.audio.pause();
    setSyncing(false);
    const cur = src && audioRef.current ? { src, audio: audioRef.current, start, end, duration, cues, title, sub, cover: coverImg.current } : null;
    const nxt = other.current;
    other.current = cur;
    if (nxt) {
      setSrc(nxt.src);
      audioRef.current = nxt.audio;
      setStart(nxt.start);
      setEnd(nxt.end);
      setDuration(nxt.duration);
      setCues(nxt.cues);
      setTitle(nxt.title);
      setSub(nxt.sub);
      coverImg.current = nxt.cover;
      painter.current?.setCover(nxt.cover);
    } else {
      setSrc(null);
      audioRef.current = null;
      setCues([]);
    }
    setResult(null);
    setSlot(n);
    setOtherVer((v) => v + 1);
  }

  /** معاينة الريل المقسوم من الأول */
  async function playSplit(at = 0) {
    const S = split.current;
    if (!S || !S.turns.length) return;
    await graph.current?.ctx.resume();
    S.takes.forEach((x) => x.audio.pause());
    segPlay.current = false;
    let k = 0;
    for (let i = 0; i < S.turns.length; i++) if (S.turns[i].g0 <= at) k = i;
    const u = S.turns[k];
    const x = S.takes[u.take];
    const into = Math.max(0, Math.min(at - u.g0, u.t1 - u.t0 - 0.05));
    splitPlay.current = { k, phase: "play", manual: false, gapAt: 0, T: u.g0 + into };
    x.audio.currentTime = x.start + u.t0 + into;
    await x.audio.play().catch(() => {});
  }

  /** شريط المعاينة: تروح لأي ثانية في الريل وتظبط الشكل عندها، أو تشغّل من مكانك */
  const isSplit = tab === "two" && !!splitInfo?.turns.length;
  const pvLen = isSplit ? splitInfo!.total : len;
  function anyPlaying() {
    return (!!audioRef.current && !audioRef.current.paused) || (!!other.current && !other.current.audio.paused);
  }
  function pauseAll() {
    audioRef.current?.pause();
    other.current?.audio.pause();
    splitPlay.current.phase = "idle";
  }
  function seekPreview(v: number) {
    if (isSplit) {
      pauseAll();
      splitPlay.current = { k: 0, phase: "idle", manual: false, gapAt: 0, T: v };
    } else if (audioRef.current) {
      audioRef.current.currentTime = start + v;
    }
    setPreviewT(v);
  }
  function togglePreview() {
    if (anyPlaying()) return pauseAll();
    if (isSplit) playSplit(previewT >= pvLen - 0.2 ? 0 : previewT);
    else playFrom(start + (previewT >= len - 0.2 ? 0 : previewT));
  }

  /** ملف من جهازك: بيتعامل زي تلاوة من غير غلاف ولا سور (تختار الآيات أو الكلام في خطوة ٣) */
  function pickLocal(f: File | null) {
    if (!f) return;
    const url = URL.createObjectURL(f);
    localUrls.current.push(url);
    setLocalFile(f);
    setBgLinked(false);
    pick({ id: `local:${f.name}:${f.size}`, category: "local", title: f.name.replace(/\.[^.]+$/, ""), sub: "", audio: url, cover: null, surahs: [], added: "" });
  }
  /** نفس الفيديو اللي رفعته يبقى خلفية الريل */
  async function useLocalVideoAsBg() {
    if (!localFile) return;
    await pickBackdrop(localFile);
    setBgLinked(true);
  }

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
    // الريل المقسوم: الصلاة التانية بنفس الآيات والشكل، فمبنغيّرهمش
    const keepShared = tabRef.current === "two" && !!other.current;
    const sh = sharedRef.current;
    if (!keepShared) {
      const first = s.surahs[0] ?? 0;
      setSurah(first);
      setSpeech("");
      setFrom(1);
      setTo(1);
    }
    // لو كنت شغال على التلاوة دي قبل كده: الجزء والآيات والتوقيت بيرجعوا زي ما سيبتهم
    restored.current = false;
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY + s.id) || "null") as Saved | null;
      if (saved && saved.end > saved.start && keepShared) {
        if (saved.surah === sh.surah && saved.from === sh.from && saved.to === sh.to) {
          restored.current = true;
          setTitle(saved.title);
          setSub(saved.sub);
          setStart(saved.start);
          setEnd(saved.end);
          setCues(saved.cues);
        }
      } else if (saved && saved.end > saved.start) {
        restored.current = true;
        setTop(saved.top);
        setTitle(saved.title);
        setSub(saved.sub);
        setStart(saved.start);
        setEnd(saved.end);
        setSurah(saved.surah);
        setFrom(saved.from);
        setTo(saved.to);
        setSpeech(saved.speech);
        setCues(saved.cues);
        setScript(saved.script ?? null);
        setLook({ ...LOOK, ...saved.look });
        setFx({ ...FX, ...saved.fx });
      }
    } catch {
      /* تجاهل */
    }

    // الصوت لازم يعدّي على AudioContext عشان يتسجّل في الفيديو، وده محتاج إذن CORS من R2
    // (ملف من جهازك مش محتاج: بيتقري من المتصفح نفسه)
    if (s.audio.startsWith("blob:")) setCorsOk(true);
    else try {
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
      setEnd((e) => (restored.current ? Math.min(e, a.duration) : Math.min(60, a.duration)));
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
      // الصوت: التلاوة ← المؤثرات ← الموجة ← السماعات (والتسجيل بياخده بعد المؤثرات)
      const chain = makeFx(ctx);
      gain.connect(chain.input);
      chain.output.connect(analyser);
      analyser.connect(ctx.destination);
      graph.current = { ctx, gain, analyser, fx: chain };
      applyFx(chain, fxRef.current);
      void installDryer(ctx, chain).then(() => applyFx(chain, fxRef.current));
    }
    ctxSource(a);

    const img = (await loadImage(s.cover || FALLBACK_COVER)) ?? (await loadImage(FALLBACK_COVER));
    coverImg.current = img;
    painter.current?.setCover(img);
  }, []);

  function ctxSource(a: HTMLAudioElement) {
    const g = graph.current!;
    const node = g.ctx.createMediaElementSource(a);
    node.connect(g.gain);
  }

  // نص السورة (وتوقيت المصحف لو موجود)
  useEffect(() => {
    if (surah <= 0) {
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
  /** وقت الدوسة: بنرجّعها لورا شوية على قد تأخير صباعك (ولو التشغيل أبطأ، التأخير بيبقى أقل من التلاوة نفسها) */
  const stamp = () => Math.max(0, rel() - lag * (audioRef.current?.playbackRate || 1));
  /** دوسة على كلمة وانت بتوقّت = «الشيخ بدأ يقول الكلمة دي دلوقتي» */
  function tapWord(w: number) {
    if (!syncing) return;
    const t = stamp();
    setCues((list) => [...list.filter((c) => c.t < t - 0.05), { t, w }]);
  }
  /** المسافة: الكلمة اللي بعد آخر دوسة (من غير ما تدوّر عليها) */
  function tapNext() {
    if (!syncing || !words.length) return;
    const t = stamp();
    // قايمة شاشات: الشاشة اللي عليها الدور
    if (screensList.length) {
      setCues((list) => {
        const keep = list.filter((c) => c.t < t - 0.05);
        const last = keep[keep.length - 1];
        const s = last ? (last.s ?? -1) + 1 : 0;
        if (s >= screensList.length) return keep.length === list.length ? list : keep;
        return [...keep, { t, w: screensList[s].from, to: screensList[s].to, s }];
      });
      return;
    }
    setCues((list) => {
      const keep = list.filter((c) => c.t < t - 0.05);
      const last = keep[keep.length - 1];
      return [...keep, { t, w: last ? nextWord(last.w) : 0 }];
    });
  }
  const undoTap = () => setCues((l) => l.slice(0, -1));
  /** Enter: الشيخ رجع يعيد = دوسة تانية على نفس مكان آخر دوسة (أول نفس الجملة في «جملة جملة») */
  function tapRepeat() {
    if (!syncing || !words.length) return;
    const t = stamp();
    setCues((list) => {
      const keep = list.filter((c) => c.t < t - 0.05);
      const last = keep[keep.length - 1];
      if (!last) return [...keep, { t, w: 0 }];
      return [...keep, { t, w: last.w, to: last.to, s: last.s }];
    });
  }
  /** الكلمة اللي بعدها: في «جملة جملة» أول كلمة في الجملة اللي بعدها (بعد علامة وقف أو آخر الآية) */
  function nextWord(w: number) {
    if (!phrase) return Math.min(w + 1, words.length - 1);
    for (let i = w + 1; i < words.length; i++) if (words[i - 1].stop || words[i - 1].last) return i;
    return words.length - 1;
  }

  /** خلفية من عندك: صورة أو فيديو (صوته مش بيتاخد) */
  // الفيديو المربوط: الخلفية بتبدأ من نفس ثانية الصوت، فالصورة بتمشي مع الكلام
  useEffect(() => {
    if (!bgLinked || !backdrop.current) return;
    backdrop.current.from = start;
    setBgFrom(start);
  }, [bgLinked, start]);

  async function pickBackdrop(f: File | null) {
    if (f !== localFile) setBgLinked(false);
    const old = backdrop.current?.el;
    if (old instanceof HTMLVideoElement) old.pause();
    if (bgUrl.current) URL.revokeObjectURL(bgUrl.current);
    bgUrl.current = null;
    backdrop.current = null;
    painter.current?.setBackdrop(null);
    setBgInfo(null);
    if (!f) return;
    const url = URL.createObjectURL(f);
    bgUrl.current = url;
    if (f.type.startsWith("video/")) {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.src = url;
      await new Promise((r) => {
        v.onloadeddata = r;
        v.onerror = r;
      });
      if (!v.videoWidth) {
        setError("الفيديو ده مش بيفتح في المتصفح. جرّب ملف MP4.");
        return;
      }
      const fromS = Math.min(bgFrom, Math.max(0, v.duration - 1));
      setBgFrom(fromS);
      // الحواف السودا اللي جوه الفيديو نفسه بتتقص لوحدها
      const crop = await detectBars(v).catch(() => undefined);
      backdrop.current = { el: v, from: fromS, crop };
      setBgInfo({ name: f.name, video: true, dur: v.duration, cropped: !!crop });
    } else {
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => {});
      if (!img.naturalWidth) {
        setError("الصورة دي مش بتفتح. جرّب JPG أو PNG.");
        return;
      }
      backdrop.current = { el: img, from: 0 };
      setBgInfo({ name: f.name, video: false, dur: 0 });
    }
    painter.current?.setBackdrop(backdrop.current);
  }

  async function syncFrom(t: number) {
    setSyncing(true);
    await playFrom(t);
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }
  function startSync() {
    setCues([]);
    syncFrom(start);
  }
  /** كمّل من دوسة معيّنة: اللي بعدها بيتمسح، والتشغيل بيبدأ قبلها بثانيتين */
  function continueFrom(i: number) {
    const c = cues[i];
    if (!c) return;
    setCues((l) => l.slice(0, i + 1));
    syncFrom(start + Math.max(0, c.t - 2));
  }
  function stopSync() {
    setSyncing(false);
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.playbackRate = 1;
    }
  }

  // الكيبورد وانت بتوقّت: المسافة = الكلمة اللي بعدها، Backspace = شيل آخر دوسة
  useEffect(() => {
    if (!syncing) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) tapNext();
      } else if (e.code === "Backspace") {
        e.preventDefault();
        undoTap();
      } else if (e.code === "Enter" || e.code === "NumpadEnter") {
        e.preventDefault();
        if (!e.repeat) tapRepeat();
      }
    };
    // عشان المسافة متدوسش على آخر زرار اتداس
    const onUp = (e: KeyboardEvent) => e.code === "Space" && (e.target as HTMLElement | null)?.tagName === "BUTTON" && e.preventDefault();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
    };
  });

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

  /* ===== ظبط الكلمات: بعد توقيت الشاشات، كل كلمة جوه شاشتها في وقت نطقها (للتلوين الدهبي بس، مش بيغيّر الشاشات) ===== */
  const timedScreens = useMemo(() => buildScreens(cues, words, len, true), [cues, words, len]);
  /** رقم الدوسة (في cues) بتاعة كل شاشة، بنفس ترتيب buildScreens */
  const screenCue = useMemo(
    () =>
      cues
        .map((c, i) => [c, i] as const)
        .filter(([c]) => c.w >= 0 && c.w < words.length)
        .sort((a, b) => a[0].t - b[0].t)
        .map(([, i]) => i),
    [cues, words.length],
  );
  /** k = الشاشة، j = الكلمة اللي عليها الدور فيها، begin/end = الشاشات اللي بتتظبط دلوقتي */
  type WordSync = { k: number; j: number; begin: number; end: number };
  const [ws, setWs] = useState<WordSync | null>(null);
  /** الكلمة اللي دوست عليها في القايمة عشان تسمعها أو تحرّك وقتها */
  const [selWord, setSelWord] = useState<{ k: number; m: number } | null>(null);
  const wsRef = useRef<WordSync | null>(null);
  const setWsNow = (v: WordSync | null) => ((wsRef.current = v), setWs(v));
  const screenSize = (k: number) => (timedScreens[k] ? timedScreens[k].to - timedScreens[k].from + 1 : 0);
  const setWordTime = (ci: number, m: number, n: number, v: number | null) =>
    setCues((l) =>
      l.map((c, i) => {
        if (i !== ci) return c;
        const wt = Array.from({ length: n }, (_, x) => c.wt?.[x] ?? null);
        wt[m] = v == null ? null : Math.max(0, +v.toFixed(3));
        return { ...c, wt: wt.some((x) => x != null) ? wt : undefined };
      }),
    );

  async function startWords(k: number, only: boolean) {
    if (syncing) stopSync();
    if (!timedScreens[k]) return;
    const end = only ? k : timedScreens.length - 1;
    // الشاشات اللي هتتظبط من جديد: ظبطها القديم بيتمسح
    const redo = new Set(screenCue.slice(k, end + 1));
    setCues((l) => l.map((c, i) => (redo.has(i) && c.wt ? { ...c, wt: undefined } : c)));
    setWsNow({ k, j: 0, begin: k, end });
    await playFrom(start + Math.max(0, timedScreens[k].t - 1.2));
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }
  function stopWords() {
    setWsNow(null);
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.playbackRate = 1;
    }
  }
  /** المسافة: الكلمة اللي عليها الدور بدأت تتنطق دلوقتي، والدور بيروح للي بعدها (ولو الشاشة خلصت، لأول كلمة في اللي بعدها) */
  function wordTap() {
    const cur = wsRef.current;
    if (!cur) return;
    // الصوت لسه بيحمّل أو بيقفز للمكان: الضغطة كانت هتاخد نفس الوقت اللي قبلها، فبنستنى
    const a = audioRef.current;
    if (!a || a.paused || a.seeking || a.readyState < 3) return;
    const ci = screenCue[cur.k];
    const n = screenSize(cur.k);
    if (ci == null || !n) return stopWords();
    setWordTime(ci, cur.j, n, stamp());
    let { k, j } = cur;
    if (++j >= n) (k++, (j = 0));
    if (k > cur.end || k >= timedScreens.length) {
      setWsNow(null);
      // سيب آخر كلمة تكمّل ثانية وبعدين وقّف
      window.setTimeout(() => !wsRef.current && audioRef.current?.pause(), 1200);
      if (audioRef.current) audioRef.current.playbackRate = 1;
      return;
    }
    setWsNow({ ...cur, k, j });
  }
  /** Backspace: ارجع كلمة (وامسح وقتها) */
  function wordUndo() {
    const cur = wsRef.current;
    if (!cur) return;
    let { k, j } = cur;
    if (j > 0) j--;
    else if (k > cur.begin) (k--, (j = screenSize(k) - 1));
    else return;
    const ci = screenCue[k];
    if (ci != null) setWordTime(ci, j, screenSize(k), null);
    setWsNow({ ...cur, k, j });
  }
  // الكيبورد وانت بتظبط الكلمات: المسافة = الكلمة اللي عليها الدور، Backspace = ارجع، Esc = وقّف
  useEffect(() => {
    if (!ws) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) wordTap();
      } else if (e.code === "Backspace") {
        e.preventDefault();
        wordUndo();
      } else if (e.code === "Escape") {
        e.preventDefault();
        stopWords();
      }
    };
    const onUp = (e: KeyboardEvent) => e.code === "Space" && (e.target as HTMLElement | null)?.tagName === "BUTTON" && e.preventDefault();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
    };
  });

  /** نستنى الجزء يتحمّل من النت قبل ما نبدأ (لحد 40 ثانية)، عشان التسجيل ميقفش في النص */
  async function waitLoaded(a: HTMLAudioElement, s0 = start, e0 = end) {
    const loaded = () => {
      for (let i = 0; i < a.buffered.length; i++) if (a.buffered.start(i) <= s0 + 0.2 && a.buffered.end(i) >= Math.min(e0, a.duration) - 0.2) return true;
      return false;
    };
    for (let waited = 0; !loaded() && waited < 40000; waited += 300) await new Promise((r) => setTimeout(r, 300));
  }

  /* تطليع الفيديو */
  async function record() {
    const cfg = await encodeConfig(graph.current?.ctx.sampleRate ?? 48000);
    if (tab === "two") {
      if (!cfg) {
        setError("الريل المقسوم محتاج كروم أو إيدج على الكمبيوتر.");
        return;
      }
      return recordSplit(cfg);
    }
    if (cfg) return recordClean(cfg);
    return recordLive();
  }

  /** بيسجّل صوت جزء واحد وهو شغال (زي recordClean)، ويرجّعه مع شكل الموجة في كل لحظة */
  async function captureSegment(a: HTMLAudioElement, s0: number, e0: number, k: number, fadeIn = 0.3, fadeOut = 0.6) {
    const g = graph.current!;
    a.pause();
    a.playbackRate = 1;
    a.currentTime = s0;
    await new Promise((r) => (a.onseeked = r));
    a.onseeked = null;
    await waitLoaded(a, s0, e0);
    const sr = g.ctx.sampleRate;
    const BLOCK = 2048;
    const chunks: [Float32Array, Float32Array][] = [];
    let t0 = NaN;
    let stalled = false;
    const sp = g.ctx.createScriptProcessor(BLOCK, 2, 2);
    const mute = g.ctx.createGain();
    mute.gain.value = 0;
    g.analyser.connect(sp);
    sp.connect(mute);
    mute.connect(g.ctx.destination);
    sp.onaudioprocess = (e) => {
      if (!capture.current.on || a.paused || stalled) return;
      if (Number.isNaN(t0)) t0 = a.currentTime - s0 - BLOCK / sr;
      const ib = e.inputBuffer;
      chunks.push([new Float32Array(ib.getChannelData(0)), new Float32Array(ib.getChannelData(ib.numberOfChannels > 1 ? 1 : 0))]);
    };
    const onWait = () => (stalled = true);
    const onPlaying = () => (stalled = false);
    a.addEventListener("waiting", onWait);
    a.addEventListener("playing", onPlaying);
    capture.current = { on: true, snaps: [], el: a, origin: s0 };
    splitPlay.current = { k, phase: "play", manual: true, gapAt: 0, T: splitPlay.current.T };
    try {
      await a.play();
      await new Promise<void>((r) => {
        const check = () => (a.currentTime >= e0 || a.ended ? r() : setTimeout(check, 50));
        check();
      });
    } finally {
      a.pause();
      capture.current.on = false;
      a.removeEventListener("waiting", onWait);
      a.removeEventListener("playing", onPlaying);
      sp.onaudioprocess = null;
      g.analyser.disconnect(sp);
      sp.disconnect();
      mute.disconnect();
    }
    const dur = e0 - s0;
    const total = Math.round(dur * sr);
    const pcm = [new Float32Array(total), new Float32Array(total)];
    let pos = Math.round((Number.isNaN(t0) ? 0 : t0) * sr);
    for (const [l, r] of chunks) {
      const from = Math.max(0, -pos);
      const n = Math.min(l.length, total - pos);
      if (n > from) {
        pcm[0].set(l.subarray(from, n), pos + from);
        pcm[1].set(r.subarray(from, n), pos + from);
      }
      pos += l.length;
    }
    for (let i = 0; i < total; i++) {
      const tt = i / sr;
      const f = Math.max(0, Math.min(1, tt / fadeIn, (dur - tt) / fadeOut));
      if (f < 1) {
        pcm[0][i] *= f;
        pcm[1][i] *= f;
      }
    }
    const snaps = capture.current.snaps.filter((x) => x.t >= -0.5).sort((x, y) => x.t - y.t);
    capture.current = { on: false, snaps: [] };
    return { pcm, snaps, total };
  }

  /** الريل المقسوم: كل دور بيتسجّل صوته لوحده، وبعدين الأدوار ورا بعض بسكوت قصير، والشاشة مقسومة نصين */
  async function recordSplit(cfg: { v: VideoEncoderConfig; au: AudioEncoderConfig }) {
    const S = split.current;
    const g = graph.current;
    const canvas = canvasRef.current;
    if (!S || !S.turns.length || !g || !canvas) return;
    setError("");
    setResult(null);
    setSyncing(false);
    setStatus("loading");
    setProgress(0);
    await g.ctx.resume();
    S.takes.forEach((x) => x.audio.pause());
    const parts: Awaited<ReturnType<typeof captureSegment>>[] = [];
    try {
      setStatus("recording");
      for (let k = 0; k < S.turns.length; k++) {
        const u = S.turns[k];
        const x = S.takes[u.take];
        splitPlay.current.T = u.g0;
        parts.push(await captureSegment(x.audio, x.start + u.t0, x.start + u.t1, k, 0.06, 0.12));
      }
    } catch (e) {
      console.error(e);
      setError("الصوت متسجّلش. جرّب تاني.");
      setStatus("idle");
      return;
    }
    const sr = g.ctx.sampleRate;
    const total = Math.round(S.total * sr) + sr;
    const pcm = [new Float32Array(total), new Float32Array(total)];
    S.turns.forEach((u, k) => {
      const at = Math.round(u.g0 * sr);
      const n = Math.min(parts[k].total, total - at);
      pcm[0].set(parts[k].pcm[0].subarray(0, n), at);
      pcm[1].set(parts[k].pcm[1].subarray(0, n), at);
    });
    const used = Math.min(total, Math.round(S.total * sr));

    setStatus("rendering");
    rendering.current = true;
    const sc = scene.current;
    const keep = { bars: sc.bars, level: sc.level };
    const P = splitPlay.current;
    P.manual = true;
    try {
      const muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: { codec: "avc", width: W, height: H, frameRate: FPS },
        audio: { codec: "aac", numberOfChannels: 2, sampleRate: sr },
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
      });
      let failed: unknown = null;
      const ve = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (failed = e) });
      ve.configure(cfg.v);
      const { AudioEncoder, AudioData } = audioCodecs();
      if (!AudioEncoder || !AudioData) throw new Error("no AudioEncoder");
      const ae = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => (failed = e) });
      ae.configure(cfg.au);
      const STEP = 4096;
      for (let i = 0; i < used; i += STEP) {
        const n = Math.min(STEP, used - i);
        const data = new Float32Array(n * 2);
        data.set(pcm[0].subarray(i, i + n), 0);
        data.set(pcm[1].subarray(i, i + n), n);
        const ad = new AudioData({ format: "f32-planar", sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / sr) * 1e6), data });
        ae.encode(ad);
        ad.close();
      }
      const pickSnap = (snaps: { t: number; bars: number[]; level: number }[], t: number) => {
        let k = 0;
        let lo = 0;
        let hi = snaps.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (snaps[mid].t <= t) {
            k = mid;
            lo = mid + 1;
          } else hi = mid - 1;
        }
        return snaps[k];
      };
      const frames = Math.round(S.total * FPS);
      for (let i = 0; i < frames; i++) {
        const T = i / FPS;
        let k = 0;
        for (let j = 0; j < S.turns.length; j++) if (S.turns[j].g0 <= T) k = j;
        const u = S.turns[k];
        const inTurn = T < u.g0 + (u.t1 - u.t0);
        const s = inTurn ? pickSnap(parts[k].snaps, T - u.g0) : undefined;
        if (s) {
          sc.bars = s.bars;
          sc.level = s.level;
        } else sc.level *= 0.85;
        P.T = T;
        drawSplit(T);
        const vf = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
        ve.encode(vf, { keyFrame: i % (FPS * 2) === 0 });
        vf.close();
        while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 5));
        if (failed) throw failed;
        if (i % 10 === 0) {
          setProgress(Math.round((i / frames) * 100));
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      await ve.flush();
      await ae.flush();
      if (failed) throw failed;
      muxer.finalize();
      ve.close();
      ae.close();
      const blob = new Blob([muxer.target.buffer], { type: "video/mp4" });
      setResult({ url: URL.createObjectURL(blob), name: `reel-split-${S.takes[0].src.id}-${S.takes[1].src.id}.mp4`, mp4: true });
      setStatus("done");
    } catch (e) {
      console.error(e);
      setError("حصلت مشكلة وهو بيجهّز الفيديو. جرّب تاني، ولو اتكررت ابعتلي الرسالة اللي في الـ Console.");
      setStatus("idle");
    } finally {
      sc.bars = keep.bars;
      sc.level = keep.level;
      splitPlay.current = { k: 0, phase: "idle", manual: false, gapAt: 0, T: 0 };
      rendering.current = false;
    }
  }

  /**
   * الطريقة الجديدة (كروم وإيدج): الصوت بيتسجّل الأول وهو شغال، وبعدين الفيديو بيترسم فريم فريم ويتحوّل MP4.
   * كل فريم بيترسم في وقته بالظبط، فمفيش تهنيج ولا صورة واقفة في الأول، مهما كان الجهاز مشغول.
   */
  async function recordClean(cfg: { v: VideoEncoderConfig; au: AudioEncoderConfig }) {
    const a = audioRef.current;
    const g = graph.current;
    const canvas = canvasRef.current;
    const p = painter.current;
    if (!a || !g || !canvas || !p) return;
    setError("");
    setResult(null);
    setSyncing(false);
    setStatus("loading");
    setProgress(0);
    await g.ctx.resume();
    a.pause();
    a.playbackRate = 1;
    segPlay.current = false;
    a.currentTime = start;
    await new Promise((r) => (a.onseeked = r));
    a.onseeked = null;
    await waitLoaded(a);

    // ١. الصوت: بيتسجّل زي ما هو من التشغيل، ولو وقف يحمّل بنسيب الحتة دي
    const sr = g.ctx.sampleRate;
    const BLOCK = 2048;
    const chunks: [Float32Array, Float32Array][] = [];
    let t0 = NaN;
    let stalled = false;
    const sp = g.ctx.createScriptProcessor(BLOCK, 2, 2);
    const mute = g.ctx.createGain();
    mute.gain.value = 0;
    g.analyser.connect(sp);
    sp.connect(mute);
    mute.connect(g.ctx.destination);
    // بعد آخر الجزء: الصدى بيكمّل شوية (من غير صوت جديد)، فبنسجّله لحد ما يخلص
    let tailing = false;
    const tail = fxRef.current.reverb ? 0.4 + 1.6 * fxRef.current.reverbAmt : 0;
    sp.onaudioprocess = (e) => {
      if (!capture.current.on || stalled || (a.paused && !tailing)) return;
      // الحتة دي اتقالت قبل ما توصلنا بطولها
      if (Number.isNaN(t0)) t0 = a.currentTime - start - BLOCK / sr;
      const ib = e.inputBuffer;
      chunks.push([new Float32Array(ib.getChannelData(0)), new Float32Array(ib.getChannelData(ib.numberOfChannels > 1 ? 1 : 0))]);
    };
    const onWait = () => (stalled = true);
    const onPlaying = () => (stalled = false);
    a.addEventListener("waiting", onWait);
    a.addEventListener("playing", onPlaying);
    capture.current = { on: true, snaps: [], el: a, origin: start };
    g.gain.gain.cancelScheduledValues(g.ctx.currentTime);
    g.gain.gain.value = look.audioIn > 0 ? 0 : 1;
    setStatus("recording");
    try {
      await a.play();
      await new Promise<void>((r) => {
        const check = () => (a.currentTime >= end || a.ended ? r() : setTimeout(check, 50));
        check();
      });
      a.pause();
      if (tail > 0) {
        tailing = true;
        await new Promise((r) => setTimeout(r, tail * 1000 + 150));
      }
    } finally {
      a.pause();
      tailing = false;
      capture.current.on = false;
      g.gain.gain.cancelScheduledValues(g.ctx.currentTime);
      g.gain.gain.value = 1;
      a.removeEventListener("waiting", onWait);
      a.removeEventListener("playing", onPlaying);
      sp.onaudioprocess = null;
      g.analyser.disconnect(sp);
      sp.disconnect();
      mute.disconnect();
    }

    const full = len + tail;
    const total = Math.round(full * sr);
    const pcm = [new Float32Array(total), new Float32Array(total)];
    let pos = Math.round((Number.isNaN(t0) ? 0 : t0) * sr);
    for (const [l, r] of chunks) {
      const from = Math.max(0, -pos);
      const n = Math.min(l.length, total - pos);
      if (n > from) {
        pcm[0].set(l.subarray(from, n), pos + from);
        pcm[1].set(r.subarray(from, n), pos + from);
      }
      pos += l.length;
    }
    // العلو اتعمل قبل المؤثرات وهو بيتسجّل. هنا بس أطراف ناعمة جدًا (أول وآخر جزء من الثانية) عشان ميبقاش فيه طقّة
    const edge = Math.round(0.02 * sr);
    for (let i = 0; i < edge && i < total; i++) {
      const k = i / edge;
      pcm[0][i] *= k;
      pcm[1][i] *= k;
      pcm[0][total - 1 - i] *= k;
      pcm[1][total - 1 - i] *= k;
    }

    // ٢. الفيديو: فريم فريم
    setStatus("rendering");
    rendering.current = true;
    const sc = scene.current;
    const keep = { bars: sc.bars, level: sc.level, dur: sc.dur };
    // الصورة بتختفي في السواد مع آخر الصدى، مش قبله
    sc.dur = full;
    const snaps = capture.current.snaps.filter((x) => x.t >= -0.5).sort((x, y) => x.t - y.t);
    try {
      const muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: { codec: "avc", width: W, height: H, frameRate: FPS },
        audio: { codec: "aac", numberOfChannels: 2, sampleRate: sr },
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
      });
      let failed: unknown = null;
      const ve = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (failed = e) });
      ve.configure(cfg.v);
      const { AudioEncoder, AudioData } = audioCodecs();
      if (!AudioEncoder || !AudioData) throw new Error("no AudioEncoder");
      const ae = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => (failed = e) });
      ae.configure(cfg.au);

      const STEP = 4096;
      for (let i = 0; i < total; i += STEP) {
        const n = Math.min(STEP, total - i);
        const data = new Float32Array(n * 2);
        data.set(pcm[0].subarray(i, i + n), 0);
        data.set(pcm[1].subarray(i, i + n), n);
        const ad = new AudioData({ format: "f32-planar", sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / sr) * 1e6), data });
        ae.encode(ad);
        ad.close();
      }

      const frames = Math.round(full * FPS);
      let k = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / FPS;
        while (k + 1 < snaps.length && Math.abs(snaps[k + 1].t - t) <= Math.abs(snaps[k].t - t)) k++;
        const s = snaps[k];
        if (s) {
          sc.bars = s.bars;
          sc.level = s.level;
        }
        // فيديو الخلفية: بنروح للفريم بتاعه بالظبط
        const bd = backdrop.current;
        if (bd && bd.el instanceof HTMLVideoElement) {
          const v = bd.el;
          if (!v.paused) v.pause();
          const want = videoAt(v, bd.from, t);
          if (Math.abs(v.currentTime - want) > 0.001) {
            await new Promise<void>((r) => {
              const done = () => (v.removeEventListener("seeked", done), clearTimeout(tm), r());
              const tm = setTimeout(done, 1500);
              v.addEventListener("seeked", done);
              v.currentTime = want;
            });
          }
        }
        p.draw(t, sc);
        const vf = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
        ve.encode(vf, { keyFrame: i % (FPS * 2) === 0 });
        vf.close();
        while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 5));
        if (failed) throw failed;
        if (i % 10 === 0) {
          setProgress(Math.round((i / frames) * 100));
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      await ve.flush();
      await ae.flush();
      if (failed) throw failed;
      muxer.finalize();
      ve.close();
      ae.close();
      const blob = new Blob([muxer.target.buffer], { type: "video/mp4" });
      setResult({ url: URL.createObjectURL(blob), name: `reel-${src?.id ?? "dosari"}.mp4`, mp4: true });
      setStatus("done");
    } catch (e) {
      console.error(e);
      setError("حصلت مشكلة وهو بيجهّز الفيديو. جرّب تاني، ولو اتكررت ابعتلي الرسالة اللي في الـ Console.");
      setStatus("idle");
    } finally {
      sc.bars = keep.bars;
      sc.level = keep.level;
      sc.dur = keep.dur;
      rendering.current = false;
    }
  }

  /** الطريقة القديمة (سفاري والمتصفحات اللي مفيهاش WebCodecs): الفيديو بيتسجّل وهو شغال */
  async function recordLive() {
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
    g.analyser.connect(dest);
    const stream = new MediaStream([...video.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const finished = new Promise<void>((r) => (rec.onstop = () => r()));

    setSyncing(false);
    setStatus("loading");
    a.pause();
    a.playbackRate = 1;
    segPlay.current = false;
    a.currentTime = start;
    await new Promise((r) => (a.onseeked = r));
    a.onseeked = null;
    await waitLoaded(a);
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
    g.analyser.disconnect(dest);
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
        {/* نوع الريل */}
        <div className="flex flex-wrap gap-2" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "one"} className={chip(tab === "one")} onClick={() => setTab("one")}>
            ريل واحد
          </button>
          <button type="button" role="tab" aria-selected={tab === "two"} className={chip(tab === "two")} onClick={() => setTab("two")}>
            ريلين مقسمين
          </button>
        </div>
        {tab === "two" && (
          <section className={`${card} flex flex-col gap-3 p-5`}>
            <p className="text-sm leading-7 text-muted">
              الشيخ قرأ نفس الآيات في صلاتين: الشاشة بتتقسم نصين، والصلاتين بيتبادلوا. واحدة تقرأ جملة، والتانية تكمّل اللي بعدها، والنص اللي مش عليه الدور بيقف ويعتّم.
              اعمل كل صلاة من هنا (التلاوة والجزء والتوقيت)، والآيات والشكل واحد للاتنين. في التوقيت دوس في أول كل جملة في الصلاتين.
            </p>
            <div className="flex flex-wrap gap-2">
              {([0, 1] as const).map((n) => {
                const x = n === 0 ? takeA : takeB;
                return (
                  <button key={n} type="button" className={chip(slot === n)} onClick={() => switchSlot(n)} disabled={busy}>
                    {n === 0 ? "الصلاة الأولى (فوق)" : "الصلاة التانية (تحت)"}
                    {x ? ` · ${x.title}` : " · لسه"}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>التبديل كل:</span>
              <button type="button" className={chip(!byAyah)} onClick={() => setByAyah(false)}>
                جملة
              </button>
              <button type="button" className={chip(byAyah)} onClick={() => setByAyah(true)}>
                آية
              </button>
            </div>
            <label className="flex items-start gap-2 text-sm leading-6">
              <input type="checkbox" className="mt-1.5" checked={keepRepeats} onChange={(e) => setKeepRepeats(e.target.checked)} />
              <span>
                لو الشيخ رجع يكرر، سيبه يكمّل تكراره في دوره
                <span className="block text-xs text-muted">لو قفلتها، الدور بيقف أول ما يرجع يكرر، والصلاة التانية تكمّل.</span>
              </span>
            </label>
            {splitInfo && splitInfo.turns.length > 0 && (
              <div className="flex flex-col gap-1 text-sm">
                <b>الأدوار ({ar(splitInfo.turns.length)}) · طول الريل {fmt(splitInfo.total)}</b>
                {splitInfo.turns.map((u, i) => (
                  <span key={i} className="text-muted">
                    {ar(i + 1)}. {u.take === 0 ? "الأولى" : "التانية"}: «{words[u.w0]?.text.split(" ")[0]}…» ({fmt(u.t1 - u.t0)})
                  </span>
                ))}
              </div>
            )}
            {takeA && takeB && splitInfo && !splitInfo.turns.length && (
              <p className="text-sm text-[#F0A49E]">
                مفيش أدوار لسه: لازم الصلاتين يكون فيهم دوسات على نفس الكلمات (أول كل جملة). وقّت الاتنين بـ«جملة جملة» والمسافة.
              </p>
            )}
          </section>
        )}
        {/* الخطوات */}
        <nav aria-label="خطوات الريل" className="flex flex-wrap gap-2">
          {STEPS.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-current={(src ? step : 1) === i + 1 ? "step" : undefined}
              disabled={i > 0 && !src}
              onClick={() => setStep(i + 1)}
              className={`${chip((src ? step : 1) === i + 1)} disabled:opacity-40`}
            >
              {ar(i + 1)}. {label}
            </button>
          ))}
        </nav>

        {/* ١. التلاوة */}
        {(step === 1 || !src) && (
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
          <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-line p-4 text-sm">
            <b>أو ارفع مقطع من جهازك</b>
            <span className="text-xs leading-6 text-muted">
              أي ملف صوت (MP3، M4A، WAV…) أو فيديو (MP4، MOV…). الفيديو بيتاخد منه الصوت، وتقدر تخليه هو نفسه خلفية الريل. الملف مش بيترفع على الموقع، بيفضل في المتصفح بس.
            </span>
            <label className={`${btnSec} cursor-pointer self-start`}>
              اختار ملف
              <input type="file" accept="audio/*,video/*" className="sr-only" onChange={(e) => (pickLocal(e.target.files?.[0] ?? null), (e.target.value = ""))} />
            </label>
            {src?.category === "local" && localFile && (
              <span className="text-xs text-gold-soft">
                شغّال على: {localFile.name}
                {localFile.type.startsWith("video/") && (
                  <>
                    {" · "}
                    {bgLinked ? (
                      <b>الفيديو نفسه هو الخلفية ✓</b>
                    ) : (
                      <button type="button" className="underline" onClick={useLocalVideoAsBg}>
                        خلّي الفيديو ده هو الخلفية
                      </button>
                    )}
                  </>
                )}
              </span>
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
          {src && (
            <div className="flex justify-end pt-1">
              <button type="button" className={btnPri} onClick={() => setStep(2)}>
                التالي
              </button>
            </div>
          )}
        </section>
        )}

        {src && (
          <>
            {step === 2 && (
            <section className={`${card} flex flex-col gap-3 p-5`}>
              <h2 className="text-base font-semibold">٢. حدد الجزء</h2>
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
              <div className="flex justify-between gap-2 pt-1">
                <button type="button" className={btnSec} onClick={() => setStep(1)}>
                  السابق
                </button>
                <button type="button" className={btnPri} onClick={() => setStep(3)}>
                  التالي
                </button>
              </div>
            </section>
            )}
            {step === 3 && (
            <section className={`${card} flex flex-col gap-3 p-5`}>
              <h2 className="text-base font-semibold">٣. الآيات والتوقيت (اختياري)</h2>
              <p className="text-sm text-muted">
                لو سيبتها من غير آيات، الريل بيطلع بالعنوان كبير والموجة. ولو المقطع من خطبة أو درس، اختار «كلام (خطبة أو درس)» واكتب اللي الشيخ بيقوله.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={field}>
                  السورة
                  <select className={input} value={surah} onChange={(e) => (setSurah(Number(e.target.value)), setFrom(1), setTo(1), setCues([]))}>
                    <option value={0}>من غير آيات</option>
                    <option value={-1}>كلام (خطبة أو درس)</option>
                    {SURAH_NAMES.map((n, i) => (
                      <option key={n} value={i + 1}>
                        {ar(i + 1)}. {n}
                      </option>
                    ))}
                  </select>
                </label>
                {!plain && (
                <>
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
                </>
                )}
              </div>

              {plain && (
                <label className={field}>
                  الكلام اللي الشيخ بيقوله في الجزء ده (كل جملة في سطر لوحدها)
                  <textarea
                    className={`${input} min-h-36 leading-8`}
                    value={speech}
                    placeholder={"مثال:\nإن الحمد لله نحمده ونستعينه\nونستغفره ونعوذ بالله من شرور أنفسنا"}
                    onChange={(e) => (setSpeech(e.target.value), setCues([]))}
                  />
                  <span className="text-xs text-muted">كل سطر بيظهر على شاشة لوحده. لو غيّرت الكلام، التوقيت بيتمسح وتعمله من الأول.</span>
                </label>
              )}

              {!!surah && words.length > 0 && (
                <>
                  <div className="flex flex-col gap-2 rounded-2xl border border-line p-4 text-sm leading-7">
                    <b>{plain ? "توقيت الكلام" : "توقيت الآيات"}</b>
                    <span className="text-muted">
                      دوس «ابدأ التوقيت»، واسمع، و<b>دوس على الكلمة لما الشيخ يقولها</b>، أو اضغط <b>المسافة</b> في الكيبورد للكلمة اللي بعدها
                      من غير ما تدوّر عليها (و<b>Backspace</b> يشيل آخر دوسة).
                      {phrase
                        ? screensList.length
                          ? " في «جملة جملة» بقايمة: كل ضغطة مسافة بتظهر الشاشة اللي عليها الدور في القايمة، فاضغطها لما الشيخ يبدأ كل شاشة. Enter بيعيد نفس الشاشة لو نسيتها في القايمة."
                          : " في «جملة جملة» المسافة بتروح لأول الجملة اللي بعدها (بعد ❘)، فاضغطها لما الشيخ يبدأ كل جملة. ولو الشيخ رجع يعيد نفس الجملة، اضغط Enter. ولو بدأ من نص جملة، دوس بالماوس على الكلمة اللي بدأ منها."
                        : " مش لازم كل كلمة:"}
                    </span>
                    <span className="text-muted">
                      الخطوات: <b>١.</b> قسّم الآيات لشاشات في «الشاشات بالترتيب» (دوسة على أول كلمة وآخر كلمة). <b>٢.</b> وقّت الشاشات بالمسافة.{" "}
                      <b>٣.</b> «ظبط الكلمات» تحت: وقّت كل كلمة جوه الشاشة بالمسافة، فالدهبي يمشي مع النطق بالظبط.
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-muted">
                      <label className="flex items-center gap-2">
                        سرعة التشغيل وانت بتوقّت
                        <select className={`${input} w-auto py-1`} value={rate} onChange={(e) => {
                          const v = Number(e.target.value);
                          setRate(v);
                          if (syncing && audioRef.current) audioRef.current.playbackRate = v;
                        }}>
                          <option value={1}>عادي</option>
                          <option value={0.75}>أبطأ شوية (٠٫٧٥)</option>
                          <option value={0.5}>بطيء (٠٫٥)</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-2">
                        تعويض تأخير الدوسة
                        <select className={`${input} w-auto py-1`} value={lag} onChange={(e) => setLag(Number(e.target.value))}>
                          <option value={0}>من غير</option>
                          <option value={0.1}>٠٫١ ثانية</option>
                          <option value={0.15}>٠٫١٥ ثانية</option>
                          <option value={0.25}>٠٫٢٥ ثانية</option>
                        </select>
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={btnPri} onClick={startSync}>
                        {cues.length ? "ابدأ التوقيت من الأول" : "ابدأ التوقيت"}
                      </button>
                      {syncing && (
                        <button type="button" className={btnSec} onClick={stopSync}>
                          خلصت
                        </button>
                      )}
                      {!syncing && cues.length > 0 && (
                        <button type="button" className={btnSec} onClick={() => continueFrom(cues.length - 1)}>
                          كمّل من آخر دوسة
                        </button>
                      )}
                      {src.category === "mushaf" && timings.length > 0 && (
                        <button type="button" className={btnSec} onClick={autoTimings}>
                          توقيت تلقائي (المصحف)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className={`rounded-2xl bg-ink p-4 ${plain ? "text-xl font-semibold leading-[2.2]" : "font-quran text-2xl leading-[2.4]"} ${syncing ? "ring-2 ring-gold/60" : ""}`}>
                    {words.map((wd, i) => {
                      const last = cues[cues.length - 1];
                      // قبل التوقيت في «جملة جملة»: دوستين (أول كلمة وآخر كلمة) بيضيفوا شاشة للقايمة
                      const building = phrase && !syncing;
                      const picked = pickStart !== null && i === pickStart;
                      return (
                        <span key={i}>
                          <button
                            type="button"
                            disabled={!syncing && !building}
                            onClick={() => (syncing ? tapWord(i) : pickWord(i))}
                            title={building ? (pickStart === null ? "أول كلمة في الشاشة" : "آخر كلمة في الشاشة") : undefined}
                            className={`rounded-lg px-1 transition-colors ${syncing || building ? "hover:bg-gold/25" : ""} ${last && last.w === i ? "bg-gold/30" : ""} ${picked ? "bg-gold text-[#1a1408]" : ""}`}
                          >
                            {wd.text}
                          </button>
                          {wd.last && !plain && <span className="text-gold"> ﴿{ar(wd.ayah)}﴾</span>}
                          {phrase && !screensList.length && wd.stop && !wd.last && <span className="text-gold/50"> ❘</span>}{" "}
                          {wd.last && plain && <br />}
                        </span>
                      );
                    })}
                  </div>

                  {phrase && (
                    <div className="flex flex-col gap-3 rounded-2xl border border-line p-4 text-sm leading-7">
                      <b>الشاشات بالترتيب ({ar(screensList.length)})</b>
                      <span className="text-muted">
                        اكتب الشاشات بالترتيب اللي الشيخ قرأ بيه، <b>حتى لو بيكرر</b>: دوس على <b>أول كلمة</b> في الشاشة وبعدين على <b>آخر كلمة</b> فيها في الآيات فوق،
                        وهتتضاف هنا. وانت بتوقّت، كل ضغطة <b>مسافة</b> بتظهر الشاشة اللي عليها الدور.
                        {pickStart !== null && <b className="text-gold"> اخترت «{words[pickStart]?.text.split(" ")[0]}»: دوس على آخر كلمة في الشاشة.</b>}
                      </span>
                      {screensList.length === 0 && (
                        <span className="text-xs text-muted">من غير قايمة، الآيات بتتقسم على علامات الوقف (❘) لوحدها.</span>
                      )}
                      {screensList.length > 0 && (
                        <ol className="flex flex-col gap-1.5">
                          {screensList.map((sg, k) => {
                            const pages = pagesOf(sg.from, sg.to);
                            const timed = cues.some((c) => c.s === k);
                            const move = (d: number) => {
                              const l = [...screensList];
                              const [x] = l.splice(k, 1);
                              l.splice(k + d, 0, x);
                              editScript(l);
                            };
                            return (
                              <li key={k} className={`flex items-start gap-2 rounded-xl px-3 py-2 ${timed ? "bg-gold/10" : "bg-fg/[.03]"}`}>
                                <span className="w-6 flex-none pt-1 text-xs font-bold text-gold">{ar(k + 1)}</span>
                                <span className={`min-w-0 flex-1 ${plain ? "text-base" : "font-quran text-lg leading-[2]"}`}>
                                  {words
                                    .slice(sg.from, sg.to + 1)
                                    .map((w) => w.text + (w.last && !plain ? ` ﴿${ar(w.ayah)}﴾` : ""))
                                    .join(" ")}
                                  {pages > 1 && (
                                    <span className="ms-2 rounded-full bg-[#F0A49E]/15 px-2 py-0.5 align-middle font-sans text-xs font-semibold text-[#F0A49E]" title="أطول من سطرين: هتتقسم صفحات بالتقدير. قسّمها شاشتين أحسن.">
                                      {ar(pages)} صفحات
                                    </span>
                                  )}
                                </span>
                                <span className="flex flex-none gap-1">
                                  <button type="button" className={chip()} disabled={k === 0} onClick={() => move(-1)} aria-label="لفوق">
                                    ↑
                                  </button>
                                  <button type="button" className={chip()} disabled={k === screensList.length - 1} onClick={() => move(1)} aria-label="لتحت">
                                    ↓
                                  </button>
                                  <button type="button" className={chip()} onClick={() => editScript([...screensList.slice(0, k + 1), sg, ...screensList.slice(k + 1)])} aria-label="كررها" title="كررها تحتها">
                                    ⧉
                                  </button>
                                  <button type="button" className={chip()} onClick={() => editScript(screensList.filter((_, j) => j !== k))} aria-label="امسحها">
                                    ✕
                                  </button>
                                </span>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {pickStart !== null && (
                          <button type="button" className={btnSec} onClick={() => setPickStart(null)}>
                            إلغاء الاختيار
                          </button>
                        )}
                        <button type="button" className={btnSec} onClick={scriptFromWaqf} disabled={syncing}>
                          {screensList.length ? "ابدأ القايمة من علامات الوقف تاني" : "ابدأ القايمة من علامات الوقف"}
                        </button>
                        {screensList.length > 0 && (
                          <button type="button" className={btnSec} onClick={() => editScript([])} disabled={syncing}>
                            امسح القايمة
                          </button>
                        )}
                      </div>
                      {screensList.length > 0 && cues.length > 0 && !syncing && <span className="text-xs text-gold">لو عدّلت القايمة بعد التوقيت، ابدأ التوقيت من الأول عشان الضغطات تمشي على الترتيب الجديد.</span>}
                    </div>
                  )}

                  {cues.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {cues.map((c, i) => {
                        const fresh = buildScreens(cues.slice(0, i + 1), words, len, phrase).length > buildScreens(cues.slice(0, i), words, len, phrase).length;
                        return (
                          <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-fg/[.03] px-3 py-2 text-sm">
                            <button type="button" dir="ltr" className="w-16 tabular-nums text-gold-soft" title="اسمعها" onClick={() => playFrom(start + Math.max(0, c.t - 1))}>
                              {fmt(c.t)}
                            </button>
                            <span className={plain ? "font-semibold" : "font-quran text-lg"}>{words[c.w]?.text}</span>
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
                              {!phrase && i > 0 && (
                                <button
                                  type="button"
                                  className={chip(!!c.brk)}
                                  title="الكلام من الكلمة دي يبدأ على شاشة لوحده"
                                  onClick={() => setCues((l) => l.map((x, j) => (j === i ? { ...x, brk: !x.brk } : x)))}
                                >
                                  {c.brk ? "✓ شاشة جديدة من هنا" : "شاشة جديدة من هنا"}
                                </button>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {timedScreens.length > 0 && !syncing && (
                    <div className={`flex flex-col gap-3 rounded-2xl border p-4 text-sm leading-7 ${ws ? "border-gold/60" : "border-line"}`}>
                      <b>ظبط الكلمات (بعد ما تخلص توقيت الشاشات)</b>
                      <span className="text-muted">
                        دوس «ابدأ ظبط الكلمات»، والشاشات بتشتغل واحدة ورا التانية. كل ما الشيخ <b>يبدأ ينطق كلمة</b> اضغط <b>المسافة</b> (أو زرار «الكلمة دي»)،
                        والكلمة اللي عليها الدور متعلّمة قدامك. <b>Backspace</b> يرجّع كلمة، و<b>Esc</b> يوقّف. الكلمة اللي فيها مد بتاخد وقتها كله لحد الكلمة اللي بعدها.
                        الشاشة اللي متظبطتش بتتلوّن على قد حروفها زي الأول. سرعة التشغيل اللي فوق شغالة هنا كمان.
                        <br />
                        تحت: كل شاشة وكلماتها، وتحت كل كلمة الثانية اللي بتبدأ فيها. <b>دوس على كلمة</b> عشان تسمعها، أو تخلّي تلوينها يبدأ بدري أو متأخر شوية.
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {!ws ? (
                          <button type="button" className={btnPri} onClick={() => startWords(0, false)}>
                            {cues.some((c) => c.wt) ? "ظبط الكلمات من الأول" : "ابدأ ظبط الكلمات"}
                          </button>
                        ) : (
                          <>
                            <button type="button" className={btnPri} onClick={wordTap}>
                              الكلمة دي (المسافة)
                            </button>
                            <button type="button" className={btnSec} onClick={wordUndo}>
                              ارجع كلمة
                            </button>
                            <button type="button" className={btnSec} onClick={stopWords}>
                              وقّف
                            </button>
                          </>
                        )}
                      </div>
                      {ws && timedScreens[ws.k] && (
                        <div className={`rounded-2xl bg-ink p-4 text-center ${plain ? "text-2xl font-semibold leading-[2.2]" : "font-quran text-3xl leading-[2.4]"}`}>
                          <span className="mb-1 block font-sans text-xs text-muted">
                            شاشة {ar(ws.k + 1)} من {ar(timedScreens.length)}
                          </span>
                          {Array.from({ length: screenSize(ws.k) }, (_, m) => {
                            const w = timedScreens[ws.k].from + m;
                            const done = m < ws.j;
                            const now = m === ws.j;
                            return (
                              <span key={m} className={`mx-1 inline-block rounded-lg px-1 ${now ? "bg-gold/25 text-gold ring-2 ring-gold/60" : done ? "text-gold-soft" : "text-text/60"}`}>
                                {words[w]?.text}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      <ol className="flex flex-col gap-1.5">
                        {timedScreens.map((sc, k) => {
                          const ci = screenCue[k];
                          const c = cues[ci];
                          const n = screenSize(k);
                          const timed = !!c?.wt?.some((x) => x != null);
                          return (
                            <li key={k} className={`flex flex-col gap-1.5 rounded-xl px-3 py-2 ${ws?.k === k ? "bg-gold/10" : "bg-fg/[.03]"}`}>
                              <div className="flex flex-wrap items-center gap-2">
                                <button type="button" dir="ltr" className="w-14 tabular-nums text-gold-soft" title="اسمعها" onClick={() => playFrom(start + Math.max(0, sc.t - 0.5))}>
                                  {fmt(sc.t)}
                                </button>
                                <span className={`text-xs ${timed ? "text-gold" : "text-muted"}`}>{timed ? "✓ كلماتها متظبطة" : "لسه متظبطتش (التلوين على قد الحروف)"}</span>
                                <span className="ms-auto flex gap-1">
                                  <button type="button" className={chip()} disabled={!!ws} onClick={() => (setSelWord(null), startWords(k, true))}>
                                    {timed ? "ظبطها تاني" : "ظبط كلماتها"}
                                  </button>
                                  {timed && (
                                    <button type="button" className={chip()} disabled={!!ws} title="امسح أوقات الكلمات، والتلوين يرجع على قد الحروف" onClick={() => (setSelWord(null), setCues((l) => l.map((x, i) => (i === ci ? { ...x, wt: undefined } : x))))}>
                                      امسح ظبطها
                                    </button>
                                  )}
                                </span>
                              </div>
                              {/* الكلمات: دهبي = متظبطة، باهت = على قد الحروف. دوس على كلمة متظبطة عشان تسمعها أو تحرّكها */}
                              <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
                                {Array.from({ length: n }, (_, m) => {
                                  const tm = c?.wt?.[m];
                                  const on = selWord?.k === k && selWord.m === m;
                                  return (
                                    <button
                                      key={m}
                                      type="button"
                                      disabled={tm == null || !!ws}
                                      onClick={() => setSelWord(on ? null : { k, m })}
                                      className={`flex flex-col items-center rounded-lg px-1.5 pb-0.5 ${on ? "bg-gold/20 ring-1 ring-gold/60" : ""} ${tm != null ? "text-gold-soft" : "text-text/45"}`}
                                    >
                                      <span className={plain ? "font-semibold" : "font-quran text-xl leading-[2]"}>{words[sc.from + m]?.text}</span>
                                      <span dir="ltr" className="text-[11px] tabular-nums text-muted">
                                        {tm != null ? fmt(tm) : "—"}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                              {selWord?.k === k && c?.wt?.[selWord.m] != null && (
                                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-ink px-3 py-2 text-xs">
                                  <span>
                                    «<span className={plain ? "font-semibold" : "font-quran text-base"}>{words[sc.from + selWord.m]?.text}</span>» بتبدأ عند{" "}
                                    <b dir="ltr" className="tabular-nums text-gold-soft">{fmt(c.wt[selWord.m]!)}</b>
                                  </span>
                                  <span className="ms-auto flex gap-1">
                                    <button type="button" className={chip()} onClick={() => playFrom(start + Math.max(0, c.wt![selWord.m]! - 0.4))}>
                                      اسمعها
                                    </button>
                                    <button type="button" className={chip()} onClick={() => setWordTime(ci, selWord.m, n, c.wt![selWord.m]! - 0.1)}>
                                      التلوين يبدأ بدري شوية
                                    </button>
                                    <button type="button" className={chip()} onClick={() => setWordTime(ci, selWord.m, n, c.wt![selWord.m]! + 0.1)}>
                                      يبدأ متأخر شوية
                                    </button>
                                  </span>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-between gap-2 pt-1">
                <button type="button" className={btnSec} onClick={() => setStep(2)}>
                  السابق
                </button>
                <button type="button" className={btnPri} onClick={() => setStep(4)}>
                  التالي
                </button>
              </div>
            </section>
            )}
            {step === 4 && (
            <section className={`${card} flex flex-col gap-4 p-5`}>
              <h2 className="text-base font-semibold">٤. الشكل</h2>
              <div className="grid gap-3 sm:grid-cols-2">
              <label className={field}>
                العنوان
                <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className={field}>
                السطر اللي تحته
                <input className={input} value={sub} onChange={(e) => setSub(e.target.value)} />
              </label>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold">الكتابة</span>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={look.fill} onChange={(e) => setLook((l) => ({ ...l, fill: e.target.checked }))} />
                  لوّن الكلمة اللي بتتقري دهبي (من اليمين للشمال، على قد مدتها)
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={look.vfx !== false} onChange={(e) => setLook((l) => ({ ...l, vfx: e.target.checked }))} />
                  حركة وتأثيرات على خلفيتك (زووم بطيء، نور دافي بيتحرك مع الصوت، ذرّات نور، حبيبات خفيفة، وإطار غامق)
                </label>
              </div>
              <div className="flex flex-col gap-3">
                <span className="text-sm font-semibold">أحجام الكلام</span>
                {(
                  [
                    ["text", "الآيات"],
                    ["title", "العنوان"],
                    ["sub", "الوصف"],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-3 text-sm">
                    <span className="w-16 shrink-0">{label}</span>
                    <input
                      type="range"
                      min={0.7}
                      max={1.4}
                      step={0.05}
                      value={look[k]}
                      disabled={k === "sub" && !look.showSub}
                      onChange={(e) => setLook((l) => ({ ...l, [k]: Number(e.target.value) }))}
                      className="flex-1 accent-[#CDAA62]"
                    />
                    <span className="w-12 shrink-0 text-xs tabular-nums text-muted">{ar(Math.round(look[k] * 100))}٪</span>
                  </label>
                ))}
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={look.showSub} onChange={(e) => setLook((l) => ({ ...l, showSub: e.target.checked }))} />
                  اظهر الوصف (السطر الصغير تحت العنوان)
                </label>
                <button type="button" className="self-start text-xs text-muted underline-offset-4 hover:underline" onClick={() => setLook((l) => ({ ...l, text: 1, title: 1, sub: 1, showSub: true }))}>
                  رجّع الأحجام زي الأول
                </button>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold">الخلفية</span>
                <span className="text-xs leading-6 text-muted">
                  من غيرها الريل بيطلع بالغلاف زي دلوقتي. لو رفعت صورة أو فيديو (طولي أحسن)، بيملا الشاشة والكلام بيبقى عليه بظل. صوت الفيديو مش بيتاخد: الصوت دايمًا من التلاوة.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`${btnSec} cursor-pointer`}>
                    {bgInfo ? "غيّر الخلفية" : "ارفع صورة أو فيديو"}
                    <input
                      type="file"
                      accept="image/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        pickBackdrop(e.target.files?.[0] ?? null);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {bgInfo && (
                    <button type="button" className={btnSec} onClick={() => pickBackdrop(null)}>
                      شيل الخلفية
                    </button>
                  )}
                  {bgInfo && (
                    <span className="text-xs text-muted">
                      {bgInfo.name}
                      {bgInfo.cropped && <span className="text-gold-soft"> · اتشالت الحواف السودا اللي في الفيديو</span>}
                    </span>
                  )}
                </div>
                {bgInfo?.video && (
                  <label className={`${field} max-w-xs`}>
                    الفيديو يبدأ من ثانية
                    <input
                      className={input}
                      type="number"
                      min={0}
                      max={Math.max(0, Math.floor(bgInfo.dur - 1))}
                      value={bgFrom}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(Number(e.target.value) || 0, Math.max(0, bgInfo.dur - 1)));
                        setBgFrom(v);
                        if (backdrop.current) backdrop.current.from = v;
                      }}
                    />
                    <span className="text-xs text-muted">لو الفيديو أقصر من الريل، بيلف من النقطة دي تاني.</span>
                  </label>
                )}
              </div>
              <div className="flex justify-between gap-2 pt-1">
                <button type="button" className={btnSec} onClick={() => setStep(3)}>
                  السابق
                </button>
                <button type="button" className={btnPri} onClick={() => setStep(5)}>
                  التالي
                </button>
              </div>
            </section>
            )}
            {step === 5 && (
            <section className={`${card} flex flex-col gap-4 p-5`}>
              <h2 className="text-base font-semibold">٥. الصوت والدخول والخروج</h2>
              <div className="flex flex-col gap-3">
                <span className="text-sm font-semibold">الدخول والخروج</span>
                {(
                  [
                    ["fadeIn", "الصورة بتظهر من السواد", 2],
                    ["fadeOut", "الصورة بتختفي في السواد", 2],
                    ["audioIn", "الصوت بيعلى في الأول", 3],
                    ["audioOut", "الصوت بيوطى في الآخر", 3],
                  ] as const
                ).map(([k, label, max]) => (
                  <label key={k} className="flex items-center gap-3 text-sm">
                    <span className="w-40 shrink-0">{label}</span>
                    <input
                      type="range"
                      min={0}
                      max={max}
                      step={0.1}
                      value={look[k]}
                      onChange={(e) => setLook((l) => ({ ...l, [k]: Number(e.target.value) }))}
                      className="flex-1 accent-[#CDAA62]"
                    />
                    <span className="w-16 shrink-0 text-xs tabular-nums text-muted">{look[k] ? `${ar(+look[k].toFixed(1))} ث` : "من غير"}</span>
                  </label>
                ))}
                <span className="text-xs text-muted">السواد في الأول والآخر في «ريل واحد» بس. والصوت في الاتنين.</span>
              </div>
              <div className="flex flex-col gap-3">
                <span className="text-sm font-semibold">مؤثرات الصوت</span>
                {(
                  [
                    ["dry", "dryAmt", "شيل الصدى (صوت الشيخ بس)", "بيوطّي ذيل الصدى والزنّة اللي بين الكلمات، فيفضل صوت الشيخ ناشف وواضح"],
                    ["reverb", "reverbAmt", "صدى المسجد", "صدى ناعم كأن الصوت في مكان واسع"],
                    ["warm", "warmAmt", "دفا وعمق", "بيزوّد الواطي شوية فالصوت يبقى أدفى"],
                    ["clear", "clearAmt", "وضوح الصوت", "بيشيل الزنّة الواطية ويوضّح الحروف"],
                    ["level", null, "صوت متوازن", "بيقرّب العالي من الواطي، فالريل كله بنفس العلو"],
                  ] as const
                ).map(([k, amt, label, hint]) => (
                  <div key={k} className="flex flex-col gap-1">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={fx[k]} onChange={(e) => setFx((f) => ({ ...f, [k]: e.target.checked }))} />
                      <span>{label}</span>
                      <span className="text-xs text-muted">· {hint}</span>
                    </label>
                    {amt && fx[k] && (
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={fx[amt] ?? 0.7}
                        onChange={(e) => setFx((f) => ({ ...f, [amt]: Number(e.target.value) }))}
                        className="ms-6 accent-[#CDAA62]"
                        aria-label={`قوة ${label}`}
                      />
                    )}
                  </div>
                ))}
                <span className="text-xs text-muted">
                  بتسمع المؤثرات في المعاينة على طول، وبتتسجّل في الفيديو زي ما سامعها. «شيل الصدى» بيشيل الصدى اللي بين الكلمات والجمل،
                  لكن الصدى اللي متسجّل جوه الكلمة نفسها مبيتشالش كله. ومتشغّلوش مع «صدى المسجد» في نفس الوقت.
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1">
                <button type="button" className={btnSec} onClick={() => setStep(4)}>
                  السابق
                </button>
              </div>
            </section>
            )}
          </>
        )}
      </div>

      {/* المعاينة */}
      <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
        <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-[340px] self-center rounded-3xl border border-line bg-ink" />
        {src && (
          <>
            <div className="flex items-center gap-2">
              <button type="button" className={`${btnSec} shrink-0`} onClick={togglePreview} disabled={busy}>
                {playing ? "إيقاف" : "تشغيل"}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, pvLen)}
                step={0.05}
                value={Math.min(pvLen, Math.max(0, previewT))}
                onChange={(e) => seekPreview(Number(e.target.value))}
                disabled={busy}
                aria-label="مكان المعاينة في الريل"
                className="min-w-0 flex-1 accent-[#CDAA62]"
              />
              <span dir="ltr" className="shrink-0 text-xs tabular-nums text-muted">
                {fmt(previewT)} / {fmt(pvLen)}
              </span>
            </div>
            <button type="button" className={btnSec} onClick={() => (isSplit ? playSplit() : playFrom(start))} disabled={busy}>
              معاينة الريل
            </button>
            <button type="button" className={btnPri} onClick={record} disabled={busy || corsOk === false}>
              {status === "loading"
                ? "بيحمّل الصوت…"
                : status === "recording"
                  ? `بيسجّل الصوت… ${fmt(Math.max(0, now - start))} من ${fmt(len)}`
                  : status === "rendering"
                    ? `بيجهّز الفيديو… ${ar(progress)}٪`
                    : "اعمل الفيديو"}
            </button>
            {(status === "recording" || status === "rendering") && (
              <p className="text-xs leading-6 text-muted">خلّي الصفحة دي مفتوحة لحد ما يخلص: الصوت بيتسجّل وهو شغال، وبعدها الفيديو بيتجهّز فريم فريم.</p>
            )}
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
