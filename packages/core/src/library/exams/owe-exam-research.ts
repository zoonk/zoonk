import "server-only";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { namesMatchAcrossSpellings } from "@zoonk/utils/name-words";
import { type UsageDecision } from "../../entitlements/contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { oweGoalCurriculumRebuild } from "../../goals/goal-rebuild-follow-up";
import { refreshTestSummary } from "../../learner/placement/_utils/test-sitting";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { isExamIdentityOwed } from "../../view-models/onboarding/onboarding-steps";
import { claimExamResearch } from "./claim-exam-research";
import { isOtherCountryExam } from "./exam-country";
import { readExamJob } from "./exam-job";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "./words/learner-exam";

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

/** A shared notice is the learner's when it names their job: as its own, or as an option in it. */
function namesJob({ exam, job }: { exam: LearnerExamBlueprint; job: string }): boolean {
  const options = (readLearnerExamStructure(exam)?.subjects ?? []).flatMap((subject) =>
    subject.choiceGroup ? [subject.name] : [],
  );

  return [exam.role ?? "", exam.officialRole ?? "", ...options].some((name) =>
    namesMatchAcrossSpellings(job, name),
  );
}

function isLearnersExam({ exam, goal }: { exam: LearnerExamBlueprint; goal: Goal }): boolean {
  if (isOtherCountryExam({ blueprint: exam, goal })) {
    return false;
  }

  const job = readExamJob(goal);
  return !job || exam.ownerId !== null || namesJob({ exam, job });
}

/**
 * The answer that says which exam the learner means (its country, its job) owes the research that
 * reads it: the run waiting resumes, or one starts. A shared notice that isn't theirs is let go, so
 * nothing keeps teaching it, and a plan already built from it is built again. The caller rolls back
 * an answer whose research the learner's allowance refuses.
 */
export async function oweExamIdentityResearch(
  tx: TransactionClient,
  before: Pick<Goal, "contentCountry" | "details" | "id" | "kind" | "planRevealedAt" | "userId"> & {
    plan: Pick<Plan, "graph"> | null;
  },
): Promise<UsageDecision> {
  if (before.kind !== "exam") {
    return { status: "allowed" };
  }

  const after = foundRow(await tx.query.goals.findFirst({ where: { id: before.id } }));

  const movedCountry = after.contentCountry !== before.contentCountry;
  const movedJob = readExamJob(after) !== readExamJob(before);

  const waited = isIdentityOwed(before);

  if (isIdentityOwed(after) || !(waited || movedCountry || movedJob)) {
    return { status: "allowed" };
  }

  const exam = await loadLearnerBlueprint(after, tx);

  if (exam && isLearnersExam({ exam, goal: after })) {
    return { status: "allowed" };
  }

  const decision = await claimExamResearch({ goal: after, tx, waited });

  if (decision.status !== "allowed") {
    return decision;
  }

  if (exam) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({ examBlueprintId: null })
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

  return decision;
}
