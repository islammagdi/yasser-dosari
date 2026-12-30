/**
 * بيعمل «نسخة خفيفة» من كل تلاوة على R2، عشان زرار «حفظ» (الاستماع من غير نت) يحمّل ملف أصغر بكتير.
 *
 * الاستخدام (من فولدر المشروع، ومحتاج ffmpeg و ffprobe متسطّبين):
 *   node --env-file=.env.local scripts/lite-audio.mjs                 ← تجربة: بيعدّ التلاوات ويقولك هيعمل إيه بس
 *   node --env-file=.env.local scripts/lite-audio.mjs --only=fard/abc.mp3 --apply   ← جرّب على تلاوة واحدة الأول واسمعها
 *   node --env-file=.env.local scripts/lite-audio.mjs --apply         ← تنفيذ على كل التلاوات
 *
 * اختيارات:
 *   --kbps=40      جودة النسخة الخفيفة (الافتراضي ٤٠ ك.ب/ث مونو، كفاية جدًا للتلاوة)
 *   --jobs=2       كام تلاوة في نفس الوقت (زوّدها لو النت والجهاز قويين)
 *   --prune        بيمسح النسخ الخفيفة اللي أصلها اتمسح من R2
 *
 * بيعمل إيه مع كل ملف صوت على R2 (أي حاجة مش جوه clips/ أو lite/ أو backups/):
 *  ١) لو النسخة الخفيفة موجودة خلاص (lite/<نفس المسار>.m4a) بيعدّي عليه.
 *  ٢) بيحمّل الأصل، ffmpeg بيعمله AAC مونو بالجودة المطلوبة، و«الفهرس في الأول» عشان يشتغل علطول.
 *  ٣) لو النسخة الخفيفة مش أصغر من الأصل بـ ٢٥٪ على الأقل، مبيرفعهاش (الحفظ هياخد الأصل).
 *  ٤) بيرفعها على lite/ بنفس المسار. الأصل مبيتلمسش خالص.
 *
 * تقدر توقفه (Ctrl+C) وتشغّله تاني في أي وقت: اللي خلص بيعدّي عليه.
 * وبعد ما ترفع تلاوات جديدة من لوحة التحكم، شغّله تاني وهيعمل الجديد بس.
 */
import { AwsClient } from "aws4fetch";
import { spawnSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const args = process.argv.slice(2);
const opt = (name, def) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? def;
const apply = args.includes("--apply");
const prune = args.includes("--prune");
const only = opt("only", "");
const kbps = Math.max(24, Math.min(128, Number(opt("kbps", 40)) || 40));
const jobs = Math.max(1, Math.min(8, Number(opt("jobs", 2)) || 2));

const AUDIO = /\.(mp3|m4a|aac|ogg|opus|webm|wav|flac)$/i;
const SKIP = /^(clips|lite|backups)\//;
const liteKey = (key) => `lite/${key.replace(/\.[^./]+$/, ".m4a")}`;

const endpoint = (process.env.R2_ENDPOINT ?? "").replace(/\/$/, "");
const bucket = process.env.R2_BUCKET ?? "audio";
if (!endpoint || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
  console.error("بيانات R2 مش موجودة. شغّل السكريبت بـ --env-file=.env.local من فولدر المشروع.");
  process.exit(1);
}
const r2 = new AwsClient({ accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
const url = (key) => `${endpoint}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
const call = async (u, init = {}) => fetch(await r2.sign(u, init));

if (apply) {
  for (const tool of ["ffmpeg", "ffprobe"]) {
    if (spawnSync(tool, ["-version"]).status !== 0) {
      console.error(`${tool} مش متسطّب أو مش في PATH. نزّله من https://www.gyan.dev/ffmpeg/builds/ (release essentials) وضيف فولدر bin للـ PATH.`);
      process.exit(1);
    }
  }
}

