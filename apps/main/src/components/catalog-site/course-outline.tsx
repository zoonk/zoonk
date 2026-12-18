import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { Link } from "@/i18n/navigation";
import { getChapterHref, getLessonHref } from "@/lib/public/public-hrefs";
import { getLevelLabels } from "@/lib/public/public-labels";
import { listCourseLevels } from "@zoonk/core/library/courses/course-levels";
import { type CourseFormat, type CourseLevel } from "@zoonk/db/enums";
import { ChevronRightIcon, MinusIcon, PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { OutlineArrival } from "./outline-arrival";
import { OutlineChapterHere, OutlineChapterNumber, OutlineLevelHere } from "./outline-here";
import { OutlineMore } from "./outline-more";

type Params = { brandSlug: string; courseSlug: string };
type CellParams = Params & { courseId: string };
type OutlineChapter = LibraryOutline["levels"][number]["chapters"][number];

/** A group longer than this shows its first chapters and folds the rest behind a button. */
const LONG_GROUP = 15;
const FIRST_CHAPTERS = 6;

/** Groups of this many chapters (an exam's sections) take a column each. */
const FOUR_COLUMNS = 4;

/** The outline's section on a course page, which the tree and a chapter's page point at. */
export const COURSE_OUTLINE_ID = "outline";

/** The id a chapter's place in the outline has, so its page and the tree can point at it. */
export function getOutlineChapterId(number: number): string {
  return `chapter-${number}`;
}

function twoDigits(number: number): string {
  return String(number).padStart(2, "0");
}

/**
 * One chapter: its number, its name (a link to its page) and every lesson (a link to each). On a
 * phone it's a row that opens, the first one open; on a laptop every list shows.
 */
async function ChapterCell({
  chapter,
  number,
  params: { courseId, ...params },
}: {
  chapter: OutlineChapter;
  number: number;
  params: CellParams;
}) {
  const t = await getExtracted();
  const chapterHref = getChapterHref({ ...params, chapterSlug: chapter.slug });

  const chapterNumber = (
    <OutlineChapterNumber chapterId={chapter.id} courseId={courseId} number={twoDigits(number)} />
  );

  const here = <OutlineChapterHere chapterId={chapter.id} courseId={courseId} />;

  // On a phone a press anywhere on the row opens it, so its chapter's page is the last line inside.
  // A link can't sit in the row that opens, so a laptop's head, whose name is the link, is its own.
  return (
    <details className="st-och" id={getOutlineChapterId(number)} open={number === 1}>
      <summary className="st-och-head">
        {chapterNumber}
        <h3 className="st-och-heading">
          <span className="st-och-title">
            {chapter.title}
            {here}
          </span>
        </h3>
        <span className="st-och-count">
          <span aria-hidden="true">{chapter.lessons.length}</span>
          <span className="sr-only">
            {t("{count, plural, one {# lesson} other {# lessons}}", {
              count: chapter.lessons.length,
            })}
          </span>
        </span>
        <PlusIcon aria-hidden="true" className="st-och-plus" />
        <MinusIcon aria-hidden="true" className="st-och-minus" />
      </summary>

      <div className="st-och-top">
        {chapterNumber}
        <h3 className="st-och-heading">
          <Link className="st-och-title" href={chapterHref}>
            {chapter.title}
            {here}
          </Link>
        </h3>
      </div>

      <div className="st-och-body">
        {chapter.lessons.length > 0 && (
          <ol className="st-och-lessons">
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
        )}
        <Link className="st-och-go" href={chapterHref}>
          {t("Go to the chapter")}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      </div>
    </details>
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

async function ChapterCells({
  chapters,
  params,
}: {
  chapters: OutlineGroup["chapters"];
  params: CellParams;
}) {
  const t = await getExtracted();

  const cells = chapters.map(({ chapter, number }) => (
    <ChapterCell chapter={chapter} key={chapter.id} number={number} params={params} />
  ));

  if (chapters.length <= LONG_GROUP) {
    return cells;
  }

  return (
    <OutlineMore
      first={cells.slice(0, FIRST_CHAPTERS)}
      label={t("{count, plural, one {Show # more chapter} other {Show # more chapters}}", {
        count: chapters.length - FIRST_CHAPTERS,
      })}
    >
      {cells.slice(FIRST_CHAPTERS)}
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

/**
 * Every chapter and lesson, on one screen at laptop width as the proof of what the course holds,
 * every name in the page's HTML for search. Groups get a hairline, a name and their size; four
 * chapters to a group (an exam's sections) take four columns.
 */
export async function CourseOutline({
  areas,
  courseId,
  format,
  outline,
  params,
}: {
  areas: ReadonlyMap<string, string> | null;
  courseId: string;
  format: CourseFormat;
  outline: LibraryOutline;
  params: Params;
}) {
  const t = await getExtracted();
  const groups = await getOutlineGroups({ areas, format, outline });

  const fourColumns =
    groups.length > 1 && groups.every((group) => group.chapters.length === FOUR_COLUMNS);

  return (
    <div className="st-outline" data-columns={fourColumns ? "4" : "3"}>
      {groups.map((group) => (
        <div className="st-ogroup" key={group.key}>
          {group.label && (
            <p className="st-ogroup-head">
              <b>
                {group.label}
                {group.level && <OutlineLevelHere courseId={courseId} level={group.level} />}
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

          {group.chapters.length > 0 && (
            <div className="st-ogrid">
              <ChapterCells chapters={group.chapters} params={{ ...params, courseId }} />
            </div>
          )}
        </div>
      ))}
      <OutlineArrival />
    </div>
  );
}
