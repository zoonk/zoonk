import { PageStyles } from "@zoonk/ui/page-styles";
import { CategoryCoursesPage, getCategoryPageMetadata } from "../category-page";

export const generateMetadata = () => getCategoryPageMetadata("society");

export default function CategoryCourses() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/courses/society/page.tsx" />
      <CategoryCoursesPage category="society" />
    </>
  );
}
