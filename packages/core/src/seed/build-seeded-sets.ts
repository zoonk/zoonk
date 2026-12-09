import "server-only";
import { type Goal, type GoalSetStop, prisma } from "@zoonk/db";
import { type SeededPast, type SeededToday } from "@zoonk/db/prisma/seed";
import { loadNewDayMissions } from "../sets/_utils/day-record";
import { type SetFacts, loadSetFacts } from "../sets/_utils/set-facts";
import { loadSetTitle } from "../sets/_utils/set-title";
import { planStopBlock } from "../sets/_utils/stop-blocks";
import { loadRightAnswers } from "./load-right-answers";
import {
  type SeededSet,
  type SeededStop,
  replaySeededSets,
  withMockNext,
} from "./replay-seeded-sets";

type StopBlock = { brainPower: number; estimatedMinutes: number | null; id: string };

/** What the persona did before today, as the seed's sessions and plan items record it. */
async function loadHistory({
  facts,
  goal,
  past,
}: {
  facts: SetFacts;
  goal: Goal;
  past: SeededPast;
}) {
  const [items, mocks, blocks] = await Promise.all([
    prisma.planItem.findMany({
      select: { completedAt: true, id: true },
      where: { plan: { goalId: goal.id }, status: "done" },
    }),
    prisma.mockExam.findMany({
      orderBy: { finishedAt: "asc" },
      select: { blockId: true, finishedAt: true },
      where: { finishedAt: { not: null }, goalId: goal.id, status: "finished" },
    }),
    prisma.studySessionBlock.findMany({
      orderBy: { completedAt: "asc" },
      select: {
        brainPower: true,
        completedAt: true,
        estimatedMinutes: true,
        id: true,
        kind: true,
        lessonId: true,
      },
      where: { session: { goalId: goal.id }, status: "completed" },
    }),
  ]);

  const completedAt = new Map(items.map((item) => [item.id, item.completedAt]));
  const byId = new Map(blocks.map((block) => [block.id, block]));

  // The first time the persona finished each lesson: a later block is a replay.
  const byLesson = new Map(
    blocks
      .toReversed()
      .flatMap((block) =>
        block.kind === "learn" && block.lessonId ? [[block.lessonId, block] as const] : [],
      ),
  );

  const bosses = new Map(
    past.checkpoints.flatMap((checkpoint) =>
      checkpoint.kind === "boss" && checkpoint.planItemId
        ? [[checkpoint.planItemId, byId.get(checkpoint.blockId)] as const]
        : [],
    ),
  );

  const done = facts.items.filter((item) => item.status === "done");

  return {
    blockOf: (stop: SeededStop): StopBlock | undefined =>
      stop.kind === "lesson"
        ? byLesson.get(stop.lessonId ?? "")
        : bosses.get(stop.planItemId ?? ""),
    doneAt: new Map(
      done.map((item) => [
        item.key,
        completedAt.get(item.id ?? "") ??
          byLesson.get(item.lessonId ?? "")?.completedAt ??
          goal.createdAt,
      ]),
    ),
    mocks: mocks.flatMap((mock) => {
      const block = byId.get(mock.blockId ?? "");
      return mock.finishedAt ? [{ block, finishedAt: mock.finishedAt }] : [];
    }),
  };
}

type History = Awaited<ReturnType<typeof loadHistory>>;

/** Gives each finished stop the block the persona did it in; a block serves one stop. */
function linkBlocks({ history, sets }: { history: History; sets: readonly SeededSet[] }) {
  const used = new Set<string>();
  const mocks = [...history.mocks];

  return sets.map((set) => ({
    ...set,
    stops: set.stops.map((stop) => {
      const found =
        stop.status === "done" && stop.kind === "mock"
          ? mocks.shift()?.block
          : history.blockOf(stop);

      const block = stop.status === "done" && found && !used.has(found.id) ? found : undefined;

      if (block) {
        used.add(block.id);
      }

      return { ...stop, block };
    }),
  }));
}

async function writeSets({
  facts,
  goal,
  sets,
}: {
  facts: SetFacts;
  goal: Goal;
  sets: ReturnType<typeof linkBlocks>;
}) {
  const titles = await Promise.all(sets.map((set) => loadSetTitle({ client: prisma, facts, set })));

  await prisma.$transaction(
    sets.map(({ stops, ...set }, index) =>
      prisma.goalSet.create({
        data: {
          ...set,
          goalId: goal.id,
          stops: {
            create: stops.map(({ block, title, ...stop }, position) => ({
              ...stop,
              blockId: block?.id,
              brainPower: block?.brainPower ?? 0,
              minutes: block?.estimatedMinutes,
              position,
              titleSnapshot: title,
            })),
          },
          title: titles[index] ?? null,
        },
      }),
    ),
  );
}

