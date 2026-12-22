import { CourseList } from "@/components/dashboard/courses/course-list";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { ListPages } from "@/components/dashboard/list-pages";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import { listBrandCourses } from "@zoonk/core/brands/courses/list-brand-courses";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses">;

async function Courses({ searchParams }: Pick<Props, "searchParams">) {
  const [t, query] = await Promise.all([getExtracted(), searchParams]);

  const { courses, page, pages } = readyOrMissing(
    await listBrandCourses({ page: toPageNumber(query.page) }),
  );

  if (courses.length === 0) {
    return <p className="text-muted-foreground">{t("Courses people take show up here.")}</p>;
  }

  return (
    <>
      <CourseList courses={courses} />
      <ListPages
        label={t("Pages of courses")}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/courses?page=${number}`}
      />
    </>
  );
}

export default async function CoursesPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <LearnLink
          className={buttonVariants({ size: "bar", variant: "outline" })}
          href="/dashboard/courses/new"
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t("New course")}
        </LearnLink>
      }
      title={t("Courses")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Courses searchParams={searchParams} />
      </Suspense>
    </DashboardRootPage>
  );
}
