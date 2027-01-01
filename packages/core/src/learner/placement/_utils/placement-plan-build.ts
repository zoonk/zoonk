import { type TransactionClient, db } from "@zoonk/db";
import "server-only";
import { toListeningExam } from "../../../exams/listening/listening-exam";
import { getListeningSkillIds } from "../../../exams/listening/listening-skills";
import { WITH_EXAM } from "../../../library/exams/exam-reading";
import { awaitsExamBlueprint } from "../../../library/exams/notice-formats";
import { toLearnerExamGoal } from "../../../library/exams/words/learner-exam";
import { loadSkillPrerequisites } from "../../../library/skills/skill-prerequisites";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { pickPlacementItemSkillIds } from "../placement-item-picks";
import { type OwnLevel } from "../placement-steps";
import { type PlacementAttempt } from "./placement-attempt-record";

/** Lost generation runs must not leave placement waiting indefinitely. */
const QUESTION_WRITING_WINDOW_MS = 10 * 60 * 1000;

export function coursePreparationFailed(attempt: PlacementAttempt) {
  return (
    attempt.search.topics === null &&
    (attempt.search.failed === true ||
      Date.now() - Date.parse(attempt.partStartedAt) > QUESTION_WRITING_WINDOW_MS)
  );
}

type PlanBuild = {
  failed: boolean;
  preparingSkillIds: Set<string>;
  /** Wait for the blueprint so listening-only skills cannot be mistaken for text-testable ones. */
  waitsForExam: boolean;
  /** Questions owed to the goal are still being written. */
  writing: boolean;
};

export async function loadPlanBuild({
  askedAt = null,
  everySkill,
  focusAreas,
  goalId,
  knownAreas,
  ownLevel,
  tx = db,
}: {
  /** When a Focus test started, which owes the questions a plan build skipped. */
  askedAt?: Date | null;
  /** A test from the learner's own material, whose every skill gets questions. */
  everySkill: boolean;
  focusAreas: readonly string[];
  goalId: string;
  /** The subjects the learner knows well, whose basics placement writes no questions for. */
  knownAreas: readonly string[];
  /** The learner's own level, where placement starts asking in each subject. */
  ownLevel: OwnLevel | null;
  tx?: TransactionClient;
}): Promise<PlanBuild> {
  const plan = await tx.query.plans.findFirst({
    columns: {
      buildFailedAt: true,
      createdAt: true,
      generatedAt: true,
      graph: true,
      placementPreparedAt: true,
    },
    where: { goalId },
    with: {
      goal: {
        columns: { examBlueprintId: true, kind: true, language: true, targetLanguage: true },
        with: { examBlueprint: { with: WITH_EXAM } },
      },
    },
  });

  if (!plan) {
    return { failed: false, preparingSkillIds: new Set(), waitsForExam: false, writing: false };
  }

  const graphWrittenAt = plan.generatedAt ?? plan.createdAt;
  const writingSince = Math.max(graphWrittenAt.getTime(), askedAt?.getTime() ?? 0);

  const writing =
    plan.placementPreparedAt === null && Date.now() - writingSince < QUESTION_WRITING_WINDOW_MS;

  const graph = parsePlanGraph(plan.graph);

  const goal = writing ? await toLearnerExamGoal(plan.goal, tx) : null;

  return {
    failed: plan.buildFailedAt !== null,
    preparingSkillIds: new Set(
      writing
        ? pickPlacementItemSkillIds({
            everySkill,
            focusAreas,
            graph,
            knownAreas,
            listeningSkillIds: getListeningSkillIds({
              exam: goal ? toListeningExam(goal) : null,
              graph,
            }),
            ownLevel,
            prerequisites: await loadSkillPrerequisites(
              graph.skills.map((skill) => skill.skillId),
              tx,
            ),
          })
        : [],
    ),
    waitsForExam: writing && awaitsExamBlueprint(plan.goal),
    writing,
  };
}
