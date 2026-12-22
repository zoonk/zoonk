import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { getChapterHref, getLessonHref } from "@/lib/public/public-hrefs";
import { getLevelLabels } from "@/lib/public/public-labels";
import { listCourseLevels } from "@zoonk/core/library/courses/course-levels";
import { type CourseFormat, type CourseLevel } from "@zoonk/db/enums";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { ChevronDownIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type CourseTone } from "./course-tone";
import { OutlineArrival } from "./outline-arrival";
import { OutlineChapterHere, OutlineChapterNumber, OutlineLevelHere } from "./outline-here";
import { OutlineMore } from "./outline-more";

type Params = { brandSlug: string; courseSlug: string };
type RowParams = Params & { courseId: string; tone: CourseTone };
type OutlineChapter = LibraryOutline["levels"][number]["chapters"][number];

/** A group longer than this shows its first chapters and folds the rest behind a button. */
const LONG_GROUP = 15;
const FIRST_CHAPTERS = 6;

/** The outline's section on a course page, which a chapter's page points at. */
export const COURSE_OUTLINE_ID = "outline";

/** The id a chapter's place in the outline has, so its page can point at it. */
function getOutlineChapterId(number: number): string {
  return `chapter-${number}`;
}

/**
 * One chapter: its number on the course's color, its name (a link to its page) and its lessons (a
 * link to each), which fold under it; the first chapter's show.
 */
async function ChapterRow({
  chapter,
  number,
  params: { courseId, tone, ...params },
}: {
  chapter: OutlineChapter;
  number: number;
  params: RowParams;
}) {
  const t = await getExtracted();

  return (
    <div className="st-chapter" data-chapter id={getOutlineChapterId(number)}>
      <OutlineChapterNumber
        chapterId={chapter.id}
        courseId={courseId}
        number={String(number)}
        tone={tone}
      />
      <h3 className="st-chapter-name">
        <Link href={getChapterHref({ ...params, chapterSlug: chapter.slug })}>
          {chapter.title}
          <OutlineChapterHere chapterId={chapter.id} courseId={courseId} />
        </Link>
      </h3>

      {chapter.lessons.length > 0 && (
        <details open={number === 1}>
          <summary>
            {t("{count, plural, one {# lesson} other {# lessons}}", {
              count: chapter.lessons.length,
            })}
            <ChevronDownIcon aria-hidden="true" />
          </summary>
          <ol>
            {chapter.lessons.map((lesson) => (
              <li key={lesson.id}>
                <Link
                  href={getLessonHref({
                    ...params,
                    chapterSlug: chapter.slug,
                    lessonSlug: lesson.slug,
                  })}
                >
                  {lesson.title}
                </Link>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

type OutlineGroup = {
  chapters: { chapter: OutlineChapter; number: number }[];
  key: string;
  label: string | null;
  /** A level's group, which shows where the learner's plan is while its lesson isn't in a chapter. */
  level: CourseLevel | null;
  /** A level whose chapters aren't written yet: its name and when they are ready. */
  waiting: boolean;
};

async function ChapterRows({
  chapters,
  params,
}: {
  chapters: OutlineGroup["chapters"];
  params: RowParams;
}) {
  const t = await getExtracted();

  const rows = chapters.map(({ chapter, number }) => (
    <ChapterRow chapter={chapter} key={chapter.id} number={number} params={params} />
  ));

  if (chapters.length <= LONG_GROUP) {
    return rows;
  }

  return (
    <OutlineMore
      first={rows.slice(0, FIRST_CHAPTERS)}
      label={t("{count, plural, one {Show # more chapter} other {Show # more chapters}}", {
        count: chapters.length - FIRST_CHAPTERS,
      })}
    >
      {rows.slice(FIRST_CHAPTERS)}
    </OutlineMore>
  );
}

/** The chapters in the course's groups: an exam's own sections, else its levels when it has several. */
async function getOutlineGroups({
  areas,
  format,
  outline,
}: {
  areas: ReadonlyMap<string, string> | null;
  format: CourseFormat;
  outline: LibraryOutline;
}): Promise<OutlineGroup[]> {
  const levelLabels = await getLevelLabels({ audience: outline.audience });
  const chapters = outline.levels.flatMap((band) => band.chapters);
  const numbers = new Map(chapters.map((chapter, index) => [chapter.id, index + 1]));

  const numbered = (list: readonly OutlineChapter[]) =>
    list.map((chapter) => ({ chapter, number: numbers.get(chapter.id) ?? 0 }));

  if (areas) {
    const order = [...new Set(areas.values())];
    const grouped = Map.groupBy(chapters, (chapter) => areas.get(chapter.id) ?? null);

    if (order.filter((area) => grouped.has(area)).length > 1) {
      return order.flatMap((area) => {
        const list = grouped.get(area);

        return list
          ? [{ chapters: numbered(list), key: area, label: area, level: null, waiting: false }]
          : [];
      });
    }
  }

  const levels = listCourseLevels({ format, written: outline.levels.map((band) => band.level) });

  if (levels.length <= 1) {
    return [{ chapters: numbered(chapters), key: "all", label: null, level: null, waiting: false }];
  }

  return levels.map((level) => {
    const band = outline.levels.find((item) => item.level === level);

    return {
      chapters: numbered(band?.chapters ?? []),
      key: level,
      label: levelLabels[level],
      level,
      waiting: !band,
    };
  });
}

/** Every chapter and lesson, in its groups, every name in the page's HTML for search. */
export async function CourseOutline({
  areas,
  format,
  outline,
  ...params
}: RowParams & {
  areas: ReadonlyMap<string, string> | null;
  format: CourseFormat;
  outline: LibraryOutline;
}) {
  const t = await getExtracted();
  const groups = await getOutlineGroups({ areas, format, outline });

  return (
    <div className="st-outline">
      {groups.map((group) => (
        <div key={group.key}>
          {group.label && (
            <p className="st-outline-group">
              <b>
                {group.label}
                {group.level && <OutlineLevelHere courseId={params.courseId} level={group.level} />}
              </b>
              <span>
                {group.waiting
                  ? t({
                      description:
                        "Under the name of a course's level, such as Intermediate, whose chapters aren't listed yet: they are ready by the time a learner reaches that level.",
                      message: "Chapters are ready by the time you reach this level.",
                    })
                  : t("{count, plural, one {# chapter} other {# chapters}}", {
                      count: group.chapters.length,
                    })}
              </span>
            </p>
          )}

          <ChapterRows chapters={group.chapters} params={params} />
        </div>
      ))}
      <OutlineArrival />
    </div>
  );
}
