import { Amiri, Amiri_Quran, Aref_Ruqaa, IBM_Plex_Sans_Arabic } from "next/font/google";

// الخطوط بتتحمّل من موقعنا نفسه (next/font) بدل Google Fonts: مبتعطلش ظهور الصفحة، والنص بيظهر على طول
// latin عشان النسخة الإنجليزي (IBM Plex و Amiri فيهم حروف لاتيني بنفس الروح)
// الموقع ولوحة التحكم بيستخدموا نفس الخطوط من هنا
export const amiri = Amiri({ subsets: ["arabic", "latin"], weight: ["400", "700"], display: "swap", variable: "--font-amiri" });
export const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600"], display: "swap", variable: "--font-plex" });
// خطوط صفحات معيّنة: بتتحمّل بس في الصفحات اللي بتستخدمها
export const amiriQuran = Amiri_Quran({ subsets: ["arabic"], weight: "400", display: "swap", variable: "--font-amiri-quran", preload: false });
export const ruqaa = Aref_Ruqaa({ subsets: ["arabic"], weight: "700", display: "swap", variable: "--font-ruqaa", preload: false });

export const fontVars = `${amiri.variable} ${plex.variable} ${amiriQuran.variable} ${ruqaa.variable}`;
