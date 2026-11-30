import "server-only";
import { prisma } from "@zoonk/db";
import { insertGoalWithPlan, setActiveGoal } from "../goals/_utils/create-goal-records";
import { saveMetadataInTransaction } from "../goals/_utils/goal-metadata";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { PROFILE_QUESTIONS } from "../profile/questions/profile-question-contract";
import { personaRunId } from "./persona-run-id";

export async function createSeededOnboardingGoal({
  sourceId,
  state,
}: {
  sourceId: string;
  state: "onboarding-level" | "plan-building";
}): Promise<string> {
  const source = await prisma.goal.findUniqueOrThrow({ where: { id: sourceId } });
  const { dailyMinutes, language, primaryCourseId, prompt, title, userId } = source;

  if (source.kind !== "learn" || !primaryCourseId) {
    throw new Error(`--state ${state} needs a learn persona. Try Pedro, Lucas or Maya.`);
  }

  const course = await prisma.course.findUniqueOrThrow({
    select: { country: true },
    where: { id: primaryCourseId },
  });

  const id = crypto.randomUUID();
  const building = state === "plan-building";

  await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    await saveMetadataInTransaction(tx, { goal: source, input: { status: "archived" }, userId });

    await insertGoalWithPlan(tx, {
      courseStart: building
        ? undefined
        : { country: course.country, courseId: primaryCourseId, details: { chapterId: null } },
      dailyMinutes,
      draft: {
        details: building
          ? {
              answered: ["targetDate", "buddy", "placement", ...PROFILE_QUESTIONS],
              level: "beginner",
              purpose: "other",
            }
          : { answered: ["targetDate", "buddy"] },
        kind: "learn",
        language,
        primaryCourseId: building ? undefined : primaryCourseId,
        prompt,
        title,
      },
      id,
      input: { studyTime: source.studyTime ?? undefined, timeZone: source.timezone ?? undefined },
      testedLanguage: null,
      userId,
    });

    if (building) {
      await tx.goal.update({ data: { generationRunId: personaRunId(id) }, where: { id } });
    }

    await setActiveGoal(tx, { activeGoalId: id, userId });
  });

  return id;
}
