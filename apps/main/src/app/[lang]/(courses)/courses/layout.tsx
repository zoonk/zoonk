/** Explore courses and each subject's page are written whole before they're served. */
export const ensureStatic = "navigation";

export default function CoursesLayout({ children }: LayoutProps<"/[lang]/courses">) {
  return children;
}
