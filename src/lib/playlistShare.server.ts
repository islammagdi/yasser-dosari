import { inflateRawSync } from "node:zlib";
import { SHARE_MAX_ITEMS, type SharedPlaylist } from "./playlistShare";

/** فك لينك القايمة المشتركة. أي لينك بايظ أو متلاعب فيه بيرجع null */
export function decodeShare(code: string): SharedPlaylist | null {
  try {
    const raw = Buffer.from(decodeURIComponent(code).slice(1), "base64url");
    if (raw.length > 64_000) return null;
    const json = code[0] === "z" ? inflateRawSync(raw, { maxOutputLength: 256_000 }).toString("utf8") : code[0] === "j" ? raw.toString("utf8") : "";
    const v = JSON.parse(json) as Partial<SharedPlaylist>;
    if (typeof v.n !== "string" || typeof v.k !== "string" || !Array.isArray(v.i)) return null;
    const n = v.n.trim().slice(0, 80);
    const k = /^[a-z0-9]{1,16}$/i.test(v.k) ? v.k : "shared";
    const i = v.i.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 120).slice(0, SHARE_MAX_ITEMS);
    return n ? { n, k, i } : null;
  } catch {
    return null;
  }
}
