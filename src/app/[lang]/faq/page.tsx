import type { Metadata } from "next";
import Link from "@/lib/i18n/nav";
import { FAQ, faqAnswerText, type FaqItem, type FaqShot } from "@/lib/faq";
import { langOf, pageMeta, type LangParams } from "@/lib/i18n/server";
import { siteUrl, whatsappChat } from "@/lib/site";
import { InstallCard } from "@/components/InstallCard";
import { NotificationsButton } from "@/components/NotificationsButton";
import { FaqHashOpen } from "./FaqHashOpen";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, "/faq", {
    title: "الأسئلة الشائعة",
    description: "إزاي تسمع، وتنزّل الموقع على موبايلك، وتفعّل الإشعارات، وتسمع من غير نت: خطوات بسيطة بالصور.",
  });
}

const DIGITS = "٠١٢٣٤٥٦٧٨٩";
const num = (n: number, en: boolean) => (en ? String(n) : String(n).replace(/\d/g, (d) => DIGITS[Number(d)]));

function Shot({ s, en }: { s: FaqShot; en: boolean }) {
  return (
    <figure className="flex w-full max-w-[340px] flex-col gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={s.src}
        width={s.w}
        height={s.h}
        alt={en ? s.alt.en : s.alt.ar}
        loading="lazy"
        decoding="async"
        className="h-auto w-full rounded-2xl border border-line bg-surface shadow-float"
      />
      {s.approx && (
        <figcaption className="text-[13px] leading-6 text-muted">
          {en ? "Approximate drawing: it may look a little different on your phone." : "رسم تقريبي: الشكل ممكن يختلف شوية حسب موبايلك."}
        </figcaption>
      )}
    </figure>
  );
}

function Answer({ it, en }: { it: FaqItem; en: boolean }) {
  const L = en ? "en" : "ar";
  return (
    <div className="flex flex-col gap-5 px-5 pb-6 pt-1 text-[17px] leading-8 sm:px-7">
      {it.intro && <p>{it.intro[L]}</p>}

      {it.widget === "install" && <InstallCard />}

      {it.steps && (
        <ol className="flex flex-col gap-4">
          {it.steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3">
              {/* نفس لون ورقم العلامات اللي على الصور */}
              <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8590C] text-[15px] font-bold text-white">
                {num(i + 1, en)}
              </span>
              <span>{s[L]}</span>
            </li>
          ))}
        </ol>
      )}

      {it.widget === "notify" && (
        <NotificationsButton
          label={en ? "Turn on notifications" : "فعّل الإشعارات"}
          className="inline-flex min-h-12 items-center gap-2 self-start rounded-full bg-accent px-6 font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        />
      )}

      {it.shots && (
        <div className="flex flex-wrap justify-center gap-5 sm:justify-start">
          {it.shots.map((s) => (
            <Shot key={s.src} s={s} en={en} />
          ))}
        </div>
      )}

      {it.note && <p className="rounded-2xl bg-fg/5 px-4 py-3 text-[16px] leading-7 text-muted">{it.note[L]}</p>}

      {it.links && (
        <div className="flex flex-wrap gap-3">
          {it.links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="inline-flex min-h-12 items-center rounded-full border border-line-strong px-5 font-semibold text-gold-soft transition-colors hover:border-gold/50"
            >
              {l.label[L]}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default async function FaqPage(props: { params: Promise<LangParams> }) {
  const params = await props.params;
  const en = langOf(params) === "en";
  const L = en ? "en" : "ar";

  // Google وChatGPT بيقروا الأسئلة والإجابات من هنا
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url: `${siteUrl}${en ? "/en" : ""}/faq`,
    mainEntity: FAQ.flatMap((g) =>
      g.items.map((it) => ({
        "@type": "Question",
        name: it.q[L],
        acceptedAnswer: { "@type": "Answer", text: faqAnswerText(it, L) },
      })),
    ),
  };

  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <FaqHashOpen />
      <article className="mx-auto flex max-w-3xl flex-col gap-10">
        <header className="flex flex-col gap-4">
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{en ? "Questions and help" : "الأسئلة الشائعة"}</h1>
          <p className="text-lg leading-9 text-muted">
            {en
              ? "Simple steps with pictures from the site. Tap any question to see the answer."
              : "خطوات بسيطة بالصور من الموقع نفسه. دوس على أي سؤال تظهرلك إجابته."}
          </p>
          <nav aria-label={en ? "Sections" : "الأقسام"} className="flex flex-wrap gap-2">
            {FAQ.map((g) => (
              <a
                key={g.id}
                href={`#${g.id}`}
                className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[15px] font-semibold transition-colors hover:border-gold/50"
              >
                {g.title[L]}
              </a>
            ))}
          </nav>
        </header>

        {FAQ.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className="flex scroll-mt-28 flex-col gap-4">
            <h2 id={`${g.id}-title`} className="font-display text-3xl font-bold text-gold-soft">
              {g.title[L]}
            </h2>
            <div className="flex flex-col gap-3">
              {g.items.map((it) => (
                <details key={it.id} id={it.id} className="group scroll-mt-28 rounded-3xl border border-line bg-surface open:border-gold/40">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[18px] font-semibold leading-8 sm:px-7 [&::-webkit-details-marker]:hidden">
                    <span>{it.q[L]}</span>
                    <span
                      aria-hidden
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fg/5 text-xl leading-none transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <Answer it={it} en={en} />
                </details>
              ))}
            </div>
          </section>
        ))}

        <section className="glass-card flex flex-col gap-4 rounded-3xl p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold">{en ? "Didn’t find your answer?" : "لسه مش لاقي إجابة؟"}</h2>
          <p className="leading-8 text-muted">
            {en ? "Send us your question and we’ll reply, God willing." : "ابعتلنا سؤالك وهنرد عليك إن شاء الله."}
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={whatsappChat}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center rounded-full bg-accent px-6 font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              {en ? "Message us on WhatsApp" : "كلّمنا على واتساب"}
            </a>
            <Link
              href="/contact"
              className="inline-flex min-h-12 items-center rounded-full border border-line-strong px-6 font-semibold text-gold-soft transition-colors hover:border-gold/50"
            >
              {en ? "Contact us" : "تواصل معنا"}
            </Link>
          </div>
        </section>
      </article>
    </>
  );
}
