/** بيتعمل من جديد مع كل صفحة: الصفحة الجديدة بتدخل بحركة هادية (globals.css: page-in) */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
