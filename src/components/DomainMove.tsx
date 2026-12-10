"use client";

import { useEffect, useState } from "react";
import { track } from "@/lib/stats/track";
import { useL } from "@/lib/i18n/client";
import { usePathname } from "@/lib/i18n/nav";
import { canSaveOffline, saveOffline } from "@/lib/offline";
import {
  NOTICE_KEY,
  OFFLINE_PENDING_KEY,
  WAS_INSTALLED_KEY,
  currentAudioUrl,
  isStandalone,
  moveIn,
  moveOut,
  movePush,
  moveTarget,
  oldPushEndpoint,
  onOldHost,
  pendingOffline,
} from "@/lib/domainMove";

/**
 * نقل الزائر من الرابط القديم للدومين الجديد ومعاه بياناته (التفاصيل في lib/domainMove).
 * - على الرابط القديم: بيحوّل لوحده. ولو الموقع مفتوح كتطبيق متثبّت، بيظهر بانر بزرار بدل التحويل المفاجئ.
 * - على الدومين الجديد: بيستقبل البيانات، وبعدها بانر «اتنقلنا» فيه اللي محتاج الزائر يعمله بنفسه:
 *   تفعيل الإشعارات تاني، وحفظ التلاوات من غير نت تاني، وتثبيت الموقع تاني.
 */
