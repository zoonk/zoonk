import "server-only";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseHref } from "@/data/courses/course-href";
import { getLessonHref } from "@/lib/public/public-hrefs";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { getExtracted } from "next-intl/server";
import { type CatalogTreeNode } from "./catalog-tree";
import { getOutlineChapterId } from "./course-outline";

/** Up to this many lessons hang from the box; a longer chapter shows one fewer and a way to all. */
const MAX_NODES = 7;

/**
 * A chapter's lessons as the tree's nodes, each "number · minutes" over its title and a link to
 * its page; on a lesson's page its own node reads "This lesson".
 */
export async function getChapterLessonNodes({
  currentLessonId,
  params,
  route,
}: {
  currentLessonId: string | null;
  params: { brandSlug: string; courseSlug: string };
  route: Pick<LibraryChapterRoute, "chapter" | "number">;
}): Promise<CatalogTreeNode[]> {
  const t = await getExtracted("marketing");
  const { chapter, number } = route;
  const lessons = chapter.lessons;
  const shown = lessons.length > MAX_NODES ? lessons.slice(0, MAX_NODES - 1) : lessons;

  const nodes = await Promise.all(
    shown.map(async (lesson, index) => {
      const duration = await getTotalDurationLabel(lesson.estimatedMinutes);

      return {
        href: getLessonHref({ ...params, chapterSlug: chapter.slug, lessonSlug: lesson.slug }),
        id: lesson.id,
        kind:
          lesson.id === currentLessonId
            ? t("This lesson · {duration}", { duration })
            : t("{number} · {duration}", { duration, number: String(index + 1) }),
        words: lesson.title,
      };
    }),
  );

  if (shown.length === lessons.length) {
    return nodes;
  }

  return [
    ...nodes,
    {
      href: `${getCourseHref(params)}#${getOutlineChapterId(number)}`,
      id: "all",
      kind: t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.length }),
      words: t("All lessons"),
    },
  ];
}
