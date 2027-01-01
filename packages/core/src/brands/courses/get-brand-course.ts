import "server-only";
import {
  type MindMapStructure,
  mindMapStructureSchema,
} from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import {
  type CourseLevel,
  type Filter,
  type GenerationStatus,
  asc,
  db,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type LeftOutPage, listLeftOutPages } from "../draft-asks/list-left-out-pages";
import { toCourseLine } from "../lessons/_utils/course-line";
import { PICTURED_VIDEO } from "../material/page-video";
import {
  type LessonNumbers,
  NUMBERS_DAYS,
  countLessonNumbers,
} from "../numbers/_utils/lesson-numbers";
import { UNWRITTEN, readLessonStates } from "./_utils/read-lesson-states";
import { type CourseOnPage, readOnPage } from "./_utils/read-on-page";
import { type LessonState } from "./lesson-state";

export type OutlineLesson = {
  /** What people read about it before they start. */
  description: string;
  /** Our AI has something to write it from: pages the company gave, or the lesson it says again. */
  hasMaterial: boolean;
  /** One of its pages has a video our AI looks at too, so writing it costs about twice as much. */
  hasVideo: boolean;
  /** A change someone proposed to it waits for an admin. */
  hasWaiting: boolean;
  id: string;
  /** What visitors did over the last `NUMBERS_DAYS`. Null until it's live on the page. */
  counts: Pick<LessonNumbers, "embedded" | "finished" | "opened" | "wentOn"> | null;
  /** Another course has it, or the page by itself, so taking it out of this one deletes nothing. */
  isElsewhere: boolean;
  /** In a translation: false until there's one in this language, and shows the original's. */
  isNamed: boolean;
  /** In a translation: the lesson of the original it says again. */
  originalId: string | null;
  state: LessonState;
  /** People find it on the page without this course too. */
  stays: boolean;
  title: string;
};

export type OutlineChapter = {
  /** Its place's area and level, which moving chapters keeps. */
  area: string | null;
  description: string;
  id: string;
  /** In a translation: false until it has a name in this language, and shows the original's. */
  isNamed: boolean;
  lessons: OutlineLesson[];
  level: CourseLevel;
  /** The map people can open after the chapter, once someone asked for it. */
  map: { hasPicture: boolean; id: string; structure: MindMapStructure } | null;
  /** In a translation: the chapter of the original it says again. */
  originalId: string | null;
  title: string;
};

export type BrandCourseDetail = {
  chapters: OutlineChapter[];
  description: string;
  id: string;
  language: string;
  /** Pages of its material that no lesson is from, until it's live. */
  leftOut: LeftOutPage[];
  /** What someone has by the end of a course on the page. */
  line: string | null;
  /** What people need before it, in a sentence. */
  needs: string | null;
  /** Null for a course only the team opens. */
  onPage: CourseOnPage | null;
  /** Whether its lessons are named; `failed` can be asked for again when it's the team's. */
  outline: "failed" | "ready" | "writing";
  teamOnly: boolean;
  title: string;
};

function toOutline(status: GenerationStatus | null): BrandCourseDetail["outline"] {
  if (status === null || status === "completed") {
    return "ready";
  }

  return status === "failed" ? "failed" : "writing";
}

type MapRow = { id: string; imageUrl: string | null; status: GenerationStatus; structure: unknown };

function toMap(row: MapRow | null): OutlineChapter["map"] {
  const structure = mindMapStructureSchema.safeParse(row?.structure);

  return row?.status === "completed" && structure.success
    ? { hasPicture: row.imageUrl !== null, id: row.id, structure: structure.data }
    : null;
}

const IS_FOUND = {
  academyCourse: { hiddenAt: { isNull: true }, position: { isNotNull: true } },
  archivedAt: { isNull: true },
} satisfies Filter<"courses">;

const LESSON = {
  columns: { contentStatus: true, description: true, id: true, originalId: true, title: true },
  with: {
    chapters: {
      columns: { chapterId: true },
      where: { chapter: { courses: { course: { archivedAt: { isNull: true } } } } },
      with: {
        chapter: {
          columns: {},
          with: { courses: { columns: { courseId: true }, where: { course: IS_FOUND } } },
        },
      },
    },
    sources: {
      columns: { sourceId: true },
      with: {
        source: {
          columns: {},
          extras: {
            hasVideo: ({ extractedText }: typeof tables.sources) =>
              sql<boolean>`coalesce(position(${PICTURED_VIDEO} in ${extractedText}) > 0, false)`,
          },
        },
      },
    },
  },
} as const;

const OUTLINE = {
  orderBy: (row: typeof tables.courseChapters) => [asc(row.level), asc(row.position)],
  with: {
    chapter: {
      with: {
        lessons: { orderBy: { position: "asc" }, with: { lesson: LESSON } },
        mindMap: { columns: { id: true, imageUrl: true, status: true, structure: true } },
      },
    },
  },
} as const;

function findCourse({ id, organizationId }: { id: string; organizationId: string }) {
  return db.query.courses.findFirst({
    where: { archivedAt: { isNull: true }, id, organizationId, userId: { isNull: true } },
    with: { academyCourse: true, courseChapters: OUTLINE },
  });
}

type Course = NonNullable<Awaited<ReturnType<typeof findCourse>>>;

