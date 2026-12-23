import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type ClaimSubject } from "../../entitlements/_utils/find-sponsor";
import { claimGuestShare } from "../../entitlements/_utils/guest-spend-budget";
import { holdHelp } from "../../entitlements/hold-help";
import { TYPED_GRADE_COST_MICROS } from "../../entitlements/limits";
import { unchanged, writeLearnerChange } from "./write-learner-change";

/** Grading has a per-question cap instead of spending small AI help, since opened lessons already bound it. */
const MAX_MODEL_GRADED_ANSWERS_PER_DAY = 5;

type AnsweredQuestion = { itemId: string } | { stepId: string };

/**
 * Claims one of the question's model grades for a rolling day, under the learner's lock and before
 * the call, so answers sent at once can't each pass the cap. A guest's also takes from the day all
 * guests share. Null means grade by code; `holdId` is what a company that pays for `subject` set
 * aside for the call.
 */
export async function claimModelGrade({
  question,
  subject,
  userId,
  id,
}: {
  id?: string;
  question: AnsweredQuestion;
  subject: ClaimSubject;
  userId: string;
}): Promise<{ holdId: string | null } | null> {
  const questionId = "stepId" in question ? question.stepId : question.itemId;

  return writeLearnerChange({ userId }, async (tx) => {
    const graded = await tx.modelGrade.count({
      where: { createdAt: { gte: new Date(Date.now() - MS_PER_DAY) }, questionId, userId },
    });

    if (
      graded >= MAX_MODEL_GRADED_ANSWERS_PER_DAY ||
      !(await claimGuestShare({ costMicros: TYPED_GRADE_COST_MICROS, transaction: tx, userId }))
    ) {
      return unchanged(null);
    }

    // The first row owns the cached result. Each subsequent call needs its own spend record.
    const retry = id && (await tx.modelGrade.findUnique({ where: { id } }));

    const grade = await tx.modelGrade.create({
      data: { id: retry ? undefined : id, questionId, userId },
    });

    const holdId = await holdHelp({
      costMicros: TYPED_GRADE_COST_MICROS,
      requestId: grade.id,
      subject,
      tx,
      userId,
    });

    return { holdId };
  });
}
