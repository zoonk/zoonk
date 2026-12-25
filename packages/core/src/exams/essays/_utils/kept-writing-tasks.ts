import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { type listWrittenTasks } from "../../../library/exams/written-tasks";
import { type PlanGraph } from "../../../plans/path/plan-state";
import { planWritingScope } from "../../../plans/path/plan-writing-scope";
import { type ExamPicks } from "../../choices/exam-choices";
import { getWritingScope } from "./writing-scope";

/** The writing tasks an essay can open: what the learner's picks take, without what they skipped. */
export function keepWritingTasks({
  graph,
  picks,
  skippedAreas,
  structure,
  tasks,
}: {
  graph?: PlanGraph;
  picks: ExamPicks;
  skippedAreas: readonly string[];
  structure: ExamStructure;
  tasks: ReturnType<typeof listWrittenTasks>;
}): ReturnType<typeof listWrittenTasks> {
  const scope = graph && planWritingScope({ graph, skippedAreas, structure });

  return tasks.filter(
    (task) =>
      (scope?.keepsTask(task) ?? true) && getWritingScope({ picks, structure, task }).available,
  );
}
