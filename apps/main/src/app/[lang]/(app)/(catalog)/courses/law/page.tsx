import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { CategoryCoursesPage, getCategoryPageMetadata } from "../category-page";

export const generateMetadata = () => getCategoryPageMetadata("law");

export default function CategoryCourses() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/courses/law/page.tsx" />
      <CategoryCoursesPage category="law" />
    </>
  );
}
