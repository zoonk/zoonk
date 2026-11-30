import "server-only";
import { type Lesson, type PlanItem, prisma } from "@zoonk/db";
import { readLessonMapSentences } from "../../../library/lessons/lesson-map";
import { getDefaultLessonMinutes } from "../../../library/lessons/lesson-minutes";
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

/** Every lesson of the chapter, split as the Plan counts them, with next selection shared with Today. */
export function buildChapterLessons({
  chapterId,
  deadline,
  finishedLessonIds,
  items,
  lessons,
  sessionLessonIds,
  studied,
}: {
  chapterId: string;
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

  return lessons.map((lesson, index) => ({
    lessonId: lesson.id,
    minutes: lesson.estimatedMinutes,
    plan: rows[index]?.plan ?? "planned",
    skillIds: lesson.skillIds,
    state: rows[index]?.state ?? "upcoming",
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
