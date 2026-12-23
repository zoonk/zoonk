import { listBrandCourses } from "@zoonk/core/brands/courses/list-brand-courses";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { LearnLink } from "@zoonk/learn/learn-link";
import { type RouteProps } from "@zoonk/learner-web/i18n/route-props";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { readyOrMissing, toPageNumber } from "../page/dashboard-answer";
import { ListPages } from "../page/list-pages";
import { CourseList } from "./course-list";
import { NoCourses } from "./no-courses";

type Props = Pick<RouteProps, "searchParams">;

async function readCourses({ searchParams }: Props) {
  const { page } = await searchParams;

  const [courses, { subscribed }] = await Promise.all([
    listBrandCourses({ page: toPageNumber(page) }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return { ...courses, subscribed };
}

/** The courses a team has, or the ways to its first one. */
export async function Courses({ searchParams }: Props) {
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
export async function NewCourseAction({ searchParams }: Props) {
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
