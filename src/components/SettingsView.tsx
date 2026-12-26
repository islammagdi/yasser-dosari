"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link, { usePathname } from "@/lib/i18n/nav";
import { switchHref } from "@/lib/i18n/config";
import { FEEDBACK_URL, feedbackHref } from "@/lib/site";
import { formatSize, useOffline } from "@/lib/offline";
import { useReading } from "@/lib/useReading";
import {
  disablePush,
  disableWirdReminder,
  enablePush,
  enableWirdReminder,
  pushState,
  pushTopics,
  setPushTopics,
  wirdReminderTime,
  type PushState,
  type PushTopics,
} from "@/lib/push/client";
import { setThemeMode, themeMode, type ThemeMode } from "./ThemeToggle";
import { useSync } from "./SyncProvider";
import { usePlayer } from "./PlayerProvider";
import { useGoBack } from "./MobileBack";
import { useUserName } from "@/lib/userName";

/** حجم خط المصحف: صغير / عادي / كبير (من مقاسات القارئ) */
const SIZE_STEPS = [1, 2, 4];
const SPEEDS = [1, 1.25, 1.5, 2, 0.75];

/**
 * الإعدادات (من الترس في «مكتبتي»)، زي التصميم: مجموعات، وكل سطر أيقونة في مربع واسم وتحكّم.
 * العرض (المظهر، اللغة، خط المصحف)، الإشعارات (كل نوع لوحده، وتذكير الورد بساعته)،
 * التشغيل (السرعة، والمساحة)، الأجهزة، عن الموقع. كل سطر بيعمل حاجة حقيقية.
 */
