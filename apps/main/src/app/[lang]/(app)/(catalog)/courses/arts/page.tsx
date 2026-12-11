import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { CategoryCoursesPage, getCategoryPageMetadata } from "../category-page";

export const generateMetadata = () => getCategoryPageMetadata("arts");

export default function CategoryCourses() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/courses/arts/page.tsx" />
      <CategoryCoursesPage category="arts" />
    </>
  );
}
