import { PageStyles } from "@zoonk/ui/page-styles";
import { CategoryCoursesPage, getCategoryPageMetadata } from "../category-page";

export const generateMetadata = () => getCategoryPageMetadata("exams");

export default function CategoryCourses() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/courses/exams/page.tsx" />
      <CategoryCoursesPage category="exams" />
    </>
  );
}
