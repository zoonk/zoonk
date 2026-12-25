import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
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
  const source = foundRow(await db.query.goals.findFirst({ where: { id: sourceId } }));
  const { language, primaryCourseId, prompt, title, userId } = source;

  if (source.kind !== "learn" || !primaryCourseId) {
    throw new Error(`--state ${state} needs a learn persona. Try Pedro, Lucas or Maya.`);
  }

  const course = foundRow(
    await db.query.courses.findFirst({
      columns: { country: true },
      where: { id: primaryCourseId },
    }),
  );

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
      await tx
        .update(tables.goals)
        .set({ generationRunId: personaRunId(id) })
        .where(eq(tables.goals.id, id));
    }

    await setActiveGoal(tx, { activeGoalId: id, userId });
  });

  return id;
}
