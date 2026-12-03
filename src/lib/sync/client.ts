"use client";

import { CHANGE_EVENTS, merge, parseRemote, readLocal, sameData, writeLocal, type SyncData, type SyncNow } from "./data";

/**
 * المزامنة في المتصفح: بتسمع لأي تغيير (مفضلة، قوايم، ختمة، ...) وبعد ثانيتين بتبعته،
 * وبتسحب آخر نسخة لما الصفحة تفتح أو ترجعلها، وكل دقيقة وهي مفتوحة.
 */

const KEY = "yd-sync-v1";
export const SYNC_EVENT = "yd-sync-change";
export const CONTINUE_EVENT = "yd-sync-continue";

export interface SyncState {
  /** رقم المجموعة (السري). null = الجهاز مش مربوط */
  g: string | null;
  /** رقم الجهاز ده */
  d: string;
  /** آخر نسخة اتفقنا عليها (للدمج) */
  base: SyncData | null;
  v: number;
  lastSync: number;
  /** آخر تلاوة اتسمعت على الجهاز ده */
  mine?: SyncNow | null;
  /** «كمّل» اتقفلت للتلاوة دي */
  dismissed?: number;
}

export interface Device {
  name: string;
  seen: number;
}

function randomId(n = 16): string {
  const a = crypto.getRandomValues(new Uint8Array(n));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function loadState(): SyncState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as SyncState | null;
    if (s && typeof s.d === "string") return s;
  } catch {
    /* تخزين بايظ */
  }
  const fresh: SyncState = { g: null, d: randomId(), base: null, v: 0, lastSync: 0 };
  saveState(fresh);
  return fresh;
}

function saveState(s: SyncState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* التخزين مش متاح */
  }
  window.dispatchEvent(new Event(SYNC_EVENT));
}

const patchState = (p: Partial<SyncState>) => saveState({ ...loadState(), ...p });

/** «كروم على ويندوز»: اسم الجهاز اللي بيظهر في «أجهزتك المربوطة» */
export function deviceName(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? "إيدج"
    : /OPR\//.test(ua)
      ? "أوبرا"
      : /SamsungBrowser/.test(ua)
        ? "متصفح سامسونج"
        : /Firefox\//.test(ua)
          ? "فايرفوكس"
          : /Chrome\//.test(ua)
            ? "كروم"
            : /Safari\//.test(ua)
              ? "سفاري"
              : "متصفح";
  const os = /iPhone/.test(ua)
    ? "آيفون"
    : /iPad/.test(ua)
      ? "آيباد"
      : /Android/.test(ua)
        ? "أندرويد"
        : /Windows/.test(ua)
          ? "ويندوز"
          : /Mac OS X/.test(ua)
            ? "ماك"
            : /Linux/.test(ua)
              ? "لينكس"
              : "";
  return os ? `${browser} على ${os}` : browser;
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json: json as Record<string, unknown> };
}

// ---------- الربط ----------

export async function createPair(): Promise<{ g: string; code: string; expiresAt: number }> {
  const s = loadState();
  // الجهاز لسه مش مربوط: بنرفع بياناته مع الكود، عشان الجهاز التاني يلاقيها أول ما يدخل
  const data = s.g ? undefined : readLocal();
  const { status, json } = await api("/api/sync/pair", { method: "POST", body: JSON.stringify({ g: s.g, d: s.d, n: deviceName(), data }) });
  if (status !== 200) throw new Error(String(json.message ?? "تعذّر إنشاء الكود"));
  return json as unknown as { g: string; code: string; expiresAt: number };
}

export async function pairStatus(code: string, g: string): Promise<{ joined: boolean; expired: boolean }> {
  const { json } = await api(`/api/sync/pair?c=${code}&g=${encodeURIComponent(g)}`);
  return { joined: Boolean(json.joined), expired: Boolean(json.expired) };
}

/** الجهاز اللي عرض الكود: حد دخل، فبقينا مجموعة */
export async function adoptGroup(g: string) {
  const s = loadState();
  if (s.g === g) return syncNow();
  patchState({ g, base: null, v: 0 });
  return syncNow();
}

export async function joinWithCode(code: string): Promise<SyncData | null> {
  const s = loadState();
  const { status, json } = await api("/api/sync/join", { method: "POST", body: JSON.stringify({ c: code, d: s.d, n: deviceName() }) });
  if (status !== 200) throw new Error(String(json.message ?? "تعذّر الربط"));
  // لو كان مربوط بمجموعة تانية: نسيبها (بياناته بتفضل عنده وبتتدمج في الجديدة)
  if (s.g && s.g !== json.g) await leave(false).catch(() => {});
  patchState({ g: String(json.g), base: null, v: 0 });
  return syncNow();
}

export async function leave(clear = true) {
  const s = loadState();
  if (s.g) await api("/api/sync/leave", { method: "POST", body: JSON.stringify({ g: s.g, d: s.d }) }).catch(() => {});
  if (clear) patchState({ g: null, base: null, v: 0, lastSync: 0 });
}

// ---------- المزامنة ----------