export function SettingsView() {
  const goBack = useGoBack();
  const { t, lang, en, toArabicDigits } = useL();
  const pathname = usePathname();
  const sync = useSync();
  const player = usePlayer();
  const off = useOffline();
  const reading = useReading();

  const [mode, setMode] = useState<ThemeMode | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [topics, setTopics] = useState<PushTopics | null>(null);
  const [wird, setWird] = useState<string | null>(null);
  const [wirdTime, setWirdTime] = useState("21:00");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [userName, setUserName] = useUserName();

  useEffect(() => {
    setMode(themeMode());
    setTopics(pushTopics());
    const w = wirdReminderTime();
    setWird(w);
    if (w) setWirdTime(w);
    pushState().then(setPush).catch(() => setPush("unsupported"));
  }, []);

  // الرسالة بتختفي لوحدها بعد شوية
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(id);
  }, [note]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
    } catch {
      setNote(t("حصلت مشكلة، جرّب تاني"));
    } finally {
      setBusy(false);
    }
  };

  const togglePush = () =>
    run(async () => {
      const next = push === "on" ? await disablePush() : await enablePush();
      setPush(next);
      if (next === "denied") setNote(t("الإشعارات مقفولة من إعدادات المتصفح"));
      if (next !== "on") setWird(null);
    });
  const toggleTopic = (k: keyof PushTopics) =>
    run(async () => {
      const next = { ...(topics ?? pushTopics()), [k]: !(topics ?? pushTopics())[k] };
      setTopics(next);
      await setPushTopics(next);
    });
  const toggleWird = () =>
    run(async () => {
      if (wird) {
        await disableWirdReminder();
        setWird(null);
      } else {
        const st = await enableWirdReminder(wirdTime);
        setPush(st);
        if (st === "on") setWird(wirdTime);
      }
    });
  const changeWirdTime = (v: string) => {
    setWirdTime(v);
    if (wird && v)
      run(async () => {
        await enableWirdReminder(v);
        setWird(v);
      });
  };

  const shareSite = async () => {
    const url = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
      } catch {
        /* اتقفلت */
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        setNote(t("اتنسخ"));
      } catch {
        /* تجاهل */
      }
    }
  };

  const sizeIdx = SIZE_STEPS.reduce((best, v, i) => (Math.abs(v - reading.size) < Math.abs(SIZE_STEPS[best] - reading.size) ? i : best), 0);
  const pushOn = push === "on";
  const pushSub =
    push === "denied"
      ? t("مقفولة من إعدادات المتصفح")
      : push === "needs-install"
        ? t("ضيف الموقع للشاشة الرئيسية الأول")
        : push === "unsupported"
          ? t("المتصفح ده مش بيدعمها")
          : undefined;
  const time12 = (v: string) => {
    const [h, m] = v.split(":").map(Number);
    if (!Number.isFinite(h)) return v;
    if (en) return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    return `${toArabicDigits(h % 12 || 12)}:${toArabicDigits(Math.floor(m / 10))}${toArabicDigits(m % 10)} ${h < 12 ? "ص" : "م"}`;
  };

  return (
    <div className="-mx-4 -mt-6 flex flex-col">
      <header className="flex items-center gap-1.5 px-2.5 pb-2 pt-3">
        <button type="button" onClick={() => goBack("/library")} aria-label={t("رجوع")} className="grid h-11 w-11 place-items-center">
          <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px] ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
        <h1 className="text-[22px] font-bold leading-[30px]">{t("الإعدادات")}</h1>
      </header>

      <div className="flex flex-col gap-5 px-4 pb-10 pt-2">
        {note && (
          <p
            role="alert"
            className="rise sticky top-3 z-20 flex items-center gap-3 rounded-2xl border border-[#E5636B]/40 bg-[#3A1418] px-4 py-3 text-sm font-semibold leading-6 text-[#FFD9DC] shadow-float"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 flex-none text-[#E5636B]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.5M12 16.5v.01" />
            </svg>
            <span className="flex-1">{note}</span>
            <button type="button" onClick={() => setNote(null)} aria-label={t("إغلاق")} className="-me-2 grid h-9 w-9 flex-none place-items-center rounded-full text-[#FFD9DC]/80">
              <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </p>
        )}

        <Group title={t("العرض")}>
          <Row icon={<SunIcon />} label={t("المظهر")}>
            <Seg
              value={mode}
              onChange={(m) => {
                setThemeMode(m);
                setMode(m);
              }}
              options={[
                ["light", t("فاتح")],
                ["dark", t("داكن")],
                ["auto", t("تلقائي")],
              ]}
            />
          </Row>
          <Row icon={<GlobeIcon />} label={t("اللغة")}>
            <span className="flex flex-none rounded-xl border border-line bg-ink p-[3px]">
              {(["ar", "en"] as const).map((l) => (
                <a
                  key={l}
                  href={switchHref(pathname, "", l)}
                  aria-current={l === lang ? "true" : undefined}
                  onClick={() => {
                    try {
                      localStorage.setItem("yd-lang", l);
                    } catch {
                      /* تجاهل */
                    }
                  }}
                  className={`flex h-[30px] items-center rounded-[9px] px-3 text-xs ${l === lang ? "bg-accent font-bold text-[#fff] dark:text-accent-ink" : "font-semibold"}`}
                >
                  {l === "ar" ? "عربي" : "English"}
                </a>
              ))}
            </span>
          </Row>
          <Row icon={<TypeIcon />} label={t("حجم خط المصحف")}>
            <Seg
              value={reading.ready ? sizeIdx : null}
              onChange={(i) => reading.setSize(SIZE_STEPS[i])}
              options={[
                [0, <span key="s" className="text-[11px]">أ</span>],
                [1, <span key="m" className="text-sm">أ</span>],
                [2, <span key="l" className="text-lg">أ</span>],
              ]}
              label={(i) => [t("صغير"), t("عادي"), t("كبير")][i]}
            />
          </Row>
          <Row icon={<UserIcon />} label={t("اسمك")} sub={t("بيتحفظ على جهازك بس")} last>
            <input
              defaultValue={userName ?? ""}
              key={userName === null ? "wait" : "ready"}
              onBlur={(e) => setUserName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              maxLength={24}
              enterKeyHint="done"
              placeholder={t("اكتب اسمك")}
              aria-label={t("اسمك")}
              className="h-10 w-32 rounded-full border border-line-strong bg-ink px-3.5 text-sm font-semibold outline-none placeholder:font-normal placeholder:text-muted focus:border-gold/60"
            />
          </Row>
        </Group>

        <Group title={t("الإشعارات")}>
          <Row icon={<BellIcon />} label={t("الإشعارات")} sub={pushSub} last={!pushOn}>
            <Toggle on={pushOn} disabled={busy || push === null || push === "unsupported" || push === "needs-install"} onClick={togglePush} label={t("الإشعارات")} />
          </Row>
          {pushOn && topics && (
            <>
              <Row icon={<MosqueIcon />} label={t("قبل صلاة الشيخ")}>
                <Toggle on={topics.imamate} disabled={busy} onClick={() => toggleTopic("imamate")} label={t("قبل صلاة الشيخ")} />
              </Row>
              <Row icon={<MicIcon />} label={t("تلاوة جديدة اتضافت")}>
                <Toggle on={topics.recitations} disabled={busy} onClick={() => toggleTopic("recitations")} label={t("تلاوة جديدة اتضافت")} />
              </Row>
              <Row icon={<MoonIcon />} label={t("ليالي رمضان")}>
                <Toggle on={topics.ramadan} disabled={busy} onClick={() => toggleTopic("ramadan")} label={t("ليالي رمضان")} />
              </Row>
            </>
          )}
          {push !== "unsupported" && push !== "needs-install" && (
            <Row
              icon={<BookIcon />}
              label={t("تذكير الورد")}
              sub={wird ? (en ? `Every day ${time12(wird)}` : `كل يوم ${time12(wird)}`) : undefined}
              last
              extra={
                <label className="flex items-center gap-2 text-xs text-muted">
                  {t("الساعة")}
                  <input
                    type="time"
                    value={wirdTime}
                    onChange={(e) => changeWirdTime(e.target.value)}
                    className="h-9 rounded-xl border border-line bg-ink px-2 text-sm text-text"
                  />
                </label>
              }
            >
              <Toggle on={!!wird} disabled={busy} onClick={toggleWird} label={t("تذكير الورد")} />
            </Row>
          )}
        </Group>

        <Group title={t("التشغيل")}>
          <Row icon={<GaugeIcon />} label={t("السرعة")}>
            <button
              type="button"
              onClick={() => player.setRate(SPEEDS[(SPEEDS.indexOf(player.rate) + 1) % SPEEDS.length] ?? 1)}
              className="flex items-center gap-1 text-[13px] tabular-nums text-muted"
            >
              {toArabicDigits(player.rate)}×
              <Chevron />
            </button>
          </Row>
          <Row icon={<DownIcon />} label={t("المساحة المستخدمة")} last href="/saved">
            <span className="flex items-center gap-1 text-[13px] text-muted">
              {off.items.length ? formatSize(off.totalSize, lang) : t("لسه فاضية")}
              <Chevron />
            </span>
          </Row>
        </Group>

        <Group title={t("الأجهزة")}>
          <Row icon={<PhoneIcon />} label={sync.linked ? t("إدارة الأجهزة") : t("اربط جهاز تاني")} onClick={() => sync.open(sync.linked ? "manage" : "share")}>
            <Chevron />
          </Row>
          <Row icon={<LinkIcon />} label={t("عندي كود")} last onClick={() => sync.open("enter")}>
            <Chevron />
          </Row>
        </Group>

        <Group title={t("عن الموقع")}>
          <Row icon={<InfoIcon />} label={t("عن الموقع")} href="/about">
            <Chevron />
          </Row>
          <Row icon={<HeartIcon />} label={t("شارك الموقع")} onClick={shareSite}>
            <Chevron />
          </Row>
          <Row icon={<FlagIcon />} label={t("بلّغ عن مشكلة")} last externalHref={feedbackHref} external={!!FEEDBACK_URL}>
            <Chevron />
          </Row>
        </Group>

        <p className="text-center text-[11px] leading-4 text-muted/70">dosari-quran.com</p>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="mx-1 text-[13px] font-bold leading-[18px] text-muted">{title}</h2>
      <div className="overflow-hidden rounded-[18px] border border-line bg-surface">{children}</div>
    </section>
  );
}