export function DomainMove() {
  const { t } = useL();
  const pathname = usePathname();
  const [mode, setMode] = useState<"none" | "old-app" | "notice">("none");
  const [offlineCount, setOfflineCount] = useState(0);
  const [hasPush, setHasPush] = useState(false);
  const [wasInstalled, setWasInstalled] = useState(false);
  const [busy, setBusy] = useState<"" | "push" | "offline" | "move">("");
  const [msg, setMsg] = useState("");
  // تثبيت الموقع تاني (للي كان مثبّته من الرابط القديم): كروم وأندرويد بيدّونا زرار، وآيفون بنشرح الخطوات
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setIos(isIOS());
    const onPrompt = (e: Event) => setInstallEvent(e as InstallEvent);
    const onInstalled = () => {
      setWasInstalled(false);
      try {
        localStorage.removeItem(WAS_INSTALLED_KEY);
      } catch {
        /* تجاهل */
      }
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    if (onOldHost()) {
      if (isStandalone()) setMode("old-app");
      else moveOut();
      return;
    }
    moveIn().then((reloading) => {
      if (reloading) return;
      try {
        if (!localStorage.getItem(NOTICE_KEY)) return;
      } catch {
        return;
      }
      setOfflineCount(pendingOffline().length);
      setHasPush(!!oldPushEndpoint());
      setWasInstalled(!!localStorage.getItem(WAS_INSTALLED_KEY) && !isStandalone());
      setMode("notice");
    });
  }, [pathname]);

  if (mode === "none") return null;

  const host = (moveTarget() ?? "").replace(/^https?:\/\/(www\.)?/, "");

  if (mode === "old-app") {
    return (
      <Box label={t("الموقع اتنقل")}>
        <p className="min-w-[13rem] flex-1 leading-6">{t("الموقع اتنقل لعنوان جديد: {host}. افتحه ومعاك كل بياناتك، وبعدين ثبّته على الشاشة الرئيسية من هناك.", { host })}</p>
        <Btn
          busy={busy === "move"}
          onClick={async () => {
            setBusy("move");
            if (!(await moveOut())) {
              setBusy("");
              setMsg(t("محتاج إنترنت عشان تنتقل. جرّب تاني لما النت يرجع."));
            }
          }}
        >
          {t("افتح العنوان الجديد")}
        </Btn>
        {msg && <p className="basis-full text-muted">{msg}</p>}
      </Box>
    );
  }

  const close = () => {
    setMode("none");
    try {
      localStorage.removeItem(NOTICE_KEY);
      localStorage.removeItem(WAS_INSTALLED_KEY);
    } catch {
      /* تجاهل */
    }
  };

  const enablePush = async () => {
    setBusy("push");
    setMsg("");
    try {
      const s = await movePush();
      if (s === "on") setHasPush(false);
      else if (s === "denied") setMsg(t("الإشعارات مقفولة من إعدادات المتصفح. فعّلها من الإعدادات وارجع هنا."));
    } catch {
      setMsg(t("تعذّر التفعيل دلوقتي. حاول تاني."));
    } finally {
      setBusy("");
    }
  };

  const saveAll = async () => {
    setBusy("offline");
    setMsg("");
    const list = pendingOffline();
    const left = [];
    for (let i = 0; i < list.length; i++) {
      const rec = { ...list[i].rec, audioUrl: currentAudioUrl(list[i].rec.audioUrl ?? list[i].url) };
      setMsg(t("بيتحفظ {i} من {n}…", { i: i + 1, n: list.length }));
      try {
        if (!canSaveOffline(rec)) throw new Error();
        await saveOffline(rec);
      } catch {
        left.push(list[i]);
      }
    }
    try {
      if (left.length) localStorage.setItem(OFFLINE_PENDING_KEY, JSON.stringify(left));
      else localStorage.removeItem(OFFLINE_PENDING_KEY);
    } catch {
      /* تجاهل */
    }
    setOfflineCount(left.length);
    setMsg(left.length ? t("اتحفظ {n}، وفيه {m} ماتحفظتش. جرّب تاني بعدين.", { n: list.length - left.length, m: left.length }) : t("✓ التلاوات اتحفظت تاني."));
    setBusy("");
  };

  return (
    <Box label={t("الموقع اتنقل")} onClose={close}>
      <p className="min-w-[13rem] flex-1 leading-6">
        <strong className="font-semibold">{t("✓ ده العنوان الجديد للموقع: {host}", { host })}</strong>
        <br />
        {t("بياناتك اتنقلت معاك: الختمة والمفضلة والورد ومكانك في التلاوات.")}
      </p>
      {(hasPush || offlineCount > 0 || wasInstalled) && (
        <div className="flex basis-full flex-col gap-3 border-t border-gold/20 pt-3">
          {hasPush && (
            <Row text={t("الإشعارات شغالة من العنوان القديم. فعّلها هنا عشان تفضل توصلك.")}>
              <Btn busy={busy === "push"} disabled={!!busy} onClick={enablePush}>
                {t("فعّل الإشعارات")}
              </Btn>
            </Row>
          )}
          {offlineCount > 0 && (
            <Row text={t("عندك {n} تلاوة كانت محفوظة للاستماع من غير نت، ومحتاجة تتحفظ تاني على العنوان الجديد.", { n: offlineCount })}>
              <Btn busy={busy === "offline"} disabled={!!busy} onClick={saveAll}>
                {t("احفظها تاني")}
              </Btn>
            </Row>
          )}
          {wasInstalled && (
            <Row text={t("الموقع اتنقل لعنوان جديد. ثبّت التطبيق من هنا علشان يفضل شغال معاك، وامسح الأيقونة القديمة.")}>
              {installEvent ? (
                <Btn
                  disabled={!!busy}
                  onClick={async () => {
                    await installEvent.prompt();
                    const { outcome } = await installEvent.userChoice;
                    if (outcome === "accepted") track({ type: "install" });
                    setInstallEvent(null);
                  }}
                >
                  {t("ثبّت التطبيق")}
                </Btn>
              ) : (
                ios && <p className="basis-full text-muted">{t("من سفاري: اضغط زرار المشاركة، وبعدين «إضافة إلى الشاشة الرئيسية».")}</p>
              )}
            </Row>
          )}
        </div>
      )}
      {msg && <p className="basis-full text-muted">{msg}</p>}
    </Box>
  );
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isIOS() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

function Box({ label, onClose, children }: { label: string; onClose?: () => void; children: React.ReactNode }) {
  const { t } = useL();
  return (
    <div role="region" aria-label={label} className="relative z-20 mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-gold/30 bg-surface py-3 pe-12 ps-4 text-sm shadow-soft sm:mb-8">
      {children}
      {onClose && (
        <button type="button" onClick={onClose} aria-label={t("إخفاء")} className="absolute end-1.5 top-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-fg/5 hover:text-text">
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      )}
    </div>
  );
}

function Row({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="min-w-[13rem] flex-1 leading-6">{text}</p>
      {children}
    </div>
  );
}

function Btn({ busy, disabled, onClick, children }: { busy?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  const { t } = useL();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className="min-h-10 rounded-full bg-accent px-5 font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
    >
      {busy ? t("لحظة…") : children}
    </button>
  );
}
