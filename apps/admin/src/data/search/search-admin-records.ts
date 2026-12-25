import { requireAdminRouteAccess } from "@/lib/admin-guard";
import "server-only";
import { getUserSearchWhere } from "@zoonk/core/users/user-search";
import { asc, db } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { normalizeString } from "@zoonk/utils/string";
import { type Route } from "next";

const RESULTS_PER_KIND = 5;

type SearchItem = { detail: string; href: Route; label: string };

function resultGroup({ href, items, label }: { href: Route; items: SearchItem[]; label: string }) {
  if (items.length < RESULTS_PER_KIND) {
    return { items, label };
  }

  return {
    items: [...items, { detail: "", href, label: `All matching ${label.toLowerCase()}` }],
    label,
  };
}

export async function searchAdminRecords(query: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const normalizedTitle = { like: `%${escapeLike(normalizeString(query))}%` };
  const params = new URLSearchParams({ search: query });

  const [users, courses, lessons, skills] = await Promise.all([
    db.query.users.findMany({
      limit: RESULTS_PER_KIND,
      orderBy: (row) => [asc(row.name), asc(row.id)],
      where: getUserSearchWhere({ search: query }),
    }),
    db.query.courses.findMany({
      columns: { landingPage: false },
      limit: RESULTS_PER_KIND,
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: { normalizedTitle },
    }),
    db.query.lessons.findMany({
      columns: { spec: false, summary: false },
      limit: RESULTS_PER_KIND,
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: { normalizedTitle },
      with: { homeChapter: { columns: {}, with: { homeCourse: { columns: { title: true } } } } },
    }),
    db.query.skills.findMany({
      limit: RESULTS_PER_KIND,
      orderBy: (row) => [asc(row.name), asc(row.id)],
      where: {
        mergedIntoId: { isNull: true },
        normalizedName: { like: `%${escapeLike(normalizeString(query))}%` },
      },
    }),
  ]);

  return [
    resultGroup({
      href: `/users?${params}`,
      items: users.map((user) => ({
        detail: user.name || user.username ? user.email : "",
        href: `/users/${user.id}` as const,
        label: user.name || user.username || user.email,
      })),
      label: "Users",
    }),
    resultGroup({
      href: `/courses?${params}`,
      items: courses.map((course) => ({
        detail: course.language,
        href: `/courses/${course.id}` as const,
        label: course.title,
      })),
      label: "Courses",
    }),
    resultGroup({
      href: `/lessons?${params}`,
      items: lessons.map((lesson) => ({
        detail: [lesson.homeChapter?.homeCourse?.title, lesson.language]
          .filter(Boolean)
          .join(FACT_SEPARATOR),
        href: `/lessons/${lesson.id}` as const,
        label: lesson.title,
      })),
      label: "Lessons",
    }),
    resultGroup({
      href: `/skills?${params}`,
      items: skills.map((skill) => ({
        detail: skill.language,
        href: `/skills/${skill.id}` as const,
        label: skill.name,
      })),
      label: "Skills",
    }),
  ];
}
