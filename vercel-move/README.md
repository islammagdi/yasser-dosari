# الرابط القديم (yasser-dosari.vercel.app)

صفحة تحويل ثابتة بتتنشر على مشروع Vercel القديم بدل الموقع كله، فمبتستهلكش أي CPU (من غير functions):

- أي صفحة على الرابط القديم بتنقل الزائر لنفس الصفحة على `www.dosari-quran.com`، ومعاه بياناته (نفس صيغة `src/lib/domainMove.ts`).
- الملفات الثابتة (الخريطة، robots، التقويم، الأيقونات) بتتحوّل بـ redirect عادي.
- `sw.js` بيمسح كاش الموقع القديم، ويفضل يعرض الإشعارات للي اشتركوا من الرابط القديم.

إعداد Vercel: Settings ← Build and Deployment ← Framework Preset: **Other**، Root Directory: **vercel-move**، من غير Build Command.
