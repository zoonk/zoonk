import "server-only";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { oweGoalCurriculumRebuild } from "../../goals/goal-rebuild-follow-up";
import { refreshTestSummary } from "../../learner/placement/_utils/test-sitting";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { isExamIdentityOwed } from "../../view-models/onboarding/onboarding-steps";
import { isOtherCountryExam } from "./exam-country";
import { isReadForJob, readExamJob } from "./exam-job";
import { type LearnerExamBlueprint, loadLearnerBlueprint } from "./words/learner-exam";

function isIdentityOwed({
  details,
  kind,
  planRevealedAt,
}: Pick<Goal, "details" | "kind" | "planRevealedAt">): boolean {
  return isExamIdentityOwed({
    details: isJsonObject(details) ? details : {},
    kind,
    planRevealed: planRevealedAt !== null,
  });
}

function isForLearnersJob({ exam, goal }: { exam: LearnerExamBlueprint; goal: Goal }): boolean {
  const job = readExamJob(goal);
  return !job || exam.ownerId !== null || isReadForJob({ job, reading: exam });
}

/**
 * The answer that says which exam the learner means (its country, its job) owes the research that
 * reads it: the run waiting resumes, or one starts. A shared notice that isn't theirs is let go, so
 * nothing keeps teaching it, and a plan already built from it is built again.
 */
export async function oweExamIdentityResearch(
  tx: TransactionClient,
  before: Pick<Goal, "contentCountry" | "details" | "id" | "kind" | "planRevealedAt" | "userId"> & {
    plan: Pick<Plan, "graph"> | null;
  },
): Promise<void> {
  if (before.kind !== "exam") {
    return;
  }

  const after = foundRow(await tx.query.goals.findFirst({ where: { id: before.id } }));

  const movedCountry = after.contentCountry !== before.contentCountry;
  const movedJob = readExamJob(after) !== readExamJob(before);

  if (isIdentityOwed(after) || !(isIdentityOwed(before) || movedCountry || movedJob)) {
    return;
  }

  const exam = await loadLearnerBlueprint(after, tx);
  const isOtherExam = exam !== null && isOtherCountryExam({ blueprint: exam, goal: after });

  if (exam && !isOtherExam && isForLearnersJob({ exam, goal: after })) {
    return;
  }

  if (exam) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({ examBlueprintId: null, ...(isOtherExam && { examId: null }) })
        .where(eq(tables.goals.id, after.id))
        .returning({ id: tables.goals.id }),
    );

    await refreshTestSummary({ goalId: after.id, tx });
  }

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: after.id }, kind: "researchGoal" }],
    userId: after.userId,
  });

  if (parsePlanGraph(before.plan?.graph).skills.length > 0) {
    await oweGoalCurriculumRebuild({ db: tx, goal: after });
  }
}
