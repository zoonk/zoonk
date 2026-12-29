import "server-only";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { measureLessons } from "../../plans/_utils/goal-number";
import { isPathFinished } from "../../plans/path/path-stages";
import { listOwnRows, listStageRows, listStages, toPathStage } from "../../plans/path/stages";
import { listPlayedLessons } from "../../playing/_utils/list-played-lessons";
import { type StoryFacts } from "../../sessions/story-facts";
import { findBlockPlace } from "./current-block";
import { oweAnotherPreparation, owePreparation } from "./owe-preparation";
import { loadPathFacts } from "./path-facts";
import { getPlanInstrument } from "./plan-instrument";
import { listSecondTakesOwed } from "./returning-lesson";
import { type EndedStop, isOver, toStageBeat, toWonStages } from "./stage-end";

export type FinishedStop = {
  itemId: string;
  now: Date;
  /** How the stop left the path's to-do list, or that its fight was lost. */
  outcome: "done" | "lost" | "skipped";
  /** False for one that was already passed over, so ending it ends nothing a second time. */
  wasTodo: boolean;
};

export type FinishFacts = Pick<StoryFacts, "finishedBlock" | "finishedGoalId"> & {
  completes: Extract<StoryFacts["opening"], { kind: "duelOutcome" }>["completes"];
  stage: Extract<StoryFacts["opening"], { kind: "done" }>["stage"];
};

const NOTHING_FINISHED: FinishFacts = { completes: null, stage: null };

async function oweBlockEnd({ facts, goal, now, tx }: EndedStop & { now: Date }): Promise<void> {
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

/**
 * A set to play plays its stage's lessons' sets again, so with none of them played it's passed over
 * too. Whether it was.
 */
async function passOverUnplayed({ facts, goal, item, stage, tx }: EndedStop): Promise<boolean> {
  const { lessons, practice } = stage;

  const due =
    getPlanInstrument(facts) !== null &&
    item.kind === "lesson" &&
    practice?.status === "todo" &&
    lessons.every((row) => row.status !== "todo") &&
    !facts.active.some(({ payload }) => payload.planItemId === practice.id);

  if (!due || !practice.id) {
    return false;
  }

  const played = await listPlayedLessons(tx, {
    lessonIds: lessons.flatMap((row) => row.lessonId ?? []),
    userId: goal.userId,
  });

  if (played.size > 0) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(eq(tables.planItems.id, practice.id))
      .returning({ id: tables.planItems.id }),
  );

  return true;
}

async function loadEnded(
  tx: TransactionClient,
  { itemId, now }: Pick<FinishedStop, "itemId" | "now">,
): Promise<EndedStop | null> {
  const saved = await tx.query.planItems.findFirst({
    columns: {},
    where: { id: itemId },
    with: { plan: { columns: {}, with: { goal: true } } },
  });

  const goal = saved?.plan.goal;
  const facts = goal ? await loadPathFacts({ client: tx, goal, now }) : null;
  const item = facts?.items.find(({ id }) => id === itemId);
  const place = facts && item ? findBlockPlace(facts.items, item.key) : null;

  return goal && facts && item && place
    ? { facts, goal, item, stage: place.stage, stages: listStages(facts.items), tx }
    : null;
}

/**
 * What the stop ended. A stage ends with its last lesson, once: the fight or the call after it shows
 * its own result.
 */
async function toEnding(
  ended: EndedStop,
  { duel, outcome, wasTodo }: Pick<FinishedStop, "outcome" | "wasTodo"> & { duel: boolean },
): Promise<Omit<FinishFacts, "stage">> {
  const { facts, goal, item, stage } = ended;
  const rows = listOwnRows(stage);

  if (outcome === "lost") {
    return { completes: null };
  }

  // A lost or put-off fight left the path's to-do list without telling what it ended; its win does.
  const ends = wasTodo || (duel && outcome === "done");
  const stageOver = wasTodo && rows.includes(item) && isOver(rows);

  return {
    completes: duel && outcome === "done" ? await toWonStages(ended) : null,
    ...(stageOver && { finishedBlock: await toStageBeat(ended) }),
    ...(ends && isPathFinished(facts.items) && { finishedGoalId: goal.id }),
  };
}

/**
 * Call in the transaction that finished, lost or skipped a stop, once its plan item and its block's
 * Brain Power are saved: what it ended for its story, with the work that end owes recorded.
 * `duel` is a fight's own showdown.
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

  const { facts, goal, item, stage } = ended;

  if (facts.passedCallIds.length > 0) {
    await tx
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(matching.planItems({ id: { in: facts.passedCallIds }, status: "todo" }));
  }

  if (wasTodo && isOver(listStageRows(stage))) {
    await oweBlockEnd({ ...ended, now });
  } else if (goal.status === "active") {
    // A learner may stop for the day after any lesson, and their next Review asks about it.
    await oweAnotherPreparation(tx, goal);
  }

  const view = toPathStage(stage);
  const added = Number(item.kind === "lesson" && outcome === "done");

  return {
    ...(await toEnding(ended, { duel, outcome, wasTodo })),
    stage: view && {
      ...view,
      before: view.lessonsDone - added,
      goalLessonsDone: measureLessons(facts.items).done,
    },
  };
}
