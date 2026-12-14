import "server-only";
import { type Goal } from "@zoonk/db";
import { loadWrittenSamples } from "../../../learner/facts/written-samples";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { type listWrittenTasks } from "../../../library/exams/written-tasks";
import { type PlanGraph, parsePlanSettings } from "../../../plans/path/plan-state";
import { planWritingScope } from "../../../plans/path/plan-writing-scope";
import { type ExamPicks, readExamPicks } from "../../choices/exam-choices";
import { type PlannedProduce } from "../produce-block";
import { listPracticeWritingTasks } from "./practice-writing-tasks";
import { getWritingScope } from "./writing-scope";

const SHARED_CLOCK_PRACTICE_MINUTES = 45;
const CLASS_TEST_PRACTICE_MINUTES = 8;

type Task = ReturnType<typeof listWrittenTasks>[number];

function getEstimatedMinutes({
  task,
  tasks,
  privateExam,
}: {
  task: Task;
  tasks: readonly Task[];
  privateExam: boolean;
}): number {
  if (!task.minutes || task.minutes <= 0) {
    return privateExam ? CLASS_TEST_PRACTICE_MINUTES : SHARED_CLOCK_PRACTICE_MINUTES;
  }

  const sectionTasks = tasks.filter(({ section }) => section === task.section);
  const useLines = sectionTasks.every(({ lines }) => lines !== null);
  const weight = (entry: Task) => (useLines ? (entry.lines ?? 1) : 1);
  const total = sectionTasks.reduce((sum, entry) => sum + weight(entry) * entry.count, 0);

  return Math.max(1, Math.round((task.minutes * weight(task)) / total));
}

async function rankWritingTasks({
  examBlueprintId,
  keepsTask,
  picks,
  privateExam,
  structure,
  userId,
}: {
  examBlueprintId: string;
  keepsTask?: (task: Task) => boolean;
  picks: ExamPicks;
  privateExam: boolean;
  structure: ExamStructure;
  userId: string;
}) {
  const tasks = listPracticeWritingTasks({ classTest: privateExam, structure });

  const available = tasks.filter(
    (task) => (keepsTask?.(task) ?? true) && getWritingScope({ picks, structure, task }).available,
  );

  if (available.length === 0) {
    return [];
  }

  const independent = await loadWrittenSamples({
    scope: { examBlueprintId, firstDraft: true, wholeAnswers: true },
    userId,
  });

  const byTask = Map.groupBy(independent, ({ prompt }) => prompt.taskKey);

  const ranked = available.map((task) => ({
    last: byTask.get(task.key)?.[0]?.localDate.getTime() ?? 0,
    minutes: getEstimatedMinutes({ privateExam, task, tasks }),
    pacing: task.minutes ? ("estimated" as const) : ("practice" as const),
    taskKey: task.key,
    title: task.description,
    unit: "answer" as const,
  }));

  return ranked.toSorted(
    (first, second) => first.last - second.last || first.minutes - second.minutes,
  );
}

export async function loadProduce({
  blueprint: knownBlueprint,
  goal,
  keepsTask,
  planGraph,
  planSettings,
  taskKey,
  userId,
}: {
  blueprint?: LearnerExamBlueprint | null;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language">;
  planGraph?: PlanGraph;
  planSettings: unknown;
  taskKey?: string;
  keepsTask?: (task: Task) => boolean;
  userId: string;
}): Promise<PlannedProduce | null> {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return null;
  }

  const blueprint =
    knownBlueprint === undefined
      ? await loadLearnerBlueprint({
          examBlueprintId: goal.examBlueprintId,
          language: goal.language,
        })
      : knownBlueprint;

  if (!blueprint || (blueprint.ownerId !== userId && blueprint.visibility !== "public")) {
    return null;
  }

  const { structure } = readLearnerExamContent(blueprint);
  const settings = parsePlanSettings(planSettings);

  const scope =
    planGraph &&
    planWritingScope({ graph: planGraph, skippedAreas: settings.skippedAreas, structure });

  const ordered = await rankWritingTasks({
    examBlueprintId: blueprint.id,
    keepsTask: keepsTask ?? scope?.keepsTask,
    picks: readExamPicks(planSettings),
    privateExam: Boolean(blueprint.ownerId),
    structure,
    userId,
  });

  const picked =
    taskKey === undefined ? ordered[0] : ordered.find((task) => task.taskKey === taskKey);

  return picked ? { ...picked, placement: false } : null;
}
