import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { markLessonsAsked } from "../../lookahead/_utils/lessons-asked";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { type PathItem, isCloser } from "../../plans/path/path-item";
import {
  type PathBlock,
  getCloserKind,
  isPathFinished,
  listPathStages,
  toPathStage,
} from "../../plans/path/path-stages";
import { toIsoDate } from "../../plans/path/plan-date";
import { type StoryFacts } from "../../sessions/story-facts";
import { type StopKind } from "../goal-next-contract";
import { type BlockPlace, findBlockPlace, findCurrentBlock, listBlockItems } from "./current-block";
import { type PathFacts, loadPathFacts } from "./path-facts";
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

async function sumBrainPower({
  goalId,
  items,
  tx,
}: {
  goalId: string;
  items: readonly PathItem[];
  tx: TransactionClient;
}): Promise<number> {
  const ids = items.flatMap((item) => item.id ?? []);

  const [row] = await tx.$queryRaw<{ total: number }[]>`
    SELECT COALESCE(sum(b.brain_power), 0)::int AS total
    FROM study_session_blocks b JOIN study_sessions s ON s.id = b.session_id
    WHERE s.goal_id = ${goalId}::uuid AND b.status = 'completed'
      AND b.payload ->> 'planItemId' = ANY(${ids}::text[])
  `;

  return row?.total ?? 0;
}

async function loadTitle({
  block: { lessons },
  facts,
  tx,
}: {
  block: PathBlock<PathItem>;
  facts: PathFacts;
  tx: TransactionClient;
}): Promise<string | null> {
  const first = lessons.find((item) => item.status !== "skipped") ?? lessons[0];

  const chapter = first?.chapterId
    ? await tx.chapter.findUnique({ select: { title: true }, where: { id: first.chapterId } })
    : null;

  const topic = facts.graph.skills.find((skill) => skill.skillId === first?.skillId);
  return chapter?.title ?? topic?.name ?? first?.title ?? null;
}

function countStudiedLessons(items: readonly PathItem[]): number {
  return countLessonProgress(items.filter((item) => item.kind === "lesson")).studied;
}

function toStopKind({ facts, item }: { facts: PathFacts; item: PathItem }): StopKind {
  return isCloser(item) ? getCloserKind({ calls: facts.calls, kind: item.kind }) : "lesson";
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
      return toStopKind({ facts, item: current.next });
    default:
      return current satisfies never;
  }
}

/** The chapter this block was the last of, whose mind map is whole now. */
function findFinishedChapter({ facts, place }: { facts: PathFacts; place: BlockPlace }) {
  const chapterId = place.block.lessons.at(-1)?.chapterId ?? null;

  const left = facts.items.some(
    (item) => item.kind === "lesson" && item.chapterId === chapterId && item.status === "todo",
  );

  return left ? null : chapterId;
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
    brainPower: await sumBrainPower({ goalId: goal.id, items: rows, tx }),
    chapterId: findFinishedChapter({ facts, place }),
    id: `block:${item.id}`,
    kind: "block",
    lessonsDone: countStudiedLessons(rows),
    nextKind: getNextKind(facts),
    stops: rows.flatMap((row) =>
      row.status === "todo"
        ? []
        : [{ kind: toStopKind({ facts, item: row }), status: OVER[row.status] }],
    ),
    title: await loadTitle({ block: place.block, facts, tx }),
  };
}

async function toWonStage({ facts, goal, place: { stage }, tx }: Ended) {
  const stages = listPathStages(facts.items).filter((other) => other.number !== null);
  const next = stages.find((_, index) => stages[index - 1]?.id === stage.id);
  const open = next?.blocks.find(({ lessons }) => lessons.some((item) => item.status === "todo"));
  const title = open && (await loadTitle({ block: open, facts, tx }));

  return {
    brainPower: await sumBrainPower({ goalId: goal.id, items: stage.items, tx }),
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

async function oweBlockEnd({ facts, goal, item, now, tx }: Ended & { now: Date }): Promise<void> {
  await owePreparation(tx, { facts, goal, now });

  const secondTakes = await listSecondTakesOwed({ client: tx, facts, now, userId: goal.userId });

  await oweFollowUps({
    db: tx,
    followUps: [
      {
        input: {
          date: toIsoDate(getActivityDay({ finishedAt: now, goal })),
          endedAt: now.toISOString(),
          goalId: goal.id,
          itemId: item.id ?? undefined,
          timeZone: facts.timeZone,
        },
        kind: "checkDailyInsight",
      },
      ...secondTakes,
    ],
    userId: goal.userId,
  });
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
  const kind = toStopKind({ facts, item });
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

async function loadEnded(
  tx: TransactionClient,
  { itemId, now }: Pick<FinishedStop, "itemId" | "now">,
): Promise<Ended | null> {
  const saved = await tx.planItem.findUnique({
    select: { plan: { select: { goal: true } } },
    where: { id: itemId },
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
  const ended = await loadEnded(tx, { itemId, now });

  if (!ended) {
    return NOTHING_FINISHED;
  }

  const { facts, item, place } = ended;
  const { block, stage } = place;
  const blockOver = wasTodo && listBlockItems(block).every((row) => row.status !== "todo");
  // A lost or put-off fight left the path's to-do list without telling what it ended; its win does.
  const ends = wasTodo || (duel && outcome === "done");
  const stageOver = ends && stage.complete && stage.number !== null && outcome === "done";

  if (blockOver) {
    await oweBlockEnd({ ...ended, now });
  }

  const view = toPathStage({ calls: facts.calls, stage });
  const added = Number(item.kind === "lesson" && outcome === "done");

  return {
    ...(await toEndBeats({ blockOver, duel, ended, ends, outcome, stageOver })),
    stage: view && { ...view, before: view.lessonsDone - added },
  };
}
