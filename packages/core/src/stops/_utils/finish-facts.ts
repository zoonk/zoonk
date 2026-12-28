import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { NOT_A_CAPSULE, lessonRunsWhere } from "../../lesson-player/_utils/lesson-runs";
import { markLessonsAsked } from "../../lookahead/_utils/lessons-asked";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { type PathItem, isCloser } from "../../plans/path/path-item";
import {
  getCloserKind,
  isPathFinished,
  listPathStages,
  toPathStage,
} from "../../plans/path/path-stages";
import { listPlayedLessons } from "../../playing/_utils/list-played-lessons";
import { type StoryFacts } from "../../sessions/story-facts";
import { type StopKind } from "../goal-next-contract";
import { loadBlockTitle } from "./block-title";
import { type BlockPlace, findBlockPlace, findCurrentBlock, listBlockItems } from "./current-block";
import { type PathFacts, loadPathFacts } from "./path-facts";
import { getPlanInstrument } from "./plan-instrument";
import { listSecondTakesOwed } from "./returning-lesson";

export type FinishedStop = {
  itemId: string;
  now: Date;
  /** How the stop left the path's to-do list, or that its fight was lost. */
  outcome: "done" | "lost" | "skipped";
  /** False for one that was already passed over, so ending it ends nothing a second time. */
  wasTodo: boolean;
};

export type FinishFacts = Pick<StoryFacts, "finishedBlock" | "finishedGoalId" | "stageWon"> & {
  completes: Extract<StoryFacts["opening"], { kind: "duelOutcome" }>["completes"];
  stage: Extract<StoryFacts["opening"], { kind: "done" }>["stage"];
};

const NOTHING_FINISHED: FinishFacts = { completes: null, stage: null };

/** Lesson 1 played before its plan existed counts in its block, though no stop of the path ran it. */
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

type Ended = {
  facts: PathFacts;
  goal: Goal;
  item: PathItem;
  place: BlockPlace;
  tx: TransactionClient;
};

const OVER = { done: "done", skipped: "skipped", testedOut: "known" } as const;

async function toBlockBeat({
  facts,
  goal,
  item,
  place,
  tx,
}: Ended): Promise<NonNullable<FinishFacts["finishedBlock"]>> {
  const rows = listBlockItems(place.block);

  return {
    brainPower: await sumBrainPower({ goal, items: rows, tx }),
    id: `block:${item.id}`,
    kind: "block",
    lessonsDone: countStudiedLessons(rows),
    nextKind: getNextKind(facts),
    stops: rows.flatMap((row) =>
      row.status === "todo" ? [] : [{ kind: toStopKind(row), status: OVER[row.status] }],
    ),
    title: await loadBlockTitle({ block: place.block, client: tx, facts }),
  };
}

async function toWonStage({ facts, goal, place: { stage }, tx }: Ended) {
  const stages = listPathStages(facts.items).filter((other) => other.number !== null);
  const next = stages.find((_, index) => stages[index - 1]?.id === stage.id);
  const open = next?.blocks.find(({ lessons }) => lessons.some((item) => item.status === "todo"));
  const title = open && (await loadBlockTitle({ block: open, client: tx, facts }));

  return {
    brainPower: await sumBrainPower({ goal, items: stage.items, tx }),
    lessonsDone: countStudiedLessons(stage.items),
    next:
      title && next && next.number !== null
        ? { lessons: next.lessonsTotal, number: next.number, title }
        : null,
    number: stage.number ?? 1,
  };
}

export async function owePreparation(
  tx: TransactionClient,
  { facts, goal, now }: { facts: PathFacts; goal: Goal; now: Date },
): Promise<void> {
  const preparing = findCurrentBlock(facts).kind === "preparing";
  const lessonsAskedAt = preparing ? await markLessonsAsked(tx, { goalId: goal.id, now }) : null;

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: goal.id, lessonsAskedAt }, kind: "prepareGoalLessons" }],
    userId: goal.userId,
  });
}

/**
 * Asks for the goal's preparation, which writes what its next Review is short of. An ask already
 * waiting does the same work and may be one the learner's next lessons wait for, so it stays.
 */
export async function oweReviewQuestions(
  tx: TransactionClient,
  goal: Pick<Goal, "id" | "userId">,
): Promise<void> {
  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: goal.id, lessonsAskedAt: null }, kind: "prepareGoalLessons" }],
    keepExisting: true,
    userId: goal.userId,
  });
}

async function oweBlockEnd({ facts, goal, now, tx }: Ended & { now: Date }): Promise<void> {
  await owePreparation(tx, { facts, goal, now });

  // Nobody writes a lesson another way or finds a pattern in what a device heard.
  if (getPlanInstrument(facts)) {
    return;
  }

  const secondTakes = await listSecondTakesOwed({
    client: tx,
    facts,
    goal,
    now,
    userId: goal.userId,
  });

  await oweFollowUps({ db: tx, followUps: secondTakes, userId: goal.userId });
}

