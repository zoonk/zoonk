import "server-only";
import { prisma } from "@zoonk/db";
import { insertGoalWithPlan, setActiveGoal } from "../goals/_utils/create-goal-records";
import { saveMetadataInTransaction } from "../goals/_utils/goal-metadata";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";

export async function createSeededOnboardingGoal(sourceId: string): Promise<string> {
  const source = await prisma.goal.findUniqueOrThrow({ where: { id: sourceId } });
  const { dailyMinutes, language, primaryCourseId, prompt, title, userId } = source;

  if (source.kind !== "learn" || !primaryCourseId) {
    throw new Error("--state onboarding-level needs a learn persona. Try Pedro, Lucas or Maya.");
  }

  const course = await prisma.course.findUniqueOrThrow({
    select: { country: true },
    where: { id: primaryCourseId },
  });

  const id = crypto.randomUUID();

  await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    await saveMetadataInTransaction(tx, { goal: source, input: { status: "archived" }, userId });

    await insertGoalWithPlan(tx, {
      courseStart: {
        country: course.country,
        courseId: primaryCourseId,
        details: { chapterId: null },
      },
      dailyMinutes,
      draft: {
        details: { answered: ["targetDate", "buddy"] },
        kind: "learn",
        language,
        primaryCourseId,
        prompt,
        title,
      },
      id,
      input: { studyTime: source.studyTime ?? undefined, timeZone: source.timezone ?? undefined },
      testedLanguage: null,
      userId,
    });

    await setActiveGoal(tx, { activeGoalId: id, userId });
  });

  return id;
}
