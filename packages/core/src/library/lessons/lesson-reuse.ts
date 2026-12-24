import "server-only";
import { type CallReuse } from "@zoonk/ai/provider-options";
import { type Filter, prisma } from "@zoonk/db";
import { getContentReuse } from "../curriculum/curriculum-scope";
import { lessonGoalsFilter } from "../sources/goal-material";

async function hasSeveralLearners(goals: Filter<"Goal">): Promise<boolean> {
  const first = await prisma.orm.public.Goal.where(goals).select("userId").first();

  if (!first) {
    return false;
  }

  const other = await prisma.orm.public.Goal.where(goals)
    .where((goal) => goal.userId.neq(first.userId))
    .select("id")
    .first();

  return other !== null;
}

export async function loadLessonReuse({
  forExam = false,
  lessonId,
}: {
  forExam?: boolean;
  lessonId: string;
}): Promise<CallReuse> {
  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("homeChapterId", "ownerId", "targetLanguage")
    .include("homeChapter", (homeChapter) => homeChapter.select("homeCourseId"))
    .first();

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
    prisma.orm.public.Goal.where(goals).where({ kind: "exam" }).select("id").first(),
    hasSeveralLearners(goals),
  ]);

  return examGoal || several ? "bounded" : "library";
}