/** كل الملفات تحت prefix (بالصفحات، ١٠٠٠ في المرة) */
async function list(prefix = "") {
  const out = [];
  let token = "";
  for (;;) {
    const q = new URLSearchParams({ "list-type": "2", ...(prefix && { prefix }), ...(token && { "continuation-token": token }) });
    const res = await call(`${endpoint}/${bucket}?${q}`);
    if (!res.ok) throw new Error(`R2 list: ${res.status} ${await res.text()}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)) {
      out.push({ key: m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"), size: Number(m[2]) });
    }
    token = xml.match(/<NextContinuationToken>([^<]+)</)?.[1] ?? "";
    if (!token) break;
  }
  return out;
}

const mb = (b) => `${(b / 1024 ** 2).toFixed(1)} ميجا`;
const gb = (b) => `${(b / 1024 ** 3).toFixed(2)} جيجا`;

const all = await list();
const done = new Set(all.filter((x) => x.key.startsWith("lite/")).map((x) => x.key));
const sources = all.filter((x) => AUDIO.test(x.key) && !SKIP.test(x.key) && (!only || x.key === only));
const todo = sources.filter((x) => !done.has(liteKey(x.key)));

console.log(`التلاوات على R2: ${sources.length} (${gb(sources.reduce((s, x) => s + x.size, 0))})`);
console.log(`ليها نسخة خفيفة خلاص: ${sources.length - todo.length}`);
console.log(`فاضل: ${todo.length} (${gb(todo.reduce((s, x) => s + x.size, 0))}) — الجودة ${kbps} ك.ب/ث مونو`);
if (only && !sources.length) console.log(`مفيش ملف اسمه ${only}. اكتب المسار زي ما هو على R2 (مثلًا fard/abc.mp3).`);

if (prune) {
  const originals = new Set(all.filter((x) => AUDIO.test(x.key) && !SKIP.test(x.key)).map((x) => liteKey(x.key)));
  const orphans = [...done].filter((k) => !originals.has(k));
  console.log(`نسخ خفيفة أصلها اتمسح: ${orphans.length}`);
  for (const k of orphans) {
    if (!apply) {
      console.log(`  هيتمسح: ${k}`);
      continue;
    }
    const res = await call(url(k), { method: "DELETE" });
    console.log(`  ${res.ok ? "اتمسح" : `فشل (${res.status})`}: ${k}`);
  }
}

if (!apply) {
  console.log("\nده كان تجربة بس. ضيف --apply عشان يبدأ (وجرّب الأول بـ --only=<مسار ملف> واسمع النتيجة).");
  process.exit(0);
}

const tmp = await mkdtemp(join(tmpdir(), "yd-lite-"));
let saved = 0;
let fails = 0;
let skipped = 0;
let n = 0;

/** المدة والجودة بتاعة الأصل (عشان نعرف لو مش هنكسب حاجة) */
function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration,bit_rate", "-of", "json", file], { encoding: "utf8" });
  try {
    const f = JSON.parse(r.stdout).format ?? {};
    return { duration: Number(f.duration) || 0, kbps: Math.round((Number(f.bit_rate) || 0) / 1000) };
  } catch {
    return { duration: 0, kbps: 0 };
  }
}

async function one({ key, size }, i) {
  const tag = `[${i + 1}/${todo.length}] ${key}`;
  const src = join(tmp, `src-${i}`);
  const out = join(tmp, `lite-${i}.m4a`);
  try {
    const res = await call(url(key));
    if (!res.ok || !res.body) throw new Error(`تحميل ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(src));
    const info = probe(src);

    const ff = spawnSync(
      "ffmpeg",
      ["-y", "-v", "error", "-i", src, "-vn", "-map_metadata", "-1", "-ac", "1", "-ar", "32000", "-c:a", "aac", "-b:a", `${kbps}k`, "-movflags", "+faststart", out],
      { encoding: "utf8" },
    );
    if (ff.status !== 0) throw new Error(`ffmpeg: ${(ff.stderr || "").trim().split("\n").pop()}`);
    const liteSize = (await stat(out)).size;

    // المدة لازم تبقى نفسها (لو ffmpeg قطع الملف في النص، منرفعهوش)
    const after = probe(out);
    if (info.duration && Math.abs(after.duration - info.duration) > Math.max(2, info.duration * 0.01)) {
      throw new Error(`المدة اختلفت (${Math.round(info.duration)}ث ← ${Math.round(after.duration)}ث)`);
    }
    if (liteSize > size * 0.75) {
      skipped++;
      console.log(`${tag}: الأصل خفيف أصلًا (${info.kbps || "?"} ك.ب/ث)، مش هنرفع نسخة`);
      return;
    }
    const put = await call(url(liteKey(key)), {
      method: "PUT",
      body: await readFile(out),
      headers: { "Content-Type": "audio/mp4", "Cache-Control": "public, max-age=31536000, immutable" },
    });
    if (!put.ok) throw new Error(`رفع ${put.status} ${await put.text()}`);
    saved += size - liteSize;
    console.log(`${tag}: ${mb(size)} ← ${mb(liteSize)} (${Math.round((liteSize / size) * 100)}٪)`);
  } catch (e) {
    fails++;
    console.log(`${tag}: فشل — ${e.message}`);
  } finally {
    await rm(src, { force: true });
    await rm(out, { force: true });
  }
}

// كذا تلاوة في نفس الوقت
await Promise.all(
  Array.from({ length: Math.min(jobs, todo.length) }, async () => {
    while (n < todo.length) {
      const i = n++;
      await one(todo[i], i);
    }
  }),
);
await rm(tmp, { recursive: true, force: true });

console.log(`\nخلص. النسخ الخفيفة اللي اترفعت أصغر من أصلها بـ ${gb(saved)} في المجموع.`);
if (skipped) console.log(`${skipped} تلاوة الأصل بتاعها خفيف أصلًا، الحفظ هياخد الأصل.`);
if (fails) console.log(`${fails} فشلوا: شغّل السكريبت تاني وهيحاول فيهم بس.`);
