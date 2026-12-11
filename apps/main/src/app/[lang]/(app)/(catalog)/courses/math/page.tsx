import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { CategoryCoursesPage, getCategoryPageMetadata } from "../category-page";

export const generateMetadata = () => getCategoryPageMetadata("math");

export default function CategoryCourses() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/courses/math/page.tsx" />
      <CategoryCoursesPage category="math" />
    </>
  );
}
