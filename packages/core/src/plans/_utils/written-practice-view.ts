import { type Goal, db, desc, jsonAt } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { toChosenStructure } from "../../exams/choices/exam-choices";
import { unfinishedExtraWritingWhere } from "../../exams/essays/_utils/extra-writing-blocks";
import { getWritingScope, writingNeedsChoice } from "../../exams/essays/_utils/writing-scope";
import { indexWritingTasks } from "../../exams/essays/_utils/writing-task-positions";
import { canCalibrateWritingTask } from "../../exams/essays/writing-rubric-policy";
import { projectWrittenParts } from "../../exams/estimates/written-projection";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readExtraWritingLimit } from "../../learner/facts/extra-writing";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readLatestWrittenMocks } from "../../learner/facts/written-mocks";
import { type WrittenSample, readWrittenSamples } from "../../learner/facts/written-samples";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listWrittenTasks, statedWritingTasks } from "../../library/exams/written-tasks";
import { readBlockPayload } from "../../sessions/block-payload";
import { LESSONS_BETWEEN_ESSAYS, getWritingStart } from "../../stops/_utils/due-long-task";
import { getWrittenTestAreas } from "../path/graph-areas";
import { toIsoDate } from "../path/plan-date";
import { type PlanGraph, type PlanSettings } from "../path/plan-state";
import { keptWritingArea, planWritingScope } from "../path/plan-writing-scope";
import { getWrittenCadence } from "../path/written-practice";
import { type WrittenPractice } from "../written-practice-contract";
import { writtenHistory } from "./written-history";
import { getWrittenPartShare } from "./written-part-share";
import { getWrittenTrendShares } from "./written-trend-shares";

export function getWrittenPracticeView({
  goal,
  graph,
  noticeParts = [],
  settings,
}: {
  goal: Pick<Goal, "createdAt" | "kind" | "targetDate">;
  graph: PlanGraph;
  noticeParts?: readonly string[];
  settings: PlanSettings;
}): WrittenPractice | null {
  const parts = [...new Set([...getWrittenTestAreas(graph), ...noticeParts])].filter(
    keptWritingArea(settings.skippedAreas),
  );

  if (goal.kind !== "exam" || parts.length === 0) {
    return null;
  }

  const writingFrom = getWritingStart(goal);

  return {
    cadence: getWrittenCadence({ graph, settings }),
    finalWeeksFrom: writingFrom && toIsoDate(writingFrom),
    lessonsBetween: LESSONS_BETWEEN_ESSAYS,
    parts,
  };
}

async function loadWriteActions({
  goal,
  tasks,
}: {
  goal: Pick<Goal, "id" | "timezone" | "userId">;
  tasks: ReturnType<typeof listWrittenTasks>;
}) {
  const { id: goalId, userId } = goal;

  const [blocks, limit] = await Promise.all([
    db.query.studySessionBlocks.findMany({
      columns: { id: true, payload: true },
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        ...unfinishedExtraWritingWhere({ goalId, userId }),
        OR: tasks.map(({ key }) => ({
          RAW: (row) => jsonAt(row.payload, ["writing", "taskKey"]).eq(key),
        })),
      },
    }),
    getRequestInstant().then((date) =>
      readExtraWritingLimit(
        userId,
        toIsoDate(getDateInTimeZone({ date, timeZone: getAnswerTimeZone({ goal }) })),
      ),
    ),
  ]);

  const byTask = Map.groupBy(
    blocks.map((block) => ({ id: block.id, writing: readBlockPayload(block).writing })),
    ({ writing }) => writing?.taskKey,
  );

  return ({ key: taskKey }: ReturnType<typeof listWrittenTasks>[number]) => {
    const block = byTask.get(taskKey)?.[0];

    if (block?.writing?.admissionId) {
      return { availability: { status: "continue" as const }, blockId: block.id, taskKey };
    }

    const availability = limit
      ? { returnsOn: limit.returnsOn, status: "tomorrow" as const }
      : { status: "available" as const };

    return { availability, blockId: block?.id, taskKey };
  };
}

/** Never answered first, then by how long ago; `samples` come newest first. */
function orderByLastAnswer<Task extends { key: string }>({
  samples,
  tasks,
}: {
  samples: readonly WrittenSample[];
  tasks: readonly Task[];
}): Task[] {
  const last = ({ key }: Task) =>
    samples.find(({ prompt }) => prompt.taskKey === key)?.answeredAt.getTime() ?? 0;

  return tasks.toSorted((first, second) => last(first) - last(second));
}

