import "@/app/learner.css";

/** A lesson fills the screen, outside the company's own bar. */
export default function LessonLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return children;
}