type TodayBlock = {
  brainPower: number;
  completedAt: Date | null;
  estimatedMinutes: number | null;
  id: string;
  lessonId: string | null;
  status: string;
};

async function settleTodayStop({
  block,
  goal,
  stop,
}: {
  block: TodayBlock;
  goal: Goal;
  stop: GoalSetStop;
}) {
  const isDone = block.status === "completed";

  await prisma.goalSetStop.update({
    data: {
      blockId: block.id,
      brainPower: isDone ? block.brainPower : 0,
      finishedAt: isDone ? block.completedAt : null,
      minutes: block.estimatedMinutes,
      status: isDone ? "done" : "todo",
    },
    where: { id: stop.id },
  });

  if (isDone && block.lessonId) {
    await prisma.planItem.updateMany({
      data: { completedAt: block.completedAt, status: "done" },
      where: { lessonId: block.lessonId, plan: { goalId: goal.id }, status: "todo" },
    });
  }
}

/**
 * Today's record holds what the persona started of its open set, in the set's order: the stops it
 * finished and the one it's in. Nothing it hasn't started is saved, as for a learner.
 */
async function writeToday({ goal, today }: { goal: Goal; today: SeededToday }) {
  const facts = await loadSetFacts({ goal, now: today.now });
  const open = facts?.openSet;

  if (!facts || !open) {
    return;
  }

  const todo = open.stops.filter((stop) => stop.status === "todo");

  const plans = await Promise.all(
    todo.map((stop) =>
      planStopBlock({
        facts,
        goal,
        now: today.now,
        set: open,
        stop: { ...stop, title: stop.titleSnapshot },
      }),
    ),
  );

  const unready = plans.findIndex((plan) => plan.status !== "ready");

  const blocks = plans
    .slice(0, unready === -1 ? plans.length : unready)
    .flatMap((plan) => (plan.status === "ready" ? [plan.block] : []));

  if (blocks.length === 0) {
    return;
  }

  const missions = await loadNewDayMissions({ facts, goal, now: today.now });

  await today.write(
    {
      answers: await loadRightAnswers({ blocks, today }),
      blocks,
      freshStart: null,
      missions: missions ?? {},
      planVersion: null,
      plannedMinutes: blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0),
    },
    true,
  );

  await prisma.studySessionBlock.deleteMany({
    where: { sessionId: today.sessionId, status: "pending" },
  });

  const started = await prisma.studySessionBlock.findMany({
    orderBy: { position: "asc" },
    where: { sessionId: today.sessionId },
  });

  await Promise.all(
    started.flatMap((block, index) => {
      const stop = todo[index];
      return stop ? [settleTodayStop({ block, goal, stop })] : [];
    }),
  );

  const finished = started.filter((block) => block.status === "completed");

  if (finished.length === todo.length) {
    await prisma.goalSet.update({
      data: { finishedAt: finished.at(-1)?.completedAt ?? today.now },
      where: { id: open.id },
    });
  }
}

/**
 * Seed tooling only. Turns a persona's history into the sets a learner would have had: every set
 * it studied through is finished, the one it's in is open, today's record holds what it started
 * today, and each finished block belongs to the day it was finished on.
 */
export async function buildSeededSets({
  goalId,
  mockNext = false,
  now,
  past,
  today,
}: {
  goalId: string;
  /** Leaves a mock as the persona's next stop, with nothing started today. */
  mockNext?: boolean;
  now: Date;
  past: SeededPast;
  today: SeededToday | null;
}) {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

  // The seed writes the persona's sessions again on every run, so its sets are built again too.
  await prisma.goalSet.deleteMany({ where: { goalId } });

  const facts = await loadSetFacts({ goal, now });

  if (!facts) {
    return;
  }

  const history = await loadHistory({ facts, goal, past });

  const replayed = replaySeededSets({
    facts,
    history: { doneAt: history.doneAt, mocks: history.mocks.map((mock) => mock.finishedAt) },
    items: facts.items,
    now,
  });

  const sets = mockNext ? withMockNext({ now, sets: replayed }) : replayed;

  await writeSets({ facts, goal, sets: linkBlocks({ history, sets }) });

  if (today && !mockNext) {
    await writeToday({ goal, today });
  }

  await prisma.$executeRaw`
    UPDATE study_session_blocks block SET finished_on = session.local_date
    FROM study_sessions session
    WHERE block.session_id = session.id AND session.goal_id = ${goalId}::uuid
      AND block.status = 'completed' AND block.finished_on IS NULL
  `;
}