async function toEndBeats({
  blockOver,
  duel,
  ended,
  ends,
  outcome,
  stageOver,
}: Pick<FinishedStop, "outcome"> & {
  blockOver: boolean;
  duel: boolean;
  ended: Ended;
  ends: boolean;
  stageOver: boolean;
}): Promise<Pick<FinishFacts, "completes" | "finishedBlock" | "finishedGoalId" | "stageWon">> {
  const { facts, goal, item } = ended;
  const won = stageOver ? await toWonStage(ended) : null;
  const kind = toStopKind(item);
  const goalOver = ends && outcome !== "lost" && isPathFinished(facts.items);

  return {
    completes: duel ? won : null,
    ...(blockOver && !won && outcome !== "lost" && { finishedBlock: await toBlockBeat(ended) }),
    ...(goalOver && { finishedGoalId: goal.id }),
    ...(won &&
      !duel && {
        stageWon: {
          ...won,
          by: kind === "lesson" || kind === "call" ? kind : ("practice" as const),
          id: `stageWon:${item.id}`,
          kind: "stageWon" as const,
        },
      }),
  };
}

/**
 * What closes a block plays its lessons' sets again, so with none of them played it's passed over
 * too. Whether it was.
 */
async function passOverUnplayed({ facts, goal, item, place, tx }: Ended): Promise<boolean> {
  const { closer } = place.block;
  const replayed = closer?.key === place.stage.end?.key ? place.stage.items : place.block.lessons;

  const due =
    getPlanInstrument(facts) !== null &&
    item.kind === "lesson" &&
    closer?.status === "todo" &&
    place.block.lessons.every((row) => row.status !== "todo") &&
    !facts.active.some(({ payload }) => payload.planItemId === closer.id);

  if (!due || !closer.id) {
    return false;
  }

  const played = await listPlayedLessons(tx, {
    lessonIds: replayed.flatMap((row) => row.lessonId ?? []),
    userId: goal.userId,
  });

  if (played.size > 0) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(eq(tables.planItems.id, closer.id))
      .returning({ id: tables.planItems.id }),
  );

  return true;
}

async function loadEnded(
  tx: TransactionClient,
  { itemId, now }: Pick<FinishedStop, "itemId" | "now">,
): Promise<Ended | null> {
  const saved = await tx.query.planItems.findFirst({
    columns: {},
    where: { id: itemId },
    with: { plan: { columns: {}, with: { goal: true } } },
  });

  const goal = saved?.plan.goal;
  const facts = goal ? await loadPathFacts({ client: tx, goal, now }) : null;
  const item = facts?.items.find(({ id }) => id === itemId);
  const place = facts && item ? findBlockPlace(facts.items, item.key) : null;

  return goal && facts && item && place ? { facts, goal, item, place, tx } : null;
}

/**
 * Call in the transaction that finished, lost or skipped a stop, once its plan item and its block's
 * Brain Power are saved: what it ended for its story, with the work that end owes recorded.
 * `duel` is a fight's own showdown, which celebrates the stage it completes.
 */
export async function settleFinishedStop(
  tx: TransactionClient,
  { duel = false, itemId, now, outcome, wasTodo }: FinishedStop & { duel?: boolean },
): Promise<FinishFacts> {
  const finished = await loadEnded(tx, { itemId, now });

  const ended =
    finished && (await passOverUnplayed(finished))
      ? await loadEnded(tx, { itemId, now })
      : finished;

  if (!ended) {
    return NOTHING_FINISHED;
  }

  const { facts, goal, item, place } = ended;
  const { block, stage } = place;

  if (facts.passedCallIds.length > 0) {
    await tx
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(matching.planItems({ id: { in: facts.passedCallIds }, status: "todo" }));
  }

  const blockOver = wasTodo && listBlockItems(block).every((row) => row.status !== "todo");
  // A lost or put-off fight left the path's to-do list without telling what it ended; its win does.
  const ends = wasTodo || (duel && outcome === "done");
  const stageOver = ends && stage.complete && stage.number !== null && outcome === "done";

  if (blockOver) {
    await oweBlockEnd({ ...ended, now });
  } else if (goal.status === "active") {
    // A learner may stop for the day after any lesson, and their next Review asks about it.
    await oweReviewQuestions(tx, goal);
  }

  const view = toPathStage(stage);
  const added = Number(item.kind === "lesson" && outcome === "done");

  return {
    ...(await toEndBeats({ blockOver, duel, ended, ends, outcome, stageOver })),
    stage: view && { ...view, before: view.lessonsDone - added },
  };
}
