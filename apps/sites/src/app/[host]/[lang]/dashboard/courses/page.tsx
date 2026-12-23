import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { Courses, NewCourseAction } from "@zoonk/dashboard/courses/courses";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses">;

export default async function CoursesPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <Suspense fallback={null}>
          <NewCourseAction searchParams={searchParams} />
        </Suspense>
      }
      title={t("Courses")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Courses searchParams={searchParams} />
      </Suspense>
    </DashboardRootPage>
  );
}
