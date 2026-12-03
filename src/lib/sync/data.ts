import type { Playlist } from "@/lib/usePlaylists";
import type { ProgressEntry } from "@/lib/useProgress";
import { reloadProgress } from "@/lib/useProgress";

/**
 * البيانات اللي بتتزامن بين الأجهزة، وإزاي بتتدمج.
 *
 * الدمج «تلات طرق»: كل جهاز فاكر آخر نسخة اتفق عليها مع الباقيين (base).
 * فلو حاجة موجودة في base واختفت من جهاز، يبقى الجهاز ده مسحها، فبتتمسح من الكل.
 * ولو حاجة مش في base وظهرت على جهاز، يبقى اتضافت، فبتتضاف للكل.
 * كده المسح بيوصل للأجهزة التانية ومبيرجعش تاني، والإضافة من أي جهاز مبتضيعش.
 */

export interface SyncNow {
  /** الجهاز اللي كان بيسمع */
  dev: string;
  id: string;
  t: number;
  d: number;
  at: number;
  rec: ProgressEntry["rec"];
}

export interface SyncData {
  fav: string[];
  lists: Playlist[];
  prog: Record<string, ProgressEntry>;
  khatma: { done: number[]; last?: number; completed?: number };
  wird: { plan: unknown; days: string[]; khatmas: number };
  reading: { last?: number; bookmark?: { surah: number; ayah: number } };
  /** آخر تلاوة اتسمعت على أي جهاز (لـ «كمّل من حيث وقفت») */
  now?: SyncNow | null;
}

const K = {
  fav: "yd-favorites-v1",
  lists: "yd-playlists-v1",
  prog: "yd-progress-v1",
  khatma: "yd-khatma-v1",
  wird: "yd-wird-v2",
  wirdDays: "yd-wird-days-v1",
  wirdKhatmas: "yd-wird-khatmas",
  reading: "yd-reading-v1",
};

/** أحداث التغيير اللي الموقع أصلًا بيبعتها: المزامنة بتسمعها، وبتبعتها بعد ما تكتب عشان الصفحة تتحدّث */
export const CHANGE_EVENTS = ["yd-favorites-change", "yd-playlists-change", "yd-khatma-change", "yd-wird-change", "yd-reading-change", "yd-progress-change"];

function get<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const obj = <T extends object>(v: unknown, fallback: T): T => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : fallback);

export function readLocal(): SyncData {
  const reading = obj<SyncData["reading"]>(get(K.reading, {}), {});
  return {
    fav: arr<string>(get(K.fav, [])).filter((x) => typeof x === "string"),
    lists: arr<Playlist>(get(K.lists, [])).filter((p) => p && typeof p.id === "string" && Array.isArray(p.items)),
    prog: obj<Record<string, ProgressEntry>>(get(K.prog, {}), {}),
    khatma: (() => {
      const k = obj<SyncData["khatma"]>(get(K.khatma, {}), { done: [] });
      return { done: arr<number>(k.done), last: k.last, completed: k.completed };
    })(),
    wird: { plan: get(K.wird, null), days: arr<string>(get(K.wirdDays, [])), khatmas: Number(get(K.wirdKhatmas, 0)) || 0 },
    reading: { last: reading.last, bookmark: reading.bookmark },
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** بيكتب اللي اتغير بس، وبيبعت حدث التغيير بتاعه عشان الصفحة تتحدّث */
export function writeLocal(next: SyncData, prev: SyncData): string[] {
  const changed: string[] = [];
  const put = (key: string, value: unknown, event?: string) => {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
    } catch {
      /* التخزين اتملى أو مش متاح */
    }
    if (event) changed.push(event);
  };
  if (!same(next.fav, prev.fav)) put(K.fav, next.fav, "yd-favorites-change");
  if (!same(next.lists, prev.lists)) put(K.lists, next.lists, "yd-playlists-change");
  if (!same(next.prog, prev.prog)) {
    put(K.prog, next.prog);
    reloadProgress();
  }
  if (!same(next.khatma, prev.khatma)) {
    // باقي حقول الختمة (لو فيه) بتفضل زي ما هي
    put(K.khatma, { ...obj(get(K.khatma, {}), {}), ...next.khatma }, "yd-khatma-change");
  }
  if (!same(next.wird, prev.wird)) {
    put(K.wird, next.wird.plan);
    put(K.wirdDays, next.wird.days);
    put(K.wirdKhatmas, String(next.wird.khatmas), "yd-wird-change");
  }
  if (!same(next.reading, prev.reading)) {
    // حجم الخط ولون الصفحة خاصين بالجهاز: مبيتزامنوش
    put(K.reading, { ...obj(get(K.reading, {}), {}), last: next.reading.last, bookmark: next.reading.bookmark }, "yd-reading-change");
  }
  return changed;
}

// ---------- الدمج ----------

/** مجموعة (زي المفضلة): الترتيب بتاع الجهاز ده، والجديد من الجهاز التاني في الآخر */
function mergeSet<T>(base: T[] | undefined, local: T[], remote: T[], key: (x: T) => string = String): T[] {
  const b = new Set((base ?? []).map(key));
  const l = new Set(local.map(key));
  const r = new Set(remote.map(key));
  const keep = (id: string) => (l.has(id) && r.has(id)) || (l.has(id) && !b.has(id)) || (r.has(id) && !b.has(id));
  const out: T[] = [];
  const seen = new Set<string>();
  for (const x of [...local, ...remote]) {
    const id = key(x);
    if (seen.has(id) || !keep(id)) continue;
    seen.add(id);
    out.push(x);
  }
  return out;
}

function mergeLists(base: Playlist[] | undefined, local: Playlist[], remote: Playlist[]): Playlist[] {
  const B = new Map((base ?? []).map((p) => [p.id, p]));
  const L = new Map(local.map((p) => [p.id, p]));
  const R = new Map(remote.map((p) => [p.id, p]));
  const out: Playlist[] = [];
  for (const id of [...new Set([...L.keys(), ...R.keys()])]) {
    const b = B.get(id);
    const l = L.get(id);
    const r = R.get(id);
    if (l && r) {
      out.push({
        ...l,
        name: b && l.name === b.name ? r.name : l.name,
        items: mergeSet(b?.items, l.items, r.items, (x) => x.id),
      });
    } else if (l) {
      // مش عند التاني: يا إما جديدة هنا، يا إما اتمسحت هناك. لو اتعدّلت هنا بعد كده، التعديل يكسب
      if (!b || !same(l, b)) out.push(l);
    } else if (r) {
      if (!b || !same(r, b)) out.push(r);
    }
  }
  return out;
}

function mergeProgress(base: SyncData["prog"] | undefined, local: SyncData["prog"], remote: SyncData["prog"]): SyncData["prog"] {
  const out: SyncData["prog"] = {};
  for (const id of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const b = base?.[id];
    const l = local[id];
    const r = remote[id];
    if (l && r) out[id] = l.at >= r.at ? l : r;
    // خلّصها أو اتشالت على جهاز: متتشالش لو الجهاز التاني سمعها بعد كده
    else if (l) {
      if (!b || l.at > b.at) out[id] = l;
    } else if (r) {
      if (!b || r.at > b.at) out[id] = r;
    }
  }
  return Object.fromEntries(
    Object.entries(out)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, 40),
  );
}

