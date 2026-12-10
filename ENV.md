# متغيرات الموقع (من غير قيم)

القيم نفسها **مش هنا ومش على GitHub**. محفوظة عند صاحب الموقع بس.

## على Cloudflare: بتتحط في مكانين

في **Workers & Pages → yasser-dosari → Settings**:

1. **Build → Variables and secrets** (وقت البناء): كل المتغيرات اللي في الجدول.
   البناء بيجهّز صفحات كتير مقدمًا، فمحتاج يقرا R2 والشيتات، والمتغيرات اللي بتبدأ بـ `NEXT_PUBLIC_` بتتكتب جوه كود المتصفح.
2. **Variables and Secrets** (وقت التشغيل): نفس القايمة بالظبط.

أي حاجة سرّية بتتحط من نوع **Secret**.

## القايمة

| المتغير | سرّي؟ | لازم؟ | ملاحظات |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | لأ | ✅ | `https://www.dosari-quran.com` |
| `AUDIO_BASE_URL` | لأ | ✅ | `https://media.dosari-quran.com` |
| `R2_ENDPOINT` | لأ | ✅ | |
| `R2_BUCKET` | لأ | ✅ | `audio` |
| `R2_ACCESS_KEY_ID` | ✅ | ✅ | |
| `R2_SECRET_ACCESS_KEY` | ✅ | ✅ | |
| `ADMIN_PASSWORD` | ✅ | ✅ | |
| `STATS_SALT` | ✅ | ✅ | **متغيرش قيمته أبدًا**، وإلا عدّ الزوار هيبدأ من الأول |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | لأ | ✅ | لازم يفضل هو هو، وإلا الاشتراكات في الإشعارات هتبطل |
| `VAPID_PRIVATE_KEY` | ✅ | ✅ | نفس الكلام |
| `VAPID_SUBJECT` | لأ | ✅ | |
| `CRON_SECRET` | ✅ | ✅ | نفس القيمة اللي في cron-job.org |
| `KV_REST_API_URL` | ✅ | ✅ | Upstash، للإحصائيات وربط الأجهزة |
| `KV_REST_API_TOKEN` | ✅ | ✅ | |
| `IMAMATE_SHEET_CSV_URL` | ✅ | ✅ | |
| `IMAMATE_RAMADAN_CSV_URL` | ✅ | ✅ | |
| `YOUTUBE_API_KEY` | ✅ | ⬜ | |
| `YOUTUBE_CHANNEL_ID` | لأ | ⬜ | |
| `NEXT_PUBLIC_MUSHAF_AUDIO_BASE` | لأ | ⬜ | |
| `NEXT_PUBLIC_DEMO_AUDIO_URL` | لأ | ⬜ | |
| `MP3QURAN_RECITER_ID` | لأ | ⬜ | لو مش موجود، الكود بيستخدم القيمة الافتراضية |

## مش محتاجينهم على Cloudflare

- `VERCEL_PROJECT_PRODUCTION_URL`: Vercel بيحطه لوحده.
- `KV_URL` و`KV_REDIS_URL` و`KV_REST_API_READ_ONLY_TOKEN`: الكود مش بيستخدمهم.

## على جهازك

`.env.local` زي ما هو. ومتحطش فيه `KV_*`، علشان تجاربك متتحسبش في الإحصائيات.
