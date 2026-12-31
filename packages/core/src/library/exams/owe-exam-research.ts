import "server-only";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { namesMatchAcrossSpellings } from "@zoonk/utils/name-words";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { oweGoalCurriculumRebuild } from "../../goals/goal-rebuild-follow-up";
import { refreshTestSummary } from "../../learner/placement/_utils/test-sitting";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { isExamIdentityOwed } from "../../view-models/onboarding/onboarding-steps";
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

/** The shared exam a goal studies for though it's another country's or names another job; null when it's the learner's. */
export async function findOtherLearnersExam(
  tx: TransactionClient,
  goal: Goal,
): Promise<LearnerExamBlueprint | null> {
  const exam = await loadLearnerBlueprint(goal, tx);
  return exam && !isLearnersExam({ exam, goal }) ? exam : null;
}

/** Lets go of an exam that isn't the learner's, so nothing keeps teaching it, and looks for theirs. */
export async function oweOwnExamResearch(
  tx: TransactionClient,
  { goal, plan }: { goal: Goal; plan: Pick<Plan, "graph"> | null },
): Promise<void> {
  if (goal.examBlueprintId) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({ examBlueprintId: null })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );

    await refreshTestSummary({ goalId: goal.id, tx });
  }

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: goal.id }, kind: "researchGoal" }],
    userId: goal.userId,
  });

  if (parsePlanGraph(plan?.graph).skills.length > 0) {
    await oweGoalCurriculumRebuild({ db: tx, goal });
  }
}

/**
 * The answer that says which exam the learner means (its country, its job) owes the research that
 * reads it: the run waiting resumes, or one starts. A plan already built from another exam is built
 * again.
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

  if (!after.examBlueprintId || (await findOtherLearnersExam(tx, after))) {
    await oweOwnExamResearch(tx, { goal: after, plan: before.plan });
  }
}