let running: Promise<SyncData | null> | null = null;
/** وإحنا بنكتب بيانات جاية من جهاز تاني: أحداث التغيير دي مش تغيير من الزائر */
let applying = false;
let devices: Record<string, Device> = {};
export const getDevices = () => devices;

export function syncNow(): Promise<SyncData | null> {
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

async function run(): Promise<SyncData | null> {
  let s = loadState();
  if (!s.g) return null;
  const q = `g=${encodeURIComponent(s.g)}&d=${encodeURIComponent(s.d)}&n=${encodeURIComponent(deviceName())}`;
  let res = await api(`/api/sync?${q}`);
  for (let attempt = 0; attempt < 4; attempt++) {
    if (res.status === 404) {
      // المجموعة اتمسحت (كل الأجهزة فكّت الربط): الجهاز ده يرجع مش مربوط، وبياناته زي ما هي
      patchState({ g: null, base: null, v: 0 });
      return null;
    }
    if (res.status !== 200 && res.status !== 409) throw new Error(String(res.json.message ?? `sync ${res.status}`));
    devices = (res.json.devices as Record<string, Device>) ?? {};
    const remote = parseRemote(res.json.data);
    const v = Number(res.json.v) || 0;
    s = loadState();
    const local = readLocal();
    const merged = merge(s.base, local, remote);

    // «كمّل من حيث وقفت»: آخر تلاوة على أي جهاز
    const mine = s.mine ?? null;
    const theirs = remote?.now ?? null;
    merged.now = mine && (!theirs || mine.at >= theirs.at) ? mine : theirs;

    if (!sameData(merged, local)) {
      applying = true;
      try {
        for (const ev of writeLocal(merged, local)) window.dispatchEvent(new Event(ev));
      } finally {
        applying = false;
      }
    }

    if (remote && sameData(merged, remote) && (merged.now?.at ?? 0) === (remote.now?.at ?? 0)) {
      patchState({ base: merged, v, lastSync: Date.now() });
      offerContinue(merged.now);
      return merged;
    }
    res = await api("/api/sync", { method: "PUT", body: JSON.stringify({ g: s.g, d: s.d, n: deviceName(), v, data: merged }) });
    if (res.status === 200) {
      patchState({ base: merged, v: Number(res.json.v) || v + 1, lastSync: Date.now() });
      offerContinue(merged.now);
      return merged;
    }
    // ٤٠٩: جهاز تاني كتب في نفس اللحظة. الرد فيه آخر نسخة، فبندمج تاني
  }
  throw new Error("sync: too many conflicts");
}

/** لو آخر تلاوة اتسمعت على جهاز تاني (في آخر ١٢ ساعة)، بنعرض «كمّل من حيث وقفت» */
function offerContinue(now: SyncNow | null | undefined) {
  const s = loadState();
  if (!now || now.dev === s.d || now.at === s.dismissed || Date.now() - now.at > 12 * 3600_000) return;
  if (s.mine && s.mine.at >= now.at) return;
  window.dispatchEvent(new CustomEvent(CONTINUE_EVENT, { detail: now }));
}

export function dismissContinue(at: number) {
  patchState({ dismissed: at });
}

/** آخر تلاوة اتسمعت على الجهاز ده: بيتنادى لما أماكن الوقوف تتغير من المشغّل */
function rememberMine() {
  const prog = readLocal().prog;
  const newest = Object.entries(prog).sort(([, a], [, b]) => b.at - a.at)[0];
  if (!newest) return;
  const [id, e] = newest;
  const s = loadState();
  if (s.mine?.id === id && s.mine.at === e.at) return;
  patchState({ mine: { dev: s.d, id, t: e.t, d: e.d, at: e.at, rec: e.rec } });
}

// ---------- التشغيل ----------

let started = false;
/** بيتنادى مرة واحدة من SyncProvider */
export function startSync(onError: (e: unknown) => void): () => void {
  if (started) return () => {};
  started = true;
  let timer: number | undefined;
  let progTimer: number | undefined;
  const schedule = (delay: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (loadState().g) syncNow().catch(onError);
    }, delay);
  };
  const onChange = (e: Event) => {
    if (applying) return;
    if (e.type === "yd-progress-change") {
      rememberMine();
      // أماكن الوقوف بتتغير كل كام ثانية وهو بيسمع: كفاية نبعتها كل نص دقيقة
      progTimer ??= window.setTimeout(() => {
        progTimer = undefined;
        if (loadState().g) syncNow().catch(onError);
      }, 30_000);
      return;
    }
    schedule(2_000);
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") schedule(300);
  };
  CHANGE_EVENTS.forEach((ev) => window.addEventListener(ev, onChange));
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onVisible);
  const tick = window.setInterval(() => {
    if (document.visibilityState === "visible" && loadState().g) syncNow().catch(onError);
  }, 60_000);
  schedule(500);
  return () => {
    started = false;
    window.clearTimeout(timer);
    window.clearTimeout(progTimer);
    window.clearInterval(tick);
    CHANGE_EVENTS.forEach((ev) => window.removeEventListener(ev, onChange));
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onVisible);
  };
}
