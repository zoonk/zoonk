import "server-only";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { oweGoalCurriculumRebuild } from "../../goals/goal-rebuild-follow-up";
import { refreshTestSummary } from "../../learner/placement/_utils/test-sitting";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { isExamIdentityOwed } from "../../view-models/onboarding/onboarding-steps";
import { loadAskedExam } from "./asked-exam-entry";
import { isOtherCountryExam } from "./exam-country";
import { fitsExamJob, readExamJob } from "./exam-job";
import { findExam } from "./find-exam";
import { type LearnerExamBlueprint, loadLearnerBlueprint } from "./words/learner-exam";

type ExamGoal = Pick<
  Goal,
  "contentCountry" | "details" | "examBlueprintId" | "id" | "kind" | "planRevealedAt" | "userId"
>;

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
  return !job || exam.ownerId !== null || fitsExamJob({ job, reading: exam });
}

/** The exam the goal is on, with what the answer leaves of it: a shared one that isn't theirs is let go. */
async function keepLearnersExam(tx: TransactionClient, goal: Goal): Promise<{ isTheirs: boolean }> {
  const [exam, reading] = await Promise.all([
    goal.examId ? findExam(goal.examId, tx) : null,
    loadLearnerBlueprint(goal, tx),
  ]);

  const isOtherExam = exam !== null && isOtherCountryExam({ blueprint: exam, goal });
  const isOtherJob = reading !== null && !isForLearnersJob({ exam: reading, goal });

  if (!isOtherExam && !isOtherJob) {
    return { isTheirs: reading !== null };
  }

  foundRow(
    await tx
      .update(tables.goals)
      .set({ examBlueprintId: null, ...(isOtherExam && { examId: null }) })
      .where(eq(tables.goals.id, goal.id))
      .returning({ id: tables.goals.id }),
  );

  await refreshTestSummary({ goalId: goal.id, tx });
  return { isTheirs: false };
}

/**
 * The answer that says which exam the learner means (its country, or which of its jobs, phases or
 * papers) owes the research that reads it: the run waiting resumes, or one starts. A plan already
 * built from another notice is built again.
 */
export async function oweExamIdentityResearch(
  tx: TransactionClient,
  before: ExamGoal & { plan: Pick<Plan, "graph"> | null },
): Promise<void> {
  if (before.kind !== "exam") {
    return;
  }

  const after = foundRow(await tx.query.goals.findFirst({ where: { id: before.id } }));

  const wasOwed = isIdentityOwed(before);
  const movedNotice = after.examBlueprintId !== before.examBlueprintId;

  const moved =
    movedNotice ||
    after.contentCountry !== before.contentCountry ||
    readExamJob(after) !== readExamJob(before);

  if (!(wasOwed || moved) || isIdentityOwed(after) || (await loadAskedExam(after, tx))) {
    return;
  }

  const { isTheirs } = await keepLearnersExam(tx, after);

  if (isTheirs && !wasOwed && !movedNotice) {
    return;
  }

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: after.id }, kind: "researchGoal" }],
    userId: after.userId,
  });

  const rebuilds = movedNotice || !isTheirs;

  if (rebuilds && parsePlanGraph(before.plan?.graph).skills.length > 0) {
    await oweGoalCurriculumRebuild({ db: tx, goal: after });
  }
}
