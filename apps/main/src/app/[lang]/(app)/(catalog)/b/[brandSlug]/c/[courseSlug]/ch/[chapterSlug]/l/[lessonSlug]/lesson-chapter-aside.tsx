import { ChapterLessonRows } from "@/components/public/chapter-lesson-rows";
import { type LibraryLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { Link } from "@/i18n/navigation";
import { getChapterHref } from "@/lib/public/public-hrefs";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { getExtracted } from "next-intl/server";

export async function LessonChapterAside({
  params,
  route,
}: {
  params: { brandSlug: string; courseSlug: string };
  route: LibraryLessonRoute;
}) {
  const { chapter, course, lesson, number, total } = route;
  const minutes = chapter.lessons.reduce((sum, item) => sum + item.estimatedMinutes, 0);

  const t = await getExtracted();
  const durationLabel = await getTotalDurationLabel(minutes);
  const titleId = `lesson-chapter-${lesson.id}`;

  const facts = [
    t("Chapter {number} of {total}", { number: String(number), total: String(total) }),
    t("{count, plural, one {# lesson} other {# lessons}}", { count: chapter.lessons.length }),
    durationLabel,
  ];

  return (
    // The column's first line sits on the page bar's line ("‹ A very small world"), 8px above its padding.
    <section
      aria-labelledby={titleId}
      className="-mt-2 flex flex-col gap-3"
      data-subject={getSubject(course.categories)}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-reading leading-snug font-semibold" id={titleId}>
          <Link
            className="focus-visible:ring-ring/50 hit-area relative rounded-md outline-none hover:underline hover:underline-offset-4 focus-visible:ring-[3px]"
            href={getChapterHref({ ...params, chapterSlug: chapter.slug })}
            prefetch
          >
            {chapter.title}
          </Link>
        </h2>

        <p className="text-muted-foreground font-mono text-xs tabular-nums">
          <FactSegments facts={facts} />
        </p>
      </div>

      <ChapterLessonRows chapter={chapter} currentLessonId={lesson.id} params={params} />
    </section>
  );
}
