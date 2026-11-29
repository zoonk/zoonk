import { ChapterLessonRows } from "@/components/public/chapter-lesson-rows";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { PageSection } from "@zoonk/learn/_components/page";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { getExtracted } from "next-intl/server";

export async function ChapterLessons({
  params,
  route,
}: {
  params: { brandSlug: string; courseSlug: string };
  route: LibraryChapterRoute;
}) {
  const { chapter } = route;
  const minutes = chapter.lessons.reduce((sum, lesson) => sum + lesson.estimatedMinutes, 0);

  const t = await getExtracted();
  const durationLabel = await getTotalDurationLabel(minutes);

  const facts = [
    t("{count, plural, one {# lesson} other {# lessons}}", { count: chapter.lessons.length }),
    durationLabel,
  ];

  const titleId = `chapter-lessons-${chapter.id}`;

  return (
    <PageSection aria-labelledby={titleId} className="gap-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-section" id={titleId}>
          {t("Lessons")}
        </h2>
        <span className="text-muted-foreground font-mono text-xs tabular-nums">
          <FactSegments facts={facts} />
        </span>
      </div>

      <ChapterLessonRows chapter={chapter} className="-mb-3" params={params} />
    </PageSection>
  );
}
