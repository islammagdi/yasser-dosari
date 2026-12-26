"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useL } from "@/lib/i18n/client";
import { lockScroll } from "@/lib/scrollLock";
import { markWelcomeSeen, readName, saveName, welcomeSeen } from "@/lib/userName";

/**
 * أول زيارة بعد التحديث: ورقة ترحيب بتسلّم على الزائر وتسأله عن اسمه، مرة واحدة بس.
 * الاسم بيتحفظ على جهازه، والرئيسية والإشعارات بتناديه بيه.
 */
export function WelcomeSheet() {
  const { t } = useL();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [name, setName] = useState("");
  const [hello, setHello] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (readName()) markWelcomeSeen();
    if (welcomeSeen() || readName() || /\/(admin|link|transfer)/.test(pathname)) return;
    // بعد ما الصفحة تهدى شوية، مش في وش الزائر أول ما تفتح
    const id = setTimeout(() => {
      markWelcomeSeen();
      setOpen(true);
    }, document.documentElement.dataset.splash ? 4200 : 1400); // بعد شاشة البداية في التطبيق، مش تحتها
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    return unlock;
  }, [open]);

  const close = () => {
    setClosing(true);
    setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 260);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = saveName(name);
    if (!v) return input.current?.focus();
    setHello(v);
    setTimeout(close, 1500);
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
      <div aria-hidden onClick={close} className={`absolute inset-0 bg-black/55 ${closing ? "fade-out" : "fade-in"}`} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        className={`${closing ? "sheet-down" : "sheet-up-in"} relative w-full overflow-hidden rounded-t-[28px] border border-gold/20 bg-gradient-to-b from-[#1E3F33] to-[#0F1F19] px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 text-[#F4EEE1] shadow-float sm:max-w-md sm:rounded-[28px] sm:pb-6`}
      >
        <span aria-hidden className="pattern-stars pointer-events-none absolute inset-0 opacity-[0.08]" />
        <span aria-hidden className="relative mx-auto mb-5 block h-1 w-10 rounded-full bg-[#F4EEE1]/25 sm:hidden" />
        {hello ? (
          <p className="relative flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
            <span className="word-in text-4xl">🤍</span>
            <b id="welcome-title" className="word-in text-2xl" style={{ animationDelay: "120ms" }}>
              {t("أهلًا بيك يا {x}", { x: hello })}
            </b>
            <span className="word-in text-sm text-[#F4EEE1]/70" style={{ animationDelay: "260ms" }}>
              {t("ربنا يتقبّل منك، ويجعل القرآن ربيع قلبك")}
            </span>
          </p>
        ) : (
          <form onSubmit={submit} className="relative flex flex-col gap-4">
            <h2 id="welcome-title" className="flex flex-wrap gap-x-2 text-[28px] font-bold leading-10">
              {[t("السلام"), t("عليكم"), "👋"].map((w, i) => (
                <span key={w} className="word-in inline-block" style={{ animationDelay: `${150 + i * 220}ms` }}>
                  {w}
                </span>
              ))}
            </h2>
            <p className="word-in text-[15px] leading-7 text-[#F4EEE1]/80" style={{ animationDelay: "700ms" }}>
              {t("أهلًا بيك في تلاوات الشيخ ياسر الدوسري. نحب نناديك باسمك، اسمك إيه؟")}
            </p>
            <div className="word-in flex flex-col gap-3" style={{ animationDelay: "900ms" }}>
              <input
                ref={input}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                enterKeyHint="done"
                autoComplete="given-name"
                placeholder={t("اكتب اسمك")}
                aria-label={t("اسمك")}
                className="h-12 rounded-2xl border border-[#F4EEE1]/20 bg-[#0B1310]/60 px-4 text-base font-semibold outline-none transition-colors placeholder:font-normal placeholder:text-[#F4EEE1]/45 focus:border-gold/70"
              />
              <button type="submit" className="h-12 rounded-full bg-[#E7CD94] text-base font-bold text-[#2A1E08] transition-transform active:scale-[0.98]">
                {t("يلا بينا")}
              </button>
              <button type="button" onClick={close} className="h-10 text-sm font-semibold text-[#F4EEE1]/65">
                {t("مش دلوقتي")}
              </button>
              <p className="text-center text-[11px] leading-4 text-[#F4EEE1]/45">{t("الاسم بيتحفظ على جهازك بس، ومحدش غيرك بيشوفه")}</p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
