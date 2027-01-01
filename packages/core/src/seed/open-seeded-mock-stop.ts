import "server-only";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { recordFollowUps } from "../follow-ups/owe-follow-ups";
import { listStageRows, listStages } from "../plans/path/stages";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "../sessions/_utils/start-block-transaction";
import { findCurrentBlock } from "../stops/_utils/current-block";
import { appendBlock, ensureDayRecord, loadNewDayMissions } from "../stops/_utils/day-record";
import { loadPathFacts } from "../stops/_utils/path-facts";
import { planStopBlock } from "../stops/_utils/stop-blocks";
import {
  PAPER_TIMEOUT,
  answerSeededMock,
  sitOwnQuestions,
  writeOwnQuestions,
} from "./start-seeded-mock";

type MockStopState = "mock-answered" | "mock-in-progress" | "mock-ready";

const DAYS_TO_EXAM = 21;

/** Puts the persona between two stages in its exam's last weeks, having asked for a mock every week. */
async function reachMock({ goalId, now }: { goalId: string; now: Date }): Promise<void> {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
  const facts = await loadPathFacts({ goal, now });

  if (!facts) {
    return;
  }

  const stages = listStages(facts.items).map((stage) => listStageRows(stage));
  const untouched = stages.findIndex((items) => items.every((item) => item.status === "todo"));

  const left = stages
    .slice(0, untouched)
    .flat()
    .flatMap((item) => (item.status === "todo" && item.id ? [item.id] : []));

  await db.transaction(async (tx) => {
    await tx
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(matching.planItems({ id: { in: [...left] } }));

    await tx
      .update(tables.goals)
      .set({ targetDate: addDays(facts.today, DAYS_TO_EXAM) })
      .where(eq(tables.goals.id, goalId))
      .returning()
      .then(foundRow);

    await tx
      .update(tables.plans)
      .set({
        settings: { ...facts.settings, mocks: { ...facts.settings.mocks, cadence: "weekly" } },
      })
      .where(eq(tables.plans.goalId, goalId))
      .returning()
      .then(foundRow);
  });
}

async function loadMockStop({ goalId, now }: { goalId: string; now: Date }) {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
  const facts = await loadPathFacts({ goal, now });
  const current = facts && findCurrentBlock(facts);

  const longTask =
    current?.kind === "longTask" && current.longTask.task.kind === "mock" ? current.longTask : null;

  const plan =
    facts && longTask
      ? await planStopBlock({ facts, goal, now, target: { kind: "longTask", longTask } })
      : null;

  if (!facts || !longTask || plan?.status !== "ready") {
    throw new Error("A mock state needs an exam goal on Plus whose paper has questions. Try Ana.");
  }

  return { block: plan.block, facts, goal };
}

/** Starts the mock stop as a learner's Start does, from questions written for this copy alone. */
async function startMockStop({ goalId, now }: { goalId: string; now: Date }): Promise<string> {
  const { block, facts, goal } = await loadMockStop({ goalId, now });
  const missions = await loadNewDayMissions({ facts, goal, now });
  const mockSetup = await loadAnytimeMockSetup({ goal, wording: "store" });
  const perArea = block.payload.checkpoint?.mockQuestions ?? 0;

  const { data: blockId, error } = await safeAsync(() =>
    db.transaction(
      (tx) =>
        sitOwnQuestions({
          goal,
          perArea,
          start: async () => {
            const day = await ensureDayRecord(tx, { goal, missions, today: facts.today });
            const record = await appendBlock(tx, { block, record: day });
            const id = record.blocks.at(-1)?.id ?? "";

            const started = await startBlockInTransaction({
              blockId: id,
              input: {},
              mockSetup,
              owe: recordFollowUps,
              session: record,
              timeZone: facts.timeZone,
              tx,
              userId: goal.userId,
            });

            if (started.status !== "ready") {
              throw new StudyBlockStartUnchangedError(started);
            }

            return id;
          },
          tx,
        }),
      PAPER_TIMEOUT,
    ),
  );

  const refused = error instanceof StudyBlockStartUnchangedError ? error.result.status : null;

  if (refused) {
    throw new Error(`The mock didn't start (${refused}): mocks are for Plus. Leave out --free.`);
  }

  if (error) {
    throw error;
  }

  return blockId;
}

/**
 * Seed tooling only. Brings a persona to the named state: a mock next with its questions written
 * and waiting, the mock running, or every question answered and not handed in. `id` is the started
 * mock's block; a waiting one opens from Learn.
 */
export async function openSeededMockStop({
  copy,
  now,
  state,
}: {
  copy: { goalId: string; userId: string };
  now: Date;
  state: MockStopState;
}) {
  await reachMock({ goalId: copy.goalId, now });

  if (state === "mock-ready") {
    const { block, goal } = await loadMockStop({ goalId: copy.goalId, now });
    const perArea = block.payload.checkpoint?.mockQuestions ?? 0;

    await db.transaction((tx) => writeOwnQuestions({ goal, perArea, tx }), PAPER_TIMEOUT);

    return;
  }

  const id = await startMockStop({ goalId: copy.goalId, now });

  if (state === "mock-answered") {
    await answerSeededMock({ blockId: id, userId: copy.userId });
  }

  return { id, kind: state };
}