type Outlined = Omit<OutlineChapter, "lessons"> & {
  lessons: Omit<OutlineLesson, "counts" | "hasWaiting" | "state">[];
};

type Lesson = Course["courseChapters"][number]["chapter"]["lessons"][number]["lesson"];

const toLesson = (
  { chapters, description, id, originalId, sources, title }: Lesson,
  courseId: string,
) => ({
  description,
  hasMaterial: sources.length > 0 || originalId !== null,
  hasVideo: sources.some(({ source }) => source.hasVideo),
  id,
  isElsewhere: chapters.length > 1,
  isNamed: true,
  originalId,
  stays: chapters.some(({ chapter }) => chapter.courses.some((row) => row.courseId !== courseId)),
  title,
});

function toOutlined({
  area,
  chapter,
  courseId,
  level,
}: Course["courseChapters"][number]): Outlined {
  return {
    area,
    description: chapter.description,
    id: chapter.id,
    isNamed: true,
    lessons: chapter.lessons.map(({ lesson }) => toLesson(lesson, courseId)),
    level,
    map: toMap(chapter.mindMap),
    originalId: chapter.originalId,
    title: chapter.title,
  };
}

/**
 * A translation as its team sees it: every chapter and lesson people open in the original, in its
 * order, each as this language says it. What nobody said yet keeps the original's id and words.
 */
async function readTranslated(course: Course, originalId: string): Promise<Outlined[]> {
  const [original, said] = await Promise.all([
    findCourse({ id: originalId, organizationId: course.organizationId ?? "" }),
    db.query.lessons.findMany({
      ...LESSON,
      orderBy: { id: "asc" },
      where: {
        chapters: { chapter: { courses: { course: { archivedAt: { isNull: true } } } } },
        language: course.language,
        original: { chapters: { chapter: { courses: { courseId: originalId } } } },
      },
    }),
  ]);

  const own = course.courseChapters.map((row) => toOutlined(row));
  const lessons = new Map(said.map((lesson) => [lesson.originalId, toLesson(lesson, course.id)]));

  return (original?.courseChapters ?? []).map((row) => {
    const { chapter } = row;
    const named = own.find((each) => each.originalId === chapter.id);

    return {
      ...(named ?? { ...toOutlined(row), id: chapter.id, isNamed: false, map: null }),
      lessons: chapter.lessons
        .filter(({ lesson }) => lesson.contentStatus === "completed")
        .map(
          ({ lesson }) =>
            lessons.get(lesson.id) ?? {
              ...toLesson(lesson, originalId),
              isNamed: false,
              originalId: lesson.id,
            },
        ),
      originalId: chapter.id,
    };
  });
}

const listUsedPages = ({ courseChapters }: Course): string[] =>
  courseChapters.flatMap(({ chapter }) =>
    chapter.lessons.flatMap(({ lesson }) => lesson.sources.map(({ sourceId }) => sourceId)),
  );

export async function getBrandCourse({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { course: BrandCourseDetail; status: "ready"; subscribed: boolean }> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId: id } = reader;
  const course = isUuid(courseId) ? await findCourse({ id: courseId, organizationId: id }) : null;

  if (!course) {
    return { status: "notFound" };
  }

  const { academyCourse } = course;

  const chapters = academyCourse?.originalId
    ? await readTranslated(course, academyCourse.originalId)
    : course.courseChapters.map((row) => toOutlined(row));

  const lessonIds = chapters.flatMap(({ lessons }) =>
    lessons.flatMap((lesson) => (lesson.isNamed ? [lesson.id] : [])),
  );

  const now = await getRequestInstant();

  const [onPage, leftOut, states, numbers, proposed] = await Promise.all([
    readOnPage(course.id),
    academyCourse?.position === null
      ? listLeftOutPages({ courseId, organizationId: id, usedIds: listUsedPages(course) })
      : [],
    readLessonStates({ lessonIds, organizationId: id }),
    academyCourse ? countLessonNumbers({ days: NUMBERS_DAYS, now, organizationId: id }) : [],
    lessonIds.length > 0
      ? db
          .selectDistinct({ unitId: tables.contentFixes.unitId })
          .from(tables.contentFixes)
          .where(
            matching.contentFixes({
              organizationId: id,
              status: "proposed",
              unitId: { in: lessonIds },
            }),
          )
      : [],
  ]);

  const counts = new Map(numbers.map((row) => [row.lessonId, row]));

  const waiting = new Set(proposed.map((fix) => fix.unitId));

  return {
    course: {
      chapters: chapters.map((chapter) => ({
        ...chapter,
        lessons: chapter.lessons.map((lesson) => {
          const state = states.get(lesson.id) ?? UNWRITTEN;

          return {
            ...lesson,
            counts: state.status === "live" ? (counts.get(lesson.id) ?? null) : null,
            hasWaiting: waiting.has(lesson.id),
            state,
            title: state.title ?? lesson.title,
          };
        }),
      })),
      description: course.description ?? "",
      id: course.id,
      language: course.language,
      leftOut,
      line: toCourseLine(course),
      needs: course.academyCourse?.needs ?? null,
      onPage,
      outline: toOutline(course.outlineStatus),
      teamOnly: course.visibility === "private",
      title: course.title,
    },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
