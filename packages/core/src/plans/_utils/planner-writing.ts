import "server-only";
import { type Goal } from "@zoonk/db";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { getEstimatedMinutes, loadWritingPace } from "../../exams/essays/_utils/load-produce";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type PlanGraph } from "../planner/plan-state";
import { planWritingScope } from "../planner/plan-writing-scope";
import { type PlanWriting } from "../planner/writing-allocation";
import { listWrittenPapers } from "../planner/written-test-planning";
import { type loadExamFacts } from "./planner-exam-facts";

async function loadPlanWriting({
  classTest,
  examBlueprintId,
  graph,
  picks,
  skillIds,
  skippedAreas,
  structure,
  userId,
}: {
  classTest: boolean;
  examBlueprintId: string;
  graph: PlanGraph;
  picks: ExamPicks;
  skillIds: ReadonlySet<string>;
  skippedAreas: readonly string[];
  structure: ExamStructure;
  userId: string;
}): Promise<PlanWriting | undefined> {
  const { keepsTask, keptSkills } = planWritingScope({ graph, skippedAreas, structure });

  const practice = await loadWritingPace({
    examBlueprintId,
    keepsTask,
    picks,
    privateExam: classTest,
    structure,
    userId,
  });

  if (practice.length === 0) {
    return;
  }

  return {
    practice: practice.map(({ last: _last, ...task }) => task),
    skillIds: skillIds.intersection(keptSkills),
    tests: listWrittenPapers({ keepsTask, picks, structure }).map((paper) => ({
      ...paper,
      tasks: paper.tasks.flatMap((task) =>
        Array.from({ length: task.count }, () => ({
          minutes: getEstimatedMinutes({ privateExam: classTest, task, tasks: paper.tasks }),
          pacing: "estimated" as const,
          taskKey: task.key,
          title: task.description,
          unit: "answer" as const,
        })),
      ),
    })),
  };
}

export function loadWritingIfScheduled({
  goal,
  graph,
  path,
  skippedAreas,
  userId,
  writingNotice,
  writtenSkillIds,
}: {
  goal: Pick<Goal, "examBlueprintId">;
  graph: PlanGraph;
  path: boolean;
  skippedAreas: readonly string[];
  userId: string;
  writingNotice: Awaited<ReturnType<typeof loadExamFacts>>["writingNotice"];
  writtenSkillIds: readonly string[] | undefined;
}) {
  return !path && writingNotice && goal.examBlueprintId
    ? loadPlanWriting({
        examBlueprintId: goal.examBlueprintId,
        graph,
        skillIds: new Set(writtenSkillIds),
        skippedAreas,
        userId,
        ...writingNotice,
      })
    : undefined;
}