function Row({
  icon,
  label,
  sub,
  last,
  href,
  externalHref,
  external,
  onClick,
  extra,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  last?: boolean;
  href?: string;
  externalHref?: string;
  external?: boolean;
  onClick?: () => void;
  extra?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const cls = `flex min-h-14 w-full items-center gap-3 px-3.5 py-1.5 text-start ${last ? "" : "border-b border-line"}`;
  const body = (
    <>
      <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-ink text-gold">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold leading-5">{label}</span>
        {sub && <span className="text-xs leading-4 text-muted">{sub}</span>}
      </span>
      {children}
    </>
  );
  if (href)
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  if (externalHref)
    return (
      <a href={externalHref} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={cls}>
        {body}
      </a>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {body}
      </button>
    );
  return (
    <div className={last ? "" : "border-b border-line"}>
      <div className="flex min-h-14 w-full items-center gap-3 px-3.5 py-1.5">{body}</div>
      {extra && <div className="flex justify-end px-3.5 pb-2.5">{extra}</div>}
    </div>
  );
}

function Seg<V extends string | number>({
  value,
  onChange,
  options,
  label,
}: {
  value: V | null;
  onChange: (v: V) => void;
  options: [V, React.ReactNode][];
  label?: (v: V) => string;
}) {
  return (
    <span role="radiogroup" className="flex flex-none rounded-xl border border-line bg-ink p-[3px]">
      {options.map(([v, text]) => {
        const on = v === value;
        return (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label?.(v)}
            onClick={() => onChange(v)}
            className={`flex h-[30px] items-center rounded-[9px] px-3 text-xs ${on ? "bg-accent font-bold text-[#fff] dark:text-accent-ink" : "font-semibold"}`}
          >
            {text}
          </button>
        );
      })}
    </span>
  );
}

