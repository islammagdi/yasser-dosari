"use client";

import { useCallback, useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import { parseSurahText, surahTextUrl, type SurahText } from "@/lib/api/quranText";
import { QuranReader } from "./QuranReader";

/**
 * لو السيرفر معرفش يجيب نص السورة (الخدمة كانت واقعة أو رفضت وقتها)، الصفحة اللي اتخزنت
 * متفضلش «تعذّر التحميل» شهر: المتصفح بيجيب النص بنفسه ويعرضه.
 */
export function QuranReaderLive({ surah }: { surah: number }) {
  const { t } = useL();
  const [text, setText] = useState<SurahText | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch(surahTextUrl(surah));
        if (!res.ok) throw new Error(String(res.status));
        setText(parseSurahText(surah, await res.json()));
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
      }
    }
    setFailed(true);
  }, [surah]);

  useEffect(() => {
    void load();
  }, [load]);

  if (text) return <QuranReader surah={surah} ayahs={text.ayahs} basmala={text.basmala} />;
  return (
    <div className="glass-card flex flex-col items-center gap-4 rounded-3xl px-6 py-10 text-center text-muted">
      {failed ? (
        <>
          <p>{t("تعذّر تحميل نص السورة الآن. حاول مرة أخرى بعد قليل.")}</p>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink">
            {t("حاول مرة أخرى")}
          </button>
        </>
      ) : (
        <p>{t("جارٍ التحميل…")}</p>
      )}
    </div>
  );
}
