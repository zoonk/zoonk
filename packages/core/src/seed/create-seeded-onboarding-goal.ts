import "server-only";
import { found, prisma } from "@zoonk/db";
import { insertGoalRecords } from "../goals/_utils/create-goal-records";
import { saveMetadataInTransaction } from "../goals/_utils/goal-metadata";
import { setActiveGoal } from "../goals/_utils/set-active-goal";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { PROFILE_QUESTIONS } from "../profile/questions/profile-question-rules";
import { personaRunId } from "./persona-run-id";

export async function createSeededOnboardingGoal({
  sourceId,
  state,
}: {
  sourceId: string;
  state: "onboarding-level" | "plan-building";
}): Promise<string> {
  const source = await prisma.orm.public.Goal.where({ id: sourceId }).firstOrThrow();
  const { language, primaryCourseId, prompt, title, userId } = source;

  if (source.kind !== "learn" || !primaryCourseId) {
    throw new Error(`--state ${state} needs a learn persona. Try Pedro, Lucas or Maya.`);
  }

  const course = await prisma.orm.public.Course.where({ id: primaryCourseId })
    .select("country")
    .firstOrThrow();

  const id = crypto.randomUUID();
  const building = state === "plan-building";

  await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    await saveMetadataInTransaction(tx, { goal: source, input: { status: "archived" }, userId });

    await insertGoalRecords(tx, {
      courseStart: building
        ? undefined
        : { country: course.country, courseId: primaryCourseId, details: { chapterId: null } },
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
      input: { timeZone: source.timezone ?? undefined },
      testedLanguage: null,
      userId,
    });

    if (building) {
      await found(
        tx.orm.public.Goal.where({ id }).updateAll({ generationRunId: personaRunId(id) }),
      );
    }

    await setActiveGoal(tx, { activeGoalId: id, userId });
  });

  return id;
}
