import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { recordFollowUps } from "../follow-ups/owe-follow-ups";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "../sessions/_utils/start-block-transaction";
import { appendBlock, ensureDayRecord, loadNewDayMissions } from "../sets/_utils/day-record";
import { loadSetFacts } from "../sets/_utils/set-facts";
import { planStopBlock } from "../sets/_utils/stop-blocks";
import { answerSeededMock, sitOwnQuestions, writeOwnQuestions } from "./start-seeded-mock";

type MockStopState = "mock-answered" | "mock-in-progress" | "mock-ready";

/** The mock stop a persona's history was ended on, with the block its start will sit. */
async function loadMockStop({ goalId, now }: { goalId: string; now: Date }) {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
  const facts = await loadSetFacts({ goal, now });
  const set = facts?.openSet;
  const stop = set?.stops.find((saved) => saved.kind === "mock" && saved.status === "todo");

  const plan =
    facts && set && stop
      ? await planStopBlock({ facts, goal, now, set, stop: { ...stop, title: stop.titleSnapshot } })
      : null;

  if (!facts || !set || !stop || plan?.status !== "ready") {
    throw new Error("A mock state needs an exam goal whose paper has questions. Try Ana.");
  }

  return { block: plan.block, facts, goal, set, stop };
}

/** Starts the mock stop as a learner's Start does, from questions written for this copy alone. */
async function startMockStop({ goalId, now }: { goalId: string; now: Date }): Promise<string> {
  const { block, facts, goal, stop } = await loadMockStop({ goalId, now });
  const missions = await loadNewDayMissions({ facts, goal, now });
  const mockSetup = await loadAnytimeMockSetup({ goal, wording: "store" });
  const perArea = block.payload.checkpoint?.mockQuestions ?? 0;

  const { data: blockId, error } = await safeAsync(() =>
    prisma.$transaction((tx) =>
      sitOwnQuestions({
        goal,
        perArea,
        start: async () => {
          const day = await ensureDayRecord(tx, { goal, missions, today: facts.today });
          const record = await appendBlock(tx, { block, record: day });
          const id = record.blocks.at(-1)?.id ?? "";

          await tx.goalSetStop.update({
            data: { blockId: id, minutes: block.estimatedMinutes },
            where: { id: stop.id },
          });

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
 * Seed tooling only. Brings a persona whose next stop is a mock to the named state: its questions
 * written and waiting, the mock running, or every question answered and not handed in. A waiting
 * mock opens by its set; a started one by its block.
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
  if (state === "mock-ready") {
    const { block, goal, set } = await loadMockStop({ goalId: copy.goalId, now });
    const perArea = block.payload.checkpoint?.mockQuestions ?? 0;

    await prisma.$transaction((tx) => writeOwnQuestions({ goal, perArea, tx }));

    return { id: set.id, kind: state };
  }

  const id = await startMockStop({ goalId: copy.goalId, now });

  if (state === "mock-answered") {
    await answerSeededMock({ blockId: id, userId: copy.userId });
  }

  return { id, kind: state };
}