const TREND_SAMPLES = 4;

export async function loadWrittenPracticeView({
  goal,
  graph,
  settings,
  structure,
}: Parameters<typeof getWrittenPracticeView>[0] & {
  goal: Pick<Goal, "id" | "timezone" | "userId">;
  structure: ExamStructure | null;
}): Promise<WrittenPractice | null> {
  const chosen = structure
    ? toChosenStructure({ includePendingWriting: true, picks: settings, structure })
    : null;

  if (settings.examSubjects.length > 0 && !chosen?.subjects.length) {
    return null;
  }

  const { keepsTask } = planWritingScope({
    graph,
    skippedAreas: settings.skippedAreas,
    structure: chosen,
  });

  const noticeTasks = listWrittenTasks({ structure: chosen });
  const tasks = noticeTasks.filter((task) => keepsTask(task));

  if (noticeTasks.length > 0 && tasks.length === 0) {
    return null;
  }

  const base = getWrittenPracticeView({
    goal,
    graph,
    noticeParts: tasks.map((task) => task.section),
    settings,
  });

  if (!base || !structure || tasks.length === 0) {
    return base;
  }

  const writingTasks = indexWritingTasks(listWrittenTasks({ structure }));

  const scopes = new Map(
    tasks.map((task) => [task.key, getWritingScope({ picks: settings, structure, task })]),
  );

  const writable = tasks.filter(({ key }) => scopes.get(key)?.available);

  const [samples, mocks, writeAction] = await Promise.all([
    readWrittenSamples({ goalId: goal.id, userId: goal.userId }),
    tasks.some((task) => canCalibrateWritingTask(task))
      ? readLatestWrittenMocks({ goalId: goal.id, userId: goal.userId })
      : [],
    writable.length > 0 ? loadWriteActions({ goal, tasks: writable }) : null,
  ]);

  const points = projectWrittenParts({ mocks, samples, structure: chosen, tasks });

  return {
    ...base,
    subjects: points.map((part) => {
      const ownTasks = tasks.filter((task) => task.section === part.name);

      const stated = statedWritingTasks(ownTasks);

      const own = samples.filter(
        ({ prompt }) =>
          prompt.part === part.name || ownTasks.some((task) => task.key === prompt.taskKey),
      );

      const share = getWrittenPartShare({ part: part.name, structure: chosen ?? structure });

      return {
        answers: writtenHistory(own),
        availability: writingNeedsChoice(
          ownTasks.flatMap(({ key }) => scopes.get(key)?.missingChoices ?? []),
        ),
        decimals: part.decimals,
        minutes: ownTasks[0]?.minutes ?? null,
        points: {
          ...part,
          tasks: part.tasks.map((task) => ({ ...task, writingTask: writingTasks.get(task.key) })),
        },
        ...(stated.length > 0 && { questions: stated.reduce((sum, task) => sum + task.count, 0) }),
        scale: part.scale,
        share,
        tasks: stated,
        trend: own
          .filter((sample) => sample.answer.conditions.version === "firstDraft")
          .slice(0, TREND_SAMPLES)
          .toReversed()
          .map((sample) => {
            const {
              answer: { grade },
              localDate,
              numericEligible,
              prompt,
            } = sample;

            return {
              ...getWrittenTrendShares({ criteria: prompt.criteria, grade, numericEligible }),
              date: toIsoDate(localDate),
              errors: grade.errorCount,
            };
          }),
        // The one written longest ago first, so "Write" on the page starts it.
        writeActions: orderByLastAnswer({ samples: own, tasks: ownTasks }).flatMap<
          NonNullable<NonNullable<WrittenPractice["subjects"]>[number]["writeActions"]>[number]
        >((task) => {
          const scope = scopes.get(task.key);
          const availability = writingNeedsChoice(scope?.missingChoices ?? []);
          const writingTask = writingTasks.get(task.key);

          if (availability) {
            return [{ availability, taskKey: task.key, writingTask }];
          }

          const action = scope?.available && writeAction?.(task);
          return action ? [{ ...action, writingTask }] : [];
        }),
      };
    }),
  };
}
