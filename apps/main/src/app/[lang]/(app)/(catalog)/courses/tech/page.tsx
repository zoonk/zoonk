import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { CategoryCoursesPage, getCategoryPageMetadata } from "../category-page";

export const generateMetadata = () => getCategoryPageMetadata("tech");

export default function CategoryCourses() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/courses/tech/page.tsx" />
      <CategoryCoursesPage category="tech" />
    </>
  );
}
