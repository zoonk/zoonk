import { CoursesPage, getCoursesMetadata } from "@/components/pages/courses-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getCoursesMetadata();

export default function Page() {
  return <CoursesPage currency={DEFAULT_CURRENCY} />;
}
