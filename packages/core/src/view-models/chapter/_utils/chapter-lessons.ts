import "server-only";
import { type Lesson, type PlanItem, prisma } from "@zoonk/db";
import { readLessonMapSentences } from "../../../library/lessons/lesson-map";
import { getDefaultLessonMinutes } from "../../../library/lessons/lesson-minutes";
import { type GoalConnections, NO_CONNECTIONS } from "../../../plans/goal-connections";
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

type LessonState = Pick<ChapterView["lessons"][number], "state"> & { skillIds: readonly string[] };

/**
 * A narrow goal's sentence sits once on each run of lessons of one skill, under the first the
 * learner hasn't finished: where they'd start it, also when they skip ahead.
 */
function placeGoalConnections({
  connections,
  lessons,
}: {
  connections: GoalConnections;
  lessons: readonly LessonState[];
}): (string | null)[] {
  const skillOf = (lesson: LessonState) =>
    lesson.skillIds.find((skillId) => connections.has(skillId)) ?? null;

  return lessons.map((lesson, index) => {
    const skillId = skillOf(lesson);

    if (!skillId || lesson.state === "done") {
      return null;
    }

    const runStart = lessons.findLastIndex(
      (other, before) => before < index && skillOf(other) !== skillId,
    );

    const earlierOpen = lessons.slice(runStart + 1, index).some((other) => other.state !== "done");

    return earlierOpen ? null : (connections.get(skillId) ?? null);
  });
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

  const states = lessons.map((lesson, index) => ({
    skillIds: lesson.skillIds,
    state: rows[index]?.state ?? "upcoming",
  }));

  const placed = placeGoalConnections({ connections, lessons: states });

  return lessons.map((lesson, index) => ({
    goalConnection: placed[index] ?? null,
    lessonId: lesson.id,
    minutes: lesson.estimatedMinutes,
    plan: rows[index]?.plan ?? "planned",
    skillIds: lesson.skillIds,
    state: states[index]?.state ?? "upcoming",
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
