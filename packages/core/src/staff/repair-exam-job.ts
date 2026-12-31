import "server-only";
import { db } from "@zoonk/db";
import { formatExamName } from "../exams/exam-name";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { findOtherLearnersExam, oweOwnExamResearch } from "../library/exams/owe-exam-research";
import { getRepairActor } from "./_utils/repair-actor";

type Repair =
  /** `matches`: the exam already is the learner's, or the goal has none. */
  { status: "matches" | "notFound" } | { exam: string; status: "preview" | "researching" };

export type ExamJobRepair = Repair | { status: "forbidden" | "missingScope" | "unauthorized" };

/**
 * Before the job was asked first, an exam was matched without it, so someone who then said
 * "technician" kept the analyst's. Applying lets go of that exam as correcting the job does today:
 * research finds the right one and the plan is built again.
 */
async function leaveOtherJobsExam({
  apply,
  goalId,
}: {
  apply: boolean;
  goalId: string;
}): Promise<Repair> {
  const owner = await db.query.goals.findFirst({
    columns: { userId: true },
    where: { id: goalId, kind: "exam" },
  });

  if (!owner) {
    return { status: "notFound" };
  }

  return writeLearnerChange<Repair>(
    { goalIds: [goalId], planInputs: true, userId: owner.userId },
    async (tx) => {
      const found = await tx.query.goals.findFirst({
        where: { id: goalId },
        with: { plan: { columns: { graph: true } } },
      });

      if (!found) {
        return unchanged({ status: "notFound" });
      }

      const { plan, ...goal } = found;
      const exam = await findOtherLearnersExam(tx, goal);

      if (!exam) {
        return unchanged({ status: "matches" });
      }

      const named = { exam: formatExamName(exam) };

      if (!apply) {
        return unchanged({ ...named, status: "preview" });
      }

      await oweOwnExamResearch(tx, { goal, plan });
      return { ...named, status: "researching" };
    },
  );
}

/** For the staff CLI: previews with a read login, applies with the repair scope. */
export async function repairExamJob({
  apply,
  goalId,
}: {
  apply: boolean;
  goalId: string;
}): Promise<ExamJobRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.exam-job-repair",
    target: { goalId },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const result = await leaveOtherJobsExam({ apply, goalId });
  audit({ status: result.status });
  return result;
}
