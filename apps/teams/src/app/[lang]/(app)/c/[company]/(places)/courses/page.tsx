import { CoursesPage } from "@/components/courses/shelf/courses-page";
import { Yours } from "@/components/courses/shelf/yours";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/courses">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Courses") };
}

export default function YourCoursesPage({ params }: Props) {
  return (
    <CoursesPage params={params} tab="yours">
      {(shelved) => <Yours params={params} {...shelved} />}
    </CoursesPage>
  );
}
