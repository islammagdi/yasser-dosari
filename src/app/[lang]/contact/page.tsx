import type { Metadata } from "next";
import Link from "@/lib/i18n/nav";
import { CONTACT_EMAIL, FEEDBACK_URL, INSTAGRAM, WHATSAPP_CHANNEL, WHATSAPP_NUMBER, feedbackHref, whatsappChat } from "@/lib/site";
import { langOf, pageMeta, type LangParams } from "@/lib/i18n/server";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  const en = langOf(params) === "en";
  return pageMeta(params, "/contact", {
    title: en ? "Contact" : "تواصل معنا",
    description: en
      ? "Who runs this volunteer site for Sheikh Yasser Al-Dosari’s recitations, and how to reach us: Instagram, WhatsApp and email."
      : "مين ورا موقع تلاوات الشيخ ياسر الدوسري التطوعي، وطرق التواصل: إنستجرام وواتساب والبريد.",
  });
}

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

/** +201140187813 ← ‎+20 114 018 7813 */
const phoneLabel = `+${WHATSAPP_NUMBER.slice(0, 2)} ${WHATSAPP_NUMBER.slice(2, 5)} ${WHATSAPP_NUMBER.slice(5, 8)} ${WHATSAPP_NUMBER.slice(8)}`;

const icons = {
  instagram: (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  ),
  whatsapp: (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3a.5.5 0 0 0 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3Z" />
    </svg>
  ),
  channel: (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  ),
  mail: (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  ),
  idea: (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" />
    </svg>
  ),
};

function Card({ href, icon, title, value, action, newTab = true }: { href: string; icon: React.ReactNode; title: string; value: string; action: string; newTab?: boolean }) {
  return (
    <a
      href={href}
      {...(newTab ? ext : {})}
      className="glass-card group flex items-center gap-4 rounded-3xl p-5 transition-colors hover:border-gold/50"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gold/15 text-gold">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold">{title}</span>
        <span dir="ltr" className="truncate text-start text-[15px] text-muted [unicode-bidi:plaintext]">
          {value}
        </span>
      </span>
      <span className="shrink-0 rounded-full border border-line-strong px-4 py-2 text-sm font-semibold text-gold-soft transition-colors group-hover:border-gold/50">
        {action}
      </span>
    </a>
  );
}

const TEXT = {
  ar: {
    h1: "تواصل معنا",
    lead: "سؤال، اقتراح، تسجيل نادر للشيخ، أو مجرد كلمة طيبة: كل الطرق هنا.",
    whoTitle: "مين ورا الموقع",
    name: "إسلام مجدي",
    role: "مصمم واجهات وتجربة مستخدم (UX/UI) · مصر",
    bio: [
      "محبّ لتلاوات الشيخ ياسر الدوسري ومتابع لها من سنين، وشغوف بجمع تلاواته ومقاطعه النادرة.",
      "من هنا بدأت فكرة الموقع: مكان واحد يلاقي فيه كل محب للشيخ تلاواته من الحرم بسهولة، مجانًا، وبتجربة مريحة على الموبايل والكمبيوتر.",
    ],
    niyyah: "الموقع لوجه الله، من غير أي هدف للربح، وهيفضل مجاني دايمًا إن شاء الله. وأرجو إن كل تلاوة تتسمع منه تكون صدقة جارية عني وعن أهل بيتي، فافتكرونا بدعوة.",
    official: "الموقع جهد تطوعي شخصي، ولا يتبع الشيخ ولا رئاسة الشؤون الدينية ولا أي جهة رسمية.",
    follow: "تابع الموقع",
    reach: "راسلني",
    ig: "إنستجرام",
    igAction: "تابِع",
    channel: "قناة واتساب",
    channelValue: "كل تلاوة جديدة توصلك",
    channelAction: "انضم",
    wa: "واتساب",
    waAction: "راسلني",
    mail: "البريد",
    mailAction: "اكتب",
    form: "نموذج الاقتراحات",
    formValue: "اقتراح ميزة أو الإبلاغ عن مشكلة",
    formAction: "افتح",
    rareTitle: "عندك تسجيل نادر للشيخ؟",
    rare: "لو عندك تلاوة أو مقطع للشيخ مش موجود على الموقع، ابعته على واتساب مع أي معلومة تعرفها عنه (الصلاة والتاريخ)، وبإذن الله يتضاف وينتفع بيه الناس.",
    rareAction: "ابعت التسجيل",
    rareMsg: "السلام عليكم، عندي تسجيل للشيخ ياسر الدوسري مش موجود على الموقع:",
    back: "العودة إلى الرئيسية",
  },
  en: {
    h1: "Contact",
    lead: "A question, a suggestion, a rare recording of the Sheikh, or just a kind word: every way to reach us is here.",
    whoTitle: "Who runs this site",
    name: "Eslam Magdy",
    role: "UX/UI designer · Egypt",
    bio: [
      "A long-time listener of Sheikh Yasser Al-Dosari, with a passion for collecting his recitations and rare clips.",
      "That is where this site began: one place where anyone who loves the Sheikh’s recitation can find his prayers from the Grand Mosque easily, for free, with a comfortable experience on phone and desktop.",
    ],
    niyyah: "This site is for the sake of Allah, with no profit motive, and it will always stay free, God willing. I hope every recitation heard here is an ongoing charity (sadaqah jariyah) for me and my family, so please remember us in your prayers.",
    official: "This is a personal volunteer effort. It is not affiliated with the Sheikh, the General Presidency for the Affairs of the Two Holy Mosques, or any official body.",
    follow: "Follow the site",
    reach: "Reach me",
    ig: "Instagram",
    igAction: "Follow",
    channel: "WhatsApp channel",
    channelValue: "Get every new recitation",
    channelAction: "Join",
    wa: "WhatsApp",
    waAction: "Message",
    mail: "Email",
    mailAction: "Write",
    form: "Suggestions form",
    formValue: "Suggest a feature or report a problem",
    formAction: "Open",
    rareTitle: "Have a rare recording of the Sheikh?",
    rare: "If you have a recitation or clip of the Sheikh that isn’t on the site, send it on WhatsApp with anything you know about it (the prayer and the date), and God willing it will be added for everyone to benefit.",
    rareAction: "Send the recording",
    rareMsg: "Assalamu alaikum, I have a recording of Sheikh Yasser Al-Dosari that isn’t on the site:",
    back: "Back to home",
  },
};

