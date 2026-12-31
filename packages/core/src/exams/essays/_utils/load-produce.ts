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
import { getWrittenTestName } from "../../_utils/written-tasks";
import { type ExamPicks, readExamPicks } from "../../choices/exam-choices";
import { type PlannedProduce } from "../produce-block";
import { keepWritingTasks } from "./kept-writing-tasks";
import { listPracticeWritingTasks } from "./practice-writing-tasks";

const SHARED_CLOCK_PRACTICE_MINUTES = 45;
const CLASS_TEST_PRACTICE_MINUTES = 8;

type Task = ReturnType<typeof listWrittenTasks>[number];

/** `test` is the written test the task is from, as the learner's plan names it. */
type DueTask = PlannedProduce & { test: string };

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
  graph,
  picks,
  privateExam,
  skippedAreas,
  structure,
  userId,
}: {
  examBlueprintId: string;
  graph?: PlanGraph;
  picks: ExamPicks;
  privateExam: boolean;
  skippedAreas: readonly string[];
  structure: ExamStructure;
  userId: string;
}) {
  const tasks = listPracticeWritingTasks({ classTest: privateExam, structure });

  const available = keepWritingTasks({ graph, picks, skippedAreas, structure, tasks });

  if (available.length === 0) {
    return [];
  }

  const independent = await loadWrittenSamples({
    scope: { examBlueprintId, firstDraft: true },
    userId,
  });

  const byTask = Map.groupBy(independent, ({ prompt }) => prompt.taskKey);

  const ranked = available.map((task) => ({
    last: byTask.get(task.key)?.[0]?.localDate.getTime() ?? 0,
    minutes: getEstimatedMinutes({ privateExam, task, tasks }),
    pacing: task.minutes ? ("estimated" as const) : ("practice" as const),
    section: task.section,
    taskKey: task.key,
    title: task.description,
  }));

  return ranked.toSorted(
    (first, second) => first.last - second.last || first.minutes - second.minutes,
  );
}

export async function loadProduce({
  blueprint: knownBlueprint,
  goal,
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
  userId: string;
}): Promise<DueTask | null> {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return null;
  }

  const blueprint =
    knownBlueprint === undefined ? await loadLearnerBlueprint(goal) : knownBlueprint;

  if (!blueprint || (blueprint.ownerId !== userId && blueprint.visibility !== "public")) {
    return null;
  }

  const { structure } = readLearnerExamContent(blueprint);

  const ordered = await rankWritingTasks({
    examBlueprintId: blueprint.id,
    graph: planGraph,
    picks: readExamPicks(planSettings),
    privateExam: Boolean(blueprint.ownerId),
    skippedAreas: parsePlanSettings(planSettings).skippedAreas,
    structure,
    userId,
  });

  const picked =
    taskKey === undefined ? ordered[0] : ordered.find((task) => task.taskKey === taskKey);

  if (!picked) {
    return null;
  }

  const { minutes, pacing, section, title } = picked;
  const test = getWrittenTestName({ section, structure });
  return { minutes, pacing, taskKey: picked.taskKey, test, title };
}