function Toggle({ on, onClick, disabled, label }: { on: boolean; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`relative h-7 w-[46px] flex-none rounded-full transition-colors disabled:opacity-50 ${on ? "bg-accent" : "bg-line-strong"}`}
    >
      {/* مفتوح: الدايرة في الآخر (شمال في العربي، يمين في الإنجليزي) */}
      <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-all ${on ? "start-[21px]" : "start-[3px]"}`} />
    </button>
  );
}

const svg = { "aria-hidden": true, viewBox: "0 0 24 24", className: "h-[18px] w-[18px]", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const Chevron = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-none text-muted ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 6-6 6 6 6" />
  </svg>
);
const SunIcon = () => (
  <svg {...svg}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const GlobeIcon = () => (
  <svg {...svg}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z" />
  </svg>
);
const TypeIcon = () => (
  <svg {...svg}>
    <path d="M4 7V5h11v2M9.5 5v14M7 19h5" />
    <path d="M15 12v-1h6v1M18 11v8M16.5 19h3" />
  </svg>
);
const BellIcon = () => (
  <svg {...svg}>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
    <path d="M10 20a2 2 0 0 0 4 0" />
  </svg>
);
const MosqueIcon = () => (
  <svg {...svg}>
    <path d="M4 21V11a8 8 0 0 1 16 0v10M2 21h20M12 3v2M9 21v-5a3 3 0 0 1 6 0v5" />
  </svg>
);
const MicIcon = () => (
  <svg {...svg}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
const MoonIcon = () => (
  <svg {...svg}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </svg>
);
const BookIcon = () => (
  <svg {...svg}>
    <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
    <path d="M12 6.5v13" />
  </svg>
);
const GaugeIcon = () => (
  <svg {...svg}>
    <path d="M4 17a8 8 0 1 1 16 0" />
    <path d="m12 15 4-5" />
  </svg>
);
const DownIcon = () => (
  <svg {...svg}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />
  </svg>
);
const PhoneIcon = () => (
  <svg {...svg}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <path d="M11 18.5h2" />
  </svg>
);
const LinkIcon = () => (
  <svg {...svg}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
const InfoIcon = () => (
  <svg {...svg}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);
const HeartIcon = () => (
  <svg {...svg}>
    <path d="M12 20s-7-4.4-9-8.8C1.6 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.8 1.4-1.7 3-2.8 5-2.8 3.4 0 5.4 3.5 4 6.7C19 15.6 12 20 12 20Z" />
  </svg>
);
const FlagIcon = () => (
  <svg {...svg}>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </svg>
);

function UserIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" />
    </svg>
  );
}
