import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

/**
 * الكاش على Cloudflare:
 * - الصفحات المتخزنة على R2 (yasser-next-cache)
 * - مسح الكاش من اللوحة بيتسجل في D1 (yasser-next-tags)، فأي تعديل بيظهر على طول
 * - تحديث الصفحات القديمة في الخلفية بـ Durable Object
 */
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  tagCache: d1NextTagCache,
  queue: doQueue,
  // الصفحات المتخزنة بتتخدم من غير ما Next يشتغل أصلًا: أسرع وأقل CPU
  enableCacheInterception: true,
});