export default async function ContactPage(props: { params: Promise<LangParams> }) {
  const params = await props.params;
  const s = TEXT[langOf(params) === "en" ? "en" : "ar"];
  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern" />
      <article className="mx-auto flex max-w-3xl flex-col gap-12">
        <header className="flex flex-col gap-4">
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">{s.h1}</h1>
          <p className="text-lg leading-9 text-muted">{s.lead}</p>
        </header>

        <section aria-labelledby="who-title" className="glass-card flex flex-col gap-5 rounded-3xl p-6 sm:p-8">
          <h2 id="who-title" className="font-display text-2xl font-bold text-gold-soft">
            {s.whoTitle}
          </h2>
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/eslam.jpg"
              alt={s.name}
              width={96}
              height={96}
              loading="lazy"
              className="h-20 w-20 shrink-0 rounded-full object-cover ring-2 ring-gold/40 sm:h-24 sm:w-24"
            />
            <div className="flex flex-col gap-1">
              <p className="text-xl font-semibold">{s.name}</p>
              <p className="text-[15px] text-muted">{s.role}</p>
            </div>
          </div>
          {s.bio.map((p) => (
            <p key={p} className="text-[17px] leading-9 text-text/90">
              {p}
            </p>
          ))}
          <blockquote lang="ar" dir="rtl" className="border-s-2 border-gold/50 ps-4 font-display text-2xl leading-loose text-gold-soft">
            إِنَّمَا الإنسانُ أثَرٌ، فَأَحْسِنُوا أَثَرَكُمْ
          </blockquote>
          <p className="rounded-2xl bg-gold/10 px-4 py-3.5 text-[16px] leading-8 text-text/90">{s.niyyah}</p>
          <p className="border-t border-fg/10 pt-4 text-[15px] leading-7 text-muted">{s.official}</p>
        </section>

        <section aria-labelledby="follow-title" className="flex flex-col gap-4">
          <h2 id="follow-title" className="font-display text-2xl font-bold text-gold-soft">
            {s.follow}
          </h2>
          <div className="flex flex-col gap-3">
            <Card href={INSTAGRAM.url} icon={icons.instagram} title={s.ig} value={`@${INSTAGRAM.handle}`} action={s.igAction} />
            <Card href={WHATSAPP_CHANNEL} icon={icons.channel} title={s.channel} value={s.channelValue} action={s.channelAction} />
          </div>
        </section>

        <section aria-labelledby="reach-title" className="flex flex-col gap-4">
          <h2 id="reach-title" className="font-display text-2xl font-bold text-gold-soft">
            {s.reach}
          </h2>
          <div className="flex flex-col gap-3">
            <Card href={whatsappChat} icon={icons.whatsapp} title={s.wa} value={phoneLabel} action={s.waAction} />
            <Card href={`mailto:${CONTACT_EMAIL}`} icon={icons.mail} title={s.mail} value={CONTACT_EMAIL} action={s.mailAction} newTab={false} />
            <Card href={feedbackHref} icon={icons.idea} title={s.form} value={s.formValue} action={s.formAction} newTab={!!FEEDBACK_URL} />
          </div>
        </section>

        <section aria-labelledby="rare-title" className="flex flex-col gap-4 rounded-3xl border border-gold/30 bg-gold/5 p-6 sm:p-8">
          <h2 id="rare-title" className="font-display text-2xl font-bold text-gold-soft">
            {s.rareTitle}
          </h2>
          <p className="text-[17px] leading-9 text-text/90">{s.rare}</p>
          <a
            href={`${whatsappChat}?text=${encodeURIComponent(s.rareMsg)}`}
            {...ext}
            className="self-start rounded-full bg-accent px-6 py-3 font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            {s.rareAction}
          </a>
        </section>

        <Link
          href="/"
          className="self-start rounded-full border border-line-strong px-6 py-3 font-semibold text-gold-soft transition-colors hover:border-gold/50"
        >
          {s.back}
        </Link>
      </article>
    </>
  );
}
