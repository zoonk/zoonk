import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { readDatabaseFacts } from "../../../_utils/read-database-facts";
import { toChosenStructure } from "../../../exams/choices/exam-choices";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { WITH_EXAM } from "../../../library/exams/exam-reading";
import { readNoticeFormats } from "../../../library/exams/notice-formats";
import { getTrueFalseLabels } from "../../../library/exams/true-false-labels";
import {
  readLearnerExamContent,
  toLearnerExamGoal,
} from "../../../library/exams/words/learner-exam";
import { loadQuestionBank } from "../../../library/items/load-question-bank";
import { getAreaShares } from "../../../plans/_utils/exam-subject-shares";
import {
  type PlanGraph,
  type PlanSettings,
  parsePlanGraph,
  parsePlanSettings,
} from "../../../plans/path/plan-state";
import { getKnownSubjects, getOwnLevel } from "../placement-contract";
import { isOwnMaterialTest } from "../placement-material";
import { getPlacementQuickFormat } from "../placement-quick-format";
import { toTestSetup } from "./focus-test-setup";
import { readPlacementAttempt } from "./placement-attempt-record";

function getChosenAreaShares({
  graph,
  settings,
  structure,
}: {
  graph: PlanGraph;
  settings: PlanSettings;
  structure: ExamStructure | null;
}): Map<string, number> | null {
  return structure
    ? getAreaShares({ graph, structure: toChosenStructure({ picks: settings, structure }) })
    : null;
}

export async function loadGoalExam(goalId: string, tx: TransactionClient) {
  const [storedGoal, plan] = await readDatabaseFacts(
    tx,
    () =>
      tx.query.goals
        .findFirst({ where: { id: goalId }, with: { examBlueprint: { with: WITH_EXAM } } })
        .then((row) => row ?? null),
    () =>
      tx.query.plans
        .findFirst({ columns: { graph: true, id: true, settings: true }, where: { goalId } })
        .then((row) => row ?? null),
  );

  const goal = storedGoal && (await toLearnerExamGoal(storedGoal, tx));
  const blueprint = goal?.examBlueprint ?? null;
  const structure = blueprint ? readLearnerExamContent(blueprint).structure : null;
  const notice = readNoticeFormats(goal?.details);
  const graph = parsePlanGraph(plan?.graph);
  const settings = parsePlanSettings(plan?.settings);

  return {
    answeredOnly: isOwnMaterialTest(blueprint),
    areaShares: getChosenAreaShares({ graph, settings, structure }),
    bank: await loadQuestionBank({ goal, graph, tx }),
    examBlueprintId: blueprint?.id ?? null,
    focusAreas: settings.focusAreas,
    goalCreatedAt: goal?.createdAt ?? null,
    goalKind: goal?.kind,
    goalLevel: goal ? getOwnLevel({ goal }) : null,
    knownAreas: goal ? getKnownSubjects(goal) : [],
    placement: goal ? readPlacementAttempt(goal) : null,
    quickFormat: getPlacementQuickFormat(structure ?? notice),
    test: goal && plan ? toTestSetup({ goal, graph, plan, settings, structure }) : null,
    trueFalseLabels: getTrueFalseLabels(structure ?? notice),
  };
}
