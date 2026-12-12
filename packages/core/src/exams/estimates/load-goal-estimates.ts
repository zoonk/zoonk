import "server-only";
import { readLatestWrittenMocks } from "../../learner/facts/written-mocks";
import { readWrittenSamples } from "../../learner/facts/written-samples";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listWrittenTasks } from "../../library/exams/written-tasks";
import { canCalibrateWritingTask } from "../essays/writing-rubric-policy";
import { type WrittenProjection } from "../scoring/written-points-contract";
import { loadGoalScoreEvidence } from "./load-goal-estimate";
import { projectWritten } from "./written-projection";

type Inputs = Omit<Parameters<typeof loadGoalScoreEvidence>[0], "completeObjective"> & {
  structure: ExamStructure | null;
  userId: string;
};

export async function loadGoalEstimates(inputs: Inputs) {
  const { goal, structure, userId } = inputs;
  const written = listWrittenTasks({ structure }).length > 0;

  const [recent, full] = await Promise.all([
    loadGoalScoreEvidence(inputs),
    written ? loadGoalScoreEvidence({ ...inputs, completeObjective: true, ledgerMocks: [] }) : null,
  ]);

  const evidence = full ?? recent;
  const recentSource = recent?.short ? "short" : "recent";
  const source = full ? "full" : recentSource;

  return {
    estimatedScore: recent?.estimate ?? null,
    writtenProjection: written
      ? await loadWrittenProjection({
          goalId: goal.id,
          objective: evidence && { ...evidence.estimate, source },
          structure,
          userId,
        })
      : null,
  };
}

/** @internal */
export async function loadWrittenProjection({
  goalId,
  objective,
  structure,
  userId,
}: {
  goalId: string;
  objective: Parameters<typeof projectWritten>[0]["objective"];
  structure: ExamStructure | null;
  userId: string;
}): Promise<WrittenProjection | null> {
  const tasks = listWrittenTasks({ structure });

  if (!structure || tasks.length === 0) {
    return null;
  }

  const [samples, mocks] = await Promise.all([
    readWrittenSamples({ goalId, userId }),
    tasks.some((task) => canCalibrateWritingTask(task))
      ? readLatestWrittenMocks({ goalId, userId })
      : [],
  ]);

  return projectWritten({ mocks, objective, samples, structure });
}
