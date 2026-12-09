import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { RouteZone } from "@zoonk/learn/_components/route-line";
import { getExtracted } from "next-intl/server";
import {
  type OutlineChapter,
  OutlineChapterList,
  OutlineChapterRow,
  type OutlineParams,
  ZoneChapterNames,
} from "./outline-chapter-row";

function AreaChapters({
  chapters,
  courseId,
  numbers,
  params,
}: {
  chapters: OutlineChapter[];
  courseId: string;
  numbers: Map<string, number>;
  params: OutlineParams;
}) {
  return (
    <OutlineChapterList
      courseId={courseId}
      rows={chapters.map((chapter) => ({
        chapterId: chapter.id,
        row: (
          <OutlineChapterRow
            chapter={chapter}
            courseId={courseId}
            key={chapter.id}
            number={numbers.get(chapter.id) ?? 0}
            params={params}
          />
        ),
      }))}
    />
  );
}

/**
 * The exam's own subjects, in the course's order. A chapter core can't place in a subject yet isn't
 * listed: "chapters in no exam subject" is our data's gap, not the exam's.
 */
export async function AreaOutline({
  areas,
  courseId,
  outline,
  params,
}: {
  areas: ReadonlyMap<string, string>;
  courseId: string;
  outline: LibraryOutline;
  params: OutlineParams;
}) {
  const t = await getExtracted();
  const chapters = outline.levels.flatMap((band) => band.chapters);
  const numbers = new Map(chapters.map((chapter, index) => [chapter.id, index + 1]));
  const groups = Map.groupBy(chapters, (chapter) => areas.get(chapter.id) ?? null);
  const order = [...new Set(areas.values())].filter((area) => groups.has(area));

  const shared = { courseId, numbers, params };

  if (order.length <= 1) {
    return <AreaChapters chapters={chapters} {...shared} />;
  }

  return (
    <div className="max-w-column flex flex-col gap-2">
      {order.map((area, index) => {
        const areaChapters = groups.get(area) ?? [];

        return (
          <RouteZone
            aside={t("{count, plural, one {# chapter} other {# chapters}}", {
              count: areaChapters.length,
            })}
            closedDetail={<ZoneChapterNames chapters={areaChapters} />}
            key={area}
            open={index === 0}
            summary={area}
          >
            <AreaChapters chapters={areaChapters} {...shared} />
          </RouteZone>
        );
      })}
    </div>
  );
}
