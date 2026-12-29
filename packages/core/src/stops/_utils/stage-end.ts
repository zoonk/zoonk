import "server-only";
import { type Goal, type TransactionClient, sql } from "@zoonk/db";
import { NOT_A_CAPSULE, lessonRunsWhere } from "../../lesson-player/_utils/lesson-runs";
import { measureStageGain } from "../../plans/_utils/goal-number";
import {
  STORY_ROAD_STAGES,
  findCurrentStage,
  getStageTitle,
  listRoadStages,
  loadStageCards,
  toRoad,
} from "../../plans/_utils/stage-view";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { type PathItem, isCloser } from "../../plans/path/path-item";
import { findNextItem, getCloserKind } from "../../plans/path/path-stages";
import { type Stage, listNumberedStages, listStageGroups } from "../../plans/path/stages";
import { type StoryFacts } from "../../sessions/story-facts";
import { type StopKind } from "../goal-next-contract";
import { findCurrentBlock } from "./current-block";
import { type PathFacts } from "./path-facts";

/** Lesson 1 played before its plan existed counts in its stage, though no stop of the path ran it. */
async function findOpeningBrainPower({
  counted,
  goal,
  items,
  tx,
}: {
  counted: ReadonlySet<string>;
  goal: Pick<Goal, "openingLessonId" | "userId">;
  items: readonly PathItem[];
  tx: TransactionClient;
}): Promise<number> {
  const opening = items.find(
    (item) =>
      item.lessonId !== null &&
      item.lessonId === goal.openingLessonId &&
      item.status === "done" &&
      !(item.id && counted.has(item.id)),
  );

  const run = opening?.lessonId
    ? await tx.query.learningEvents.findFirst({
        columns: { brainPower: true },
        orderBy: { endedAt: "asc" },
        where: {
          ...lessonRunsWhere({ lessonId: opening.lessonId, userId: goal.userId }),
          ...NOT_A_CAPSULE,
          endedAt: { isNotNull: true },
        },
      })
    : null;

  return run?.brainPower ?? 0;
}

async function sumBrainPower({
  goal,
  items,
  tx,
}: {
  goal: Pick<Goal, "id" | "openingLessonId" | "userId">;
  items: readonly PathItem[];
  tx: TransactionClient;
}): Promise<number> {
  const ids = items.flatMap((item) => item.id ?? []);

  const { rows } = await tx.execute<{ id: string; total: number }>(sql`
    SELECT b.payload ->> 'planItemId' AS id, COALESCE(sum(b.brain_power), 0)::int AS total
    FROM study_session_blocks b JOIN study_sessions s ON s.id = b.session_id
    WHERE s.goal_id = ${goal.id}::uuid AND b.status = 'completed'
      AND b.payload ->> 'planItemId' = ANY(${sql.param(ids)}::text[])
    GROUP BY 1
  `);

  const counted = new Set(rows.map((row) => row.id));
  const opening = await findOpeningBrainPower({ counted, goal, items, tx });

  return rows.reduce((total, row) => total + row.total, opening);
}

function countStudiedLessons(items: readonly PathItem[]): number {
  return countLessonProgress(items.filter((item) => item.kind === "lesson")).studied;
}

function toStopKind(item: PathItem): StopKind {
  return isCloser(item) ? getCloserKind(item.kind) : "lesson";
}

function getNextKind(facts: PathFacts): StopKind | null {
  const current = findCurrentBlock(facts);

  switch (current.kind) {
    case "finished":
      return null;
    case "longTask":
      return current.longTask.task.kind;
    case "preparing":
      return "lesson";
    case "lessons":
      return toStopKind(current.next);
    default:
      return current satisfies never;
  }
}

/** A stop just finished, with the path as it stands after it. */
export type EndedStop = {
  facts: PathFacts;
  goal: Goal;
  item: PathItem;
  /** The stage the stop is in, or the one it comes after. */
  stage: Stage<PathItem>;
  stages: Stage<PathItem>[];
  tx: TransactionClient;
};

const OVER = { done: "done", skipped: "skipped", testedOut: "known" } as const;

export function listStageRows({ lessons, practice }: Stage<PathItem>): PathItem[] {
  return practice ? [...lessons, practice] : lessons;
}

export function isOver(rows: readonly PathItem[]): boolean {
  return rows.every((row) => row.status !== "todo");
}

/**
 * The road around the place the learner goes next, or around the finished stage when they studied it
 * ahead of theirs.
 */
function listShownStages({ facts, stage, stages }: Pick<EndedStop, "facts" | "stage" | "stages">) {
  const numbered = listNumberedStages(stages);
  const finished = numbered.find(({ id }) => id === stage.id);
  const current = findCurrentStage({ next: findNextItem(facts.items), stages: numbered });
  const isBehind = current && finished && current.number < finished.number;

  return {
    numbered,
    shown: finished
      ? listRoadStages({
          center: isBehind ? finished : current,
          count: STORY_ROAD_STAGES,
          stages: numbered,
        })
      : [],
  };
}

export async function toStageBeat({
  facts,
  goal,
  item,
  stage,
  stages,
  tx,
}: EndedStop): Promise<NonNullable<StoryFacts["finishedBlock"]>> {
  const rows = listStageRows(stage);
  const { numbered, shown } = listShownStages({ facts, stage, stages });

  const cards = await loadStageCards({
    client: tx,
    graph: facts.graph,
    shown: [...shown, stage],
    stages,
  });

  const road = toRoad({ cards, items: facts.items, shown, stages: numbered });

  return {
    brainPower: await sumBrainPower({ goal, items: rows, tx }),
    id: `block:${item.id}`,
    kind: "block",
    lessonsDone: countStudiedLessons(rows),
    nextKind: getNextKind(facts),
    stage:
      road && stage.number !== null
        ? {
            goal: await measureStageGain({
              client: tx,
              goal,
              item,
              lessons: stage.lessons,
              plan: facts,
            }),
            number: stage.number,
            road,
          }
        : null,
    stops: rows.flatMap((row) =>
      row.status === "todo" ? [] : [{ kind: toStopKind(row), status: OVER[row.status] }],
    ),
    title: getStageTitle({ cards, lessons: stage.lessons }),
  };
}

/** What a won fight ended: the stages since the one before, once none has a lesson left to do. */
export async function toWonStages({
  facts,
  goal,
  item,
  stages,
  tx,
}: EndedStop): Promise<Extract<StoryFacts["opening"], { kind: "duelOutcome" }>["completes"]> {
  const group = listStageGroups(stages).find(({ closer }) => closer === item);
  const rows = group ? [...group.stages.flatMap((stage) => listStageRows(stage)), item] : [];
  const last = group?.stages.findLast(({ number }) => number !== null);

  if (!last?.number || !isOver(rows)) {
    return null;
  }

  const next = stages
    .slice(stages.indexOf(last) + 1)
    .find(({ lessons, number }) => number !== null && !isOver(lessons));

  return {
    brainPower: await sumBrainPower({ goal, items: rows, tx }),
    lessonsDone: countStudiedLessons(rows),
    next:
      next && next.number !== null
        ? {
            lessons: next.lessonsTotal,
            number: next.number,
            title: getStageTitle({
              cards: await loadStageCards({
                client: tx,
                graph: facts.graph,
                shown: [next],
                stages,
              }),
              lessons: next.lessons,
            }),
          }
        : null,
    number: last.number,
  };
}