/** قيمة واحدة: اللي اتغيرت على الجهاز ده تكسب، وإلا بتاعة التاني */
const pick = <T,>(base: T | undefined, local: T, remote: T): T => (base !== undefined && same(local, base) ? remote : local);

export function merge(base: SyncData | null, local: SyncData, remote: SyncData | null): SyncData {
  if (!remote) return local;
  const b = base ?? undefined;
  return {
    fav: mergeSet(b?.fav, local.fav, remote.fav),
    lists: mergeLists(b?.lists, local.lists, remote.lists),
    prog: mergeProgress(b?.prog, local.prog, remote.prog),
    khatma: {
      done: mergeSet(b?.khatma.done, local.khatma.done, remote.khatma.done).sort((x, y) => x - y),
      last: pick(b?.khatma.last, local.khatma.last, remote.khatma.last),
      completed: Math.max(local.khatma.completed ?? 0, remote.khatma.completed ?? 0) || undefined,
    },
    wird: {
      plan: b ? pick(b.wird.plan, local.wird.plan, remote.wird.plan) : local.wird.plan ?? remote.wird.plan,
      days: [...new Set([...local.wird.days, ...remote.wird.days])].sort().slice(-400),
      khatmas: Math.max(local.wird.khatmas, remote.wird.khatmas),
    },
    reading: {
      last: b ? pick(b.reading.last, local.reading.last, remote.reading.last) : local.reading.last ?? remote.reading.last,
      bookmark: b ? pick(b.reading.bookmark, local.reading.bookmark, remote.reading.bookmark) : local.reading.bookmark ?? remote.reading.bookmark,
    },
    now: remote.now ?? null,
  };
}

/** للمقارنة: البيانات من غير «آخر تلاوة» */
export const sameData = (a: SyncData, b: SyncData) => same({ ...a, now: null }, { ...b, now: null });

/** للشاشة بعد الربط: عدد كل حاجة */
export function summarize(d: SyncData) {
  return {
    fav: d.fav.length,
    lists: d.lists.length,
    prog: Object.keys(d.prog).length,
    khatma: d.khatma.done.length,
  };
}

/** بيانات جاية من السيرفر: نتأكد من شكلها قبل ما ندمجها */
export function parseRemote(v: unknown): SyncData | null {
  if (!v || typeof v !== "object") return null;
  const x = v as Partial<SyncData>;
  return {
    fav: arr<string>(x.fav).filter((s) => typeof s === "string"),
    lists: arr<Playlist>(x.lists).filter((p) => p && typeof p.id === "string" && Array.isArray(p.items)),
    prog: obj(x.prog, {}),
    khatma: { done: arr<number>(x.khatma?.done), last: x.khatma?.last, completed: x.khatma?.completed },
    wird: { plan: x.wird?.plan ?? null, days: arr<string>(x.wird?.days), khatmas: Number(x.wird?.khatmas) || 0 },
    reading: { last: x.reading?.last, bookmark: x.reading?.bookmark },
    now: x.now ?? null,
  };
}
