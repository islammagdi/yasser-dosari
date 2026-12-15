import { after } from "next/server";
import { siteUrl } from "@/lib/site";

/**
 * IndexNow: بنبلّغ بينج وياندكس (ومنهم ChatGPT وCopilot اللي بيدوّروا في بينج) بالصفحات الجديدة أول ما تتضاف،
 * بدل ما يستنوا لحد ما يزوروا خريطة الموقع.
 * المفتاح ده مش سر: لازم يبقى متاح للكل في public/7bd9d88651c40d5d608d01c4f39f5132.txt عشان يتأكدوا إن الموقع بتاعنا.
 */
const KEY = "7bd9d88651c40d5d608d01c4f39f5132";

export function pingIndexNow(urls: string[]) {
  if (!urls.length || !/^https:\/\//.test(siteUrl) || siteUrl.includes("localhost")) return;
  const host = new URL(siteUrl).host;
  const send = async () => {
    try {
      await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host, key: KEY, keyLocation: `${siteUrl}/${KEY}.txt`, urlList: urls.slice(0, 1000) }),
      });
    } catch (e) {
      console.error("indexnow:", e);
    }
  };
  // بعد ما الرد يوصل للوحة، من غير ما نأخّرها
  try {
    after(send);
  } catch {
    void send();
  }
}
