import { requireAdminRouteAccess } from "@/lib/admin-guard";
import "server-only";
import { getUserSearchWhere } from "@zoonk/core/users/user-search";
import { likePattern, prisma } from "@zoonk/db";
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

  const pattern = likePattern.contains(normalizeString(query));
  const params = new URLSearchParams({ search: query });

  const [users, courses, lessons, skills] = await Promise.all([
    prisma.orm.public.User.with((people) => {
      const matching = getUserSearchWhere({ search: query });
      return matching && people.where(matching);
    })
      .orderBy([(user) => user.name.asc(), (user) => user.id.asc()])
      .limit(RESULTS_PER_KIND)
      .select("email", "id", "name", "username")
      .all(),
    prisma.orm.public.Course.where((course) => course.normalizedTitle.like(pattern))
      .orderBy([(course) => course.title.asc(), (course) => course.id.asc()])
      .limit(RESULTS_PER_KIND)
      .select("id", "language", "title")
      .all(),
    prisma.orm.public.Lesson.where((lesson) => lesson.normalizedTitle.like(pattern))
      .orderBy([(lesson) => lesson.title.asc(), (lesson) => lesson.id.asc()])
      .limit(RESULTS_PER_KIND)
      .select("id", "language", "title")
      .include("homeChapter", (chapter) =>
        chapter.select("id").include("homeCourse", (course) => course.select("title")),
      )
      .all(),
    prisma.orm.public.Skill.where({ mergedIntoId: null })
      .where((skill) => skill.normalizedName.like(pattern))
      .orderBy([(skill) => skill.name.asc(), (skill) => skill.id.asc()])
      .limit(RESULTS_PER_KIND)
      .select("id", "language", "name")
      .all(),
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
