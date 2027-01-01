import "server-only";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type UsageDecision } from "../../entitlements/contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { oweGoalCurriculumRebuild } from "../../goals/goal-rebuild-follow-up";
import { refreshTestSummary } from "../../learner/placement/_utils/test-sitting";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { isExamIdentityOwed } from "../../view-models/onboarding/onboarding-steps";
import { loadAskedExam } from "./asked-exam-entry";
import { isCurrentEdition } from "./blueprint-reading";
import { claimExamResearch } from "./claim-exam-research";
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

function namesAnotherExam({ after, before }: { after: Goal; before: ExamGoal }): boolean {
  return (
    after.examBlueprintId !== before.examBlueprintId ||
    after.contentCountry !== before.contentCountry ||
    readExamJob(after) !== readExamJob(before)
  );
}

/**
 * The exam the goal is on, with what the answer leaves of it: a shared one that isn't theirs is let
 * go. `isRead`: its notice is stored and still current, so research reuses it.
 */
async function keepLearnersExam(
  tx: TransactionClient,
  goal: Goal,
): Promise<{ goal: Goal; isRead: boolean; isTheirs: boolean }> {
  const [exam, reading] = await Promise.all([
    goal.examId ? findExam(goal.examId, tx) : null,
    loadLearnerBlueprint(goal, tx),
  ]);

  const isOtherExam = exam !== null && isOtherCountryExam({ blueprint: exam, goal });
  const isOtherJob = reading !== null && !isForLearnersJob({ exam: reading, goal });

  if (!isOtherExam && !isOtherJob) {
    const isRead = reading !== null && isCurrentEdition({ blueprint: reading, now: new Date() });
    return { goal, isRead, isTheirs: reading !== null };
  }

  const kept = foundRow(
    await tx
      .update(tables.goals)
      .set({ examBlueprintId: null, ...(isOtherExam && { examId: null }) })
      .where(eq(tables.goals.id, goal.id))
      .returning(),
  );

  await refreshTestSummary({ goalId: goal.id, tx });
  return { goal: kept, isRead: false, isTheirs: false };
}

/**
 * The answer that says which exam the learner means (its country, or which of its jobs, phases or
 * papers) owes the research that reads it: the run waiting resumes, or one starts. A plan already
 * built from another notice is built again. The caller rolls back an answer whose research the
 * learner's allowance refuses.
 */
export async function oweExamIdentityResearch(
  tx: TransactionClient,
  before: ExamGoal & { plan: Pick<Plan, "graph"> | null },
): Promise<UsageDecision> {
  if (before.kind !== "exam") {
    return { status: "allowed" };
  }

  const after = foundRow(await tx.query.goals.findFirst({ where: { id: before.id } }));

  const wasOwed = isIdentityOwed(before);
  const movedNotice = after.examBlueprintId !== before.examBlueprintId;

  if (!wasOwed && !namesAnotherExam({ after, before })) {
    return { status: "allowed" };
  }

  // Before anything waits for another answer: its screen would ask about an exam that isn't theirs.
  const { goal, isRead, isTheirs } = await keepLearnersExam(tx, after);

  const isSettled = isTheirs && !wasOwed && !movedNotice;

  if (isSettled || isIdentityOwed(goal) || (await loadAskedExam(goal, tx))) {
    return { status: "allowed" };
  }

  const decision = await claimExamResearch({ goal, isRead, tx, waited: wasOwed });

  if (decision.status !== "allowed") {
    return decision;
  }

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: goal.id }, kind: "researchGoal" }],
    userId: goal.userId,
  });

  const rebuilds = movedNotice || !isTheirs;

  if (rebuilds && parsePlanGraph(before.plan?.graph).skills.length > 0) {
    await oweGoalCurriculumRebuild({ db: tx, goal });
  }

  return decision;
}
