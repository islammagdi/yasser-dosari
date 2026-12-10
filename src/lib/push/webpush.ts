/**
 * إرسال إشعارات الويب (Web Push) بـ Web Crypto بس، من غير مكتبة web-push.
 * مكتبة web-push معمولة لسيرفر Node عادي ومش بتشتغل على Cloudflare Workers،
 * أما Web Crypto فموجود في Node وCloudflare مع بعض، فالكود ده شغال على الاتنين.
 *
 * - التشفير: RFC 8291 (aes128gcm)، نفس اللي المتصفحات بتستناه.
 * - التوقيع: VAPID (RFC 8292) بمفتاح ES256، بنفس المفاتيح الحالية (NEXT_PUBLIC_VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY).
 * الأخطاء بترجع بنفس شكل web-push ({ statusCode })، فالكود اللي بيمسح الاشتراكات المنتهية (404/410) شغال زي ما هو.
 */

export interface PushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
}

export interface SendOptions {
  /** ثواني: خدمة الإشعارات تحتفظ بالإشعار قد إيه لو الجهاز مقفول */
  TTL?: number;
  urgency?: "very-low" | "low" | "normal" | "high";
}

export class PushError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public body: string,
  ) {
    super(message);
  }
}

const enc = new TextEncoder();

function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

/** HKDF (extract + expand) بـ SHA-256 */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

// ── VAPID ──

let vapid: { subject: string; publicKey: string; privateKey: string; key: CryptoKey | null } | null = null;

export function setVapidDetails(subject: string, publicKey: string, privateKey: string) {
  vapid = { subject, publicKey, privateKey, key: null };
}

async function vapidKey(): Promise<CryptoKey> {
  if (!vapid) throw new Error("VAPID keys not set");
  if (vapid.key) return vapid.key;
  const pub = b64urlToBytes(vapid.publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("Invalid VAPID public key");
  vapid.key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: vapid.privateKey, x: bytesToB64url(pub.slice(1, 33)), y: bytesToB64url(pub.slice(33, 65)), ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  return vapid.key;
}

/** توكن VAPID لخدمة الإشعارات (aud = الدومين بتاع الـ endpoint)، صالح ١٢ ساعة */
async function vapidHeader(endpoint: string): Promise<string> {
  const key = await vapidKey();
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64url(
    enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60, sub: vapid!.subject })),
  );
  const unsigned = `${header}.${claims}`;
  // Web Crypto بيرجّع التوقيع بالشكل اللي JWT محتاجه (r||s، ٦٤ بايت)
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned)));
  return `vapid t=${unsigned}.${bytesToB64url(sig)}, k=${vapid!.publicKey}`;
}

// ── التشفير (RFC 8291) ──

async function encrypt(sub: PushSubscription, payload: string): Promise<Uint8Array> {
  const uaPublic = b64urlToBytes(sub.keys.p256dh);
  const authSecret = b64urlToBytes(sub.keys.auth);

  // مفتاح مؤقت لكل رسالة
  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));

  const ikm = await hkdf(authSecret, ecdhSecret, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  // سجل واحد: الرسالة + 0x02 (علامة آخر سجل)
  const plain = concat(enc.encode(payload), new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, plain));

  // الهيدر: salt(16) + record size(4) + طول المفتاح(1) + المفتاح المؤقت(65)
  const rs = new Uint8Array([0, 0, 0x10, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

export async function sendNotification(sub: PushSubscription, payload: string, opts: SendOptions = {}): Promise<{ statusCode: number }> {
  const body = await encrypt(sub, payload);
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidHeader(sub.endpoint),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(opts.TTL ?? 60 * 60 * 24),
      Urgency: opts.urgency ?? "normal",
    },
    body,
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new PushError(`Push failed: ${res.status}`, res.status, text.slice(0, 300));
  }
  return { statusCode: res.status };
}
