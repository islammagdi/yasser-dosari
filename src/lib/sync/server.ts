import { pipeline, statsEnabled } from "@/lib/stats/redis";

/**
 * مزامنة الأجهزة: كل مجموعة أجهزة مربوطة ليها رقم سري عشوائي (gid)، وبياناتها متخزنة تحته في Redis.
 * مفيش أسماء ولا إيميلات: الرقم السري هو المفتاح الوحيد، واللي معاه الرقم يقدر يقرا ويكتب.
 *
 * المفاتيح:
 * - sync:{gid}:v    رقم النسخة (بيزيد مع كل كتابة، عشان جهازين ميكتبوش فوق بعض)
 * - sync:{gid}:d    البيانات (JSON)
 * - sync:{gid}:dev  الأجهزة: id ← {name, seen}
 * - pair:{code}     كود الربط (٦ أرقام) ← gid، بيتمسح بعد ١٠ دقايق أو أول ما يتستخدم
 * - rl:join:{ip}    عدد محاولات الربط من نفس الجهاز (عشان محدش يجرّب أكواد لحد ما يخمّن)
 */

export const syncEnabled = statsEnabled;

/** المجموعة المربوطة بتفضل ٤٠٠ يوم من آخر استخدام؛ اللي لسه مستنية الجهاز التاني يوم واحد */
const TTL = 400 * 86_400;
const PENDING_TTL = 86_400;
export const PAIR_TTL = 600;
/** أقصى حجم للبيانات: قوايم كبيرة ممكن توصل لمئات الكيلوبايت */
export const MAX_BYTES = 700_000;
const JOIN_LIMIT = 12;

const k = {
  v: (g: string) => `sync:${g}:v`,
  d: (g: string) => `sync:${g}:d`,
  dev: (g: string) => `sync:${g}:dev`,
  pair: (c: string) => `pair:${c}`,
};

export const isGid = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{32}$/.test(s);
export const isDev = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{12,32}$/.test(s);
export const isCode = (s: unknown): s is string => typeof s === "string" && /^\d{6}$/.test(s);
export const cleanName = (s: unknown) => (typeof s === "string" ? s.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60) : "") || "جهاز";

function randomId(bytes = 24): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return Buffer.from(a).toString("base64url");
}

function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}

export interface Device {
  name: string;
  seen: number;
}

const touch = (gid: string, dev: string, name: string) => ["HSET", k.dev(gid), dev, JSON.stringify({ name, seen: Date.now() })];

/** كود ربط جديد. لو الجهاز مش مربوط، بنعمله مجموعة جديدة (مؤقتة لحد ما جهاز تاني يدخل) */
export async function createPair(gid: string | null, dev: string, name: string, initial?: string): Promise<{ gid: string; code: string }> {
  const group = gid ?? randomId();
  for (let i = 0; i < 5; i++) {
    const code = randomCode();
    const [ok] = await pipeline([["SET", k.pair(code), group, "NX", "EX", PAIR_TTL]]);
    if (ok !== "OK") continue; // الكود مستخدم: نجرب غيره
    const cmds: (string | number)[][] = [touch(group, dev, name)];
    // مجموعة جديدة: بيانات الجهاز اللي عرض الكود بتترفع من الأول، عشان الجهاز التاني ياخدها أول ما يدخل
    if (!gid) {
      cmds.push(["SET", k.v(group), initial ? 1 : 0, "NX", "EX", PENDING_TTL], ["EXPIRE", k.dev(group), PENDING_TTL]);
      if (initial) cmds.push(["SET", k.d(group), initial, "EX", PENDING_TTL]);
    }
    await pipeline(cmds);
    return { gid: group, code };
  }
  throw new Error("pair: no free code");
}

/** الجهاز اللي عرض الكود بيسأل: حد دخل بيه؟ */
export async function pairStatus(code: string, gid: string): Promise<{ joined: boolean; expired: boolean }> {
  const [owner, n] = (await pipeline([["GET", k.pair(code)], ["HLEN", k.dev(gid)]])) as [string | null, number];
  if (owner === gid) return { joined: false, expired: false };
  // الكود اتمسح: يا إما اتستخدم (فبقى فيه جهازين أو أكتر)، يا إما خلصت مدته
  return { joined: Number(n) >= 2, expired: Number(n) < 2 };
}

/** الدخول بكود: بيرجّع gid، أو null لو الكود غلط أو خلص */
export async function joinPair(code: string, dev: string, name: string, ip: string): Promise<string | null | "limited"> {
  const [tries] = (await pipeline([["INCR", `rl:join:${ip}`]])) as [number];
  if (Number(tries) === 1) await pipeline([["EXPIRE", `rl:join:${ip}`, PAIR_TTL]]);
  if (Number(tries) > JOIN_LIMIT) return "limited";
  // نقرا الكود ونمسحه في نفس الطلب: الكود بيتستخدم مرة واحدة بس
  const [gid] = (await pipeline([["GET", k.pair(code)], ["DEL", k.pair(code)]])) as [string | null];
  if (!isGid(gid)) return null;
  // دلوقتي المجموعة بقت حقيقية: بتفضل ٤٠٠ يوم
  await pipeline([touch(gid, dev, name), ["SET", k.v(gid), 0, "NX"], ["EXPIRE", k.v(gid), TTL], ["EXPIRE", k.dev(gid), TTL], ["EXPIRE", k.d(gid), TTL]]);
  return gid;
}

export interface Snapshot {
  v: number;
  data: unknown;
  devices: Record<string, Device>;
}

export async function readGroup(gid: string, dev: string, name: string): Promise<Snapshot | null> {
  const [v, d, devs] = (await pipeline([["GET", k.v(gid)], ["GET", k.d(gid)], ["HGETALL", k.dev(gid)], touch(gid, dev, name)])) as [
    string | null,
    string | null,
    string[] | null,
  ];
  if (v === null) return null; // المجموعة مش موجودة (اتمسحت أو خلصت)
  const devices: Record<string, Device> = {};
  for (let i = 0; devs && i < devs.length; i += 2) {
    try {
      devices[devs[i]] = JSON.parse(devs[i + 1]);
    } catch {
      /* سجل بايظ */
    }
  }
  let data: unknown = null;
  try {
    data = d ? JSON.parse(d) : null;
  } catch {
    data = null;
  }
  return { v: Number(v), data, devices };
}

/** كتابة لو محدش كتب من آخر مرة قرينا (رقم النسخة لسه زي ما هو). بيرجّع النسخة الجديدة أو -1 */
const CAS = `local v = redis.call('GET', KEYS[1])
if not v then return -2 end
if v ~= ARGV[1] then return -1 end
redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
local nv = redis.call('INCR', KEYS[1])
redis.call('EXPIRE', KEYS[1], ARGV[3])
redis.call('EXPIRE', KEYS[3], ARGV[3])
return nv`;

export async function writeGroup(gid: string, baseV: number, json: string): Promise<number> {
  const [r] = (await pipeline([["EVAL", CAS, 3, k.v(gid), k.d(gid), k.dev(gid), String(baseV), json, TTL]])) as [number | null];
  return Number(r ?? -1);
}

export async function leaveGroup(gid: string, dev: string): Promise<void> {
  const [, left] = (await pipeline([["HDEL", k.dev(gid), dev], ["HLEN", k.dev(gid)]])) as [number, number];
  if (Number(left) === 0) await pipeline([["DEL", k.v(gid), k.d(gid), k.dev(gid)]]);
}
