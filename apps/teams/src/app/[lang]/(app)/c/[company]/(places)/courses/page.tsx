import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { BookOpenIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Courses") };
}

async function Courses({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "courses" })]);
  return <EmptyPlace icon={BookOpenIcon} title={t("No courses yet")} />;
}

export default async function CoursesPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage title={t("Courses")}>
      <Suspense fallback={null}>
        <Courses params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
