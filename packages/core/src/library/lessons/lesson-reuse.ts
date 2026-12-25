import "server-only";
import { type CallReuse } from "@zoonk/ai/provider-options";
import { db } from "@zoonk/db";
import { getContentReuse } from "../curriculum/curriculum-scope";
import { lessonGoalsFilter } from "../sources/goal-material";

type GoalFilter = ReturnType<typeof lessonGoalsFilter>;

async function hasSeveralLearners(goals: GoalFilter): Promise<boolean> {
  const first = await db.query.goals.findFirst({ columns: { userId: true }, where: goals });

  if (!first) {
    return false;
  }

  const other = await db.query.goals.findFirst({
    columns: { id: true },
    where: { ...goals, userId: { ne: first.userId } },
  });

  return other !== undefined;
}

export async function loadLessonReuse({
  forExam = false,
  lessonId,
}: {
  forExam?: boolean;
  lessonId: string;
}): Promise<CallReuse> {
  const lesson = await db.query.lessons.findFirst({
    columns: { homeChapterId: true, ownerId: true, targetLanguage: true },
    where: { id: lessonId },
    with: { homeChapter: { columns: { homeCourseId: true } } },
  });

  if (!lesson) {
    return "library";
  }

  const reuse = getContentReuse({
    forExam,
    ownerId: lesson.ownerId,
    targetLanguage: lesson.targetLanguage,
  });

  if (reuse !== "library") {
    return reuse;
  }

  const goals = lessonGoalsFilter({
    chapterId: lesson.homeChapterId,
    courseId: lesson.homeChapter?.homeCourseId ?? null,
    lessonId,
  });

  const [examGoal, several] = await Promise.all([
    db.query.goals.findFirst({ columns: { id: true }, where: { ...goals, kind: "exam" } }),
    hasSeveralLearners(goals),
  ]);

  return examGoal || several ? "bounded" : "library";
}
