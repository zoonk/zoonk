import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getExamCalendarDay, getPlanExamDays } from "../../exams/_utils/plan-exam-days";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { getTargetDateBounds } from "../../plans/target-date-bounds";
import { type CoursePathStartInput } from "../course-start-contract";
import { type GoalView } from "../goal-contract";

function findDefaultExamDay(blueprint: LearnerExamBlueprint): string | null {
  const { today } = getExamCalendarDay({ edition: blueprint.edition, now: new Date() });

  return getPlanExamDays({ blueprint, details: {}, goalDate: null, today }).days[0]?.date ?? null;
}

/** The exam's next official day, until the learner gives their own. */
export async function setDefaultExamDate({
  goal,
  input,
  reading,
  userId,
}: {
  goal: GoalView;
  input: CoursePathStartInput;
  /** Null while the learner hasn't said which of the exam's jobs, phases or papers is theirs. */
  reading: LearnerExamBlueprint | null;
  userId: string;
}): Promise<GoalView> {
  const day = input.targetDate === undefined && reading ? findDefaultExamDay(reading) : null;

  const timeZone = getAnswerTimeZone({ goal: null, timeZone: input.timeZone });
  const today = toIsoDate(getDateInTimeZone({ date: new Date(), timeZone }));

  if (!day || day > getTargetDateBounds(today).max) {
    return goal;
  }

  const goalId = goal.id;

  await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const [current, plan] = await Promise.all([
      tx.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
      tx.query.plans.findFirst({ where: { goalId } }).then(foundRow),
    ]);

    const settings = isJsonObject(plan.settings) ? plan.settings : {};
    const targetDate = fromIsoDate(day);

    if (current.targetDate?.getTime() === targetDate.getTime() && settings.noticeDate === day) {
      return unchanged(null);
    }

    foundRow(
      await tx
        .update(tables.goals)
        .set({ targetDate })
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id }),
    );

    foundRow(
      await tx
        .update(tables.plans)
        .set({ settings: { ...settings, noticeDate: day } })
        .where(eq(tables.plans.goalId, goalId))
        .returning({ id: tables.plans.id }),
    );
  });

  return { ...goal, examDate: day };
}
