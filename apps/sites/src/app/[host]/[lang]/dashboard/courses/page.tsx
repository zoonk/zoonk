import { CourseList } from "@/components/dashboard/courses/course-list";
import { NoCourses } from "@/components/dashboard/courses/no-courses";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { ListPages } from "@/components/dashboard/list-pages";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import { listBrandCourses } from "@zoonk/core/brands/courses/list-brand-courses";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses">;

async function readCourses({ searchParams }: Pick<Props, "searchParams">) {
  const { page } = await searchParams;

  const [courses, { subscribed }] = await Promise.all([
    listBrandCourses({ page: toPageNumber(page) }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return { ...courses, subscribed };
}

async function Courses({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { courses, page, pages, subscribed }] = await Promise.all([
    getExtracted(),
    readCourses({ searchParams }),
  ]);

  if (courses.length === 0) {
    return subscribed ? (
      <NoCourses />
    ) : (
      <p className="text-muted-foreground">{t("Courses people take show up here.")}</p>
    );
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

/** An empty list has its own ways to the first one. */
async function NewCourseAction({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { courses, subscribed }] = await Promise.all([
    getExtracted(),
    readCourses({ searchParams }),
  ]);

  return courses.length > 0 || !subscribed ? (
    <LearnLink className={buttonVariants({ variant: "outline" })} href="/dashboard/courses/new">
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t("New course")}
    </LearnLink>
  ) : null;
}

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
