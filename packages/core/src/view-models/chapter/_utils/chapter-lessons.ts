import "server-only";
import { type Lesson, type PlanItem, prisma } from "@zoonk/db";
import { readLessonMapSentences } from "../../../library/lessons/lesson-map";
import { getDefaultLessonMinutes } from "../../../library/lessons/lesson-minutes";
import {
  type GoalConnections,
  NO_CONNECTIONS,
  findGoalConnection,
} from "../../../plans/goal-connections";
import { buildPlanLessonRows } from "../../_utils/plan-lesson-rows";
import { type ChapterView } from "../chapter-contract";

type ChapterItem = Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "status">;

type ChapterLessonRow = {
  contentStatus: Lesson["contentStatus"];
  estimatedMinutes: number;
  id: string;
  skillIds: string[];
  summary: unknown;
  title: string;
};

export async function loadChapterLessons(chapterId: string): Promise<ChapterLessonRow[]> {
  const rows = await prisma.chapterLesson.findMany({
    orderBy: { position: "asc" },
    select: {
      lesson: {
        select: {
          contentStatus: true,
          estimatedMinutes: true,
          id: true,
          identityKey: true,
          skills: { orderBy: { createdAt: "asc" }, select: { skillId: true } },
          summary: true,
          targetLanguage: true,
          title: true,
        },
      },
    },
    where: { chapterId },
  });

  return rows.map(({ lesson }) => ({
    ...lesson,
    estimatedMinutes: getDefaultLessonMinutes(lesson),
    skillIds: lesson.skills.map((skill) => skill.skillId),
  }));
}

/**
 * A narrow goal's sentence sits on the one lesson the learner would open here: the chapter's next,
 * or its first unfinished one. One sentence keeps the list quick to scan; the lesson's tutor says
 * why for any other.
 */
function findExplainedLesson(states: readonly ChapterView["lessons"][number]["state"][]): number {
  const next = states.indexOf("next");
  return next === -1 ? states.findIndex((state) => state !== "done") : next;
}

/** Every lesson of the chapter, split as the Plan counts them, with next selection shared with Today. */
export function buildChapterLessons({
  chapterId,
  connections = NO_CONNECTIONS,
  deadline,
  finishedLessonIds,
  items,
  lessons,
  sessionLessonIds,
  studied,
}: {
  chapterId: string;
  /** A narrow goal's sentences on what each skill settles in its question. */
  connections?: GoalConnections;
  deadline: boolean;
  finishedLessonIds: ReadonlySet<string>;
  /** The plan's items, in its order. */
  items: readonly ChapterItem[];
  lessons: readonly ChapterLessonRow[];
  /** Today's session's lessons, in the order it opens them (`readTodayLearnBlocks`). */
  sessionLessonIds: readonly string[];
  studied: ReadonlySet<string>;
}): ChapterView["lessons"] {
  const rows = buildPlanLessonRows({
    chapterId,
    deadline,
    finishedLessonIds,
    items,
    lessons,
    sessionLessonIds,
    studiedSkillIds: studied,
  });

  const states = lessons.map((_lesson, index) => rows[index]?.state ?? "upcoming");
  const explained = findExplainedLesson(states);

  return lessons.map((lesson, index) => ({
    goalConnection:
      index === explained ? findGoalConnection({ connections, skillIds: lesson.skillIds }) : null,
    lessonId: lesson.id,
    minutes: lesson.estimatedMinutes,
    plan: rows[index]?.plan ?? "planned",
    skillIds: lesson.skillIds,
    state: states[index] ?? "upcoming",
    title: lesson.title,
    written: lesson.contentStatus === "completed",
  }));
}

export function buildChapterSummaries({
  lessons,
  states,
}: {
  lessons: readonly ChapterLessonRow[];
  states: ChapterView["lessons"];
}): ChapterView["summaries"] {
  const finished = new Set(
    states.filter((lesson) => lesson.state === "done").map((lesson) => lesson.lessonId),
  );

  return lessons.flatMap((lesson) => {
    const ideas = finished.has(lesson.id) ? readLessonMapSentences(lesson.summary) : [];
    return ideas.length > 0 ? [{ ideas, lessonId: lesson.id, title: lesson.title }] : [];
  });
}
