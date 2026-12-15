import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { adoptStudyZone } from "../../learner/_utils/goal-time-zone";
import { restorePathLessons } from "../../learner/_utils/restore-path-lessons";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { persistLearnerAnswers, publishLearnerAnswer } from "../../learner/record-learner-answer";
import { grantGlasses } from "../../milestones/grant-glasses";
import { readPreparationInputs } from "../../preparation/_utils/load-preparation-inputs";
import { loadPreparationFacts } from "../../preparation/_utils/preparation-facts";
import { measurePreparation } from "../../preparation/section-preparation";
import { settleQuestionBlockIn } from "../../sessions/_utils/settle-question-block";
import { findStudyBlockFor } from "../../sessions/_utils/study-session-access";
import { readBlockPayload } from "../../sessions/block-payload";
import { finishStudyBlockFor } from "../../sessions/finish-study-block";
import { NOTHING_REACHED, type Reached, getReached } from "../../sessions/reached";
import {
  type GradedQuestion,
  type MockGrading,
  gradeMockPaper,
  loadMockGrading,
  readMockVerdicts,
  toLearnerAnswers,
} from "./_utils/grade-mock";
import { scoreClosedMock } from "./_utils/hand-in-mock";
import { MOCK_BLANK_ANSWER } from "./_utils/mock-item-grading";
import { getAskedItemIds } from "./_utils/mock-sections";
import { type MockSitting, findMockSitting } from "./_utils/owned-mock";
import { creditAnytimeMock } from "./_utils/settle-anytime-mock";
import { listSettledMockWork, trackMockCompletion } from "./_utils/settled-mock-work";
import { type MockResult, readStoredMockResult } from "./mock-contract";

type SettleMockInput = {
  mockId: string;
  relearnSkillIds?: readonly string[];
  timeZone: string;
  userId: string;
};

type PlanBlock = Extract<Awaited<ReturnType<typeof findStudyBlockFor>>, { status: "ready" }>;

type SettleFacts = {
  finishedAt: Date;
  grading: MockGrading;
  mock: MockSitting;
  plan: PlanBlock | null;
  preparation: Awaited<ReturnType<typeof loadPreparationFacts>> | null;
  questions: GradedQuestion[];
  result: MockResult;
};

function isSettled(result: unknown): boolean {
  return typeof result === "object" && result !== null && "reached" in result;
}

async function findPlanBlock(mock: MockSitting): Promise<PlanBlock | null> {
  if (!mock.blockId) {
    return null;
  }

  const block = await prisma.studySessionBlock.findUnique({
    select: { sessionId: true },
    where: { id: mock.blockId },
  });

  const owned = block
    ? await findStudyBlockFor({
        blockId: mock.blockId,
        sessionId: block.sessionId,
        userId: mock.userId,
      })
    : null;

  return owned?.status === "ready" ? owned : null;
}

async function measureIn({
  facts,
  now,
  tx,
}: {
  facts: SettleFacts["preparation"];
  now: Date;
  tx: TransactionClient;
}): Promise<number | null> {
  if (!facts) {
    return null;
  }

  const inputs = await readPreparationInputs({ db: tx, facts, now });
  return measurePreparation({ ...inputs, asOf: now }).value;
}

/** The asked questions, so the block counts what the learner sat rather than what it planned. */
async function keepAskedQuestions({
  blockId,
  mock,
  tx,
}: {
  blockId: string;
  mock: MockSitting;
  tx: TransactionClient;
}) {
  const asked = getAskedItemIds(mock.conditions).map((entry) => entry.itemId);
  const block = await tx.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });
  const payload = readBlockPayload(block);

  if (
    asked.length !== payload.itemIds.length ||
    asked.some((id, index) => id !== payload.itemIds[index])
  ) {
    await tx.studySessionBlock.update({
      data: { payload: { ...payload, itemIds: asked } },
      where: { id: blockId },
    });
  }
}

async function creditMock({
  facts,
  timeZone,
  tx,
}: {
  facts: SettleFacts;
  timeZone: string;
  tx: TransactionClient;
}): Promise<Reached> {
  const { finishedAt, mock, plan, questions } = facts;

  if (!plan) {
    return creditAnytimeMock(tx, { finishedAt, mock, questions, timeZone });
  }

  await keepAskedQuestions({ blockId: plan.block.id, mock, tx });

  const settled = await settleQuestionBlockIn(tx, {
    block: plan.block,
    finishedAt,
    session: plan.session,
    // The day's own settlement may run first; it must know the mission this mock completed.
    source: { id: mock.id, kind: "mockExam" },
    timeZone,
    userId: mock.userId,
  });

  const story = settled.status === "ready" ? settled.settlement.payload.storyFacts : undefined;
  return story ? getReached(story) : NOTHING_REACHED;
}

/**
 * Records the answers, credits the mock and measures the goal's preparation around both, in one
 * write: a retry finds it all saved or none of it.
 */
async function settleProgress({
  facts,
  timeZone,
}: {
  facts: SettleFacts;
  timeZone: string;
}): Promise<{ recorded: Awaited<ReturnType<typeof persistLearnerAnswers>>; zone: string }> {
  const { finishedAt, mock } = facts;

  return writeLearnerChange({ planInputs: true, userId: mock.userId }, async (tx) => {
    const [locked] = await tx.$queryRaw<{ result: unknown; status: string }[]>`
      SELECT status, result FROM mock_exams WHERE id = ${mock.id}::uuid FOR UPDATE
    `;

    const zone = mock.blockId
      ? timeZone
      : await adoptStudyZone(tx, {
          goalId: mock.goalId,
          now: finishedAt,
          timeZone,
          userId: mock.userId,
        });

    if (locked?.status !== "handedIn" || isSettled(locked.result)) {
      return unchanged({ recorded: [], zone });
    }

    const measuredBefore = await measureIn({ facts: facts.preparation, now: finishedAt, tx });

    const recorded = await persistLearnerAnswers({
      inputs: toLearnerAnswers({
        answeredAt: finishedAt,
        mock,
        questions: facts.questions,
        sessionId: facts.plan?.session.id ?? null,
        timeZone: zone,
        userId: mock.userId,
      }),
      transaction: tx,
    });

    if (mock.conditions.purpose !== "placement") {
      await tx.$executeRaw`
        UPDATE attempts
        SET evidence = CASE WHEN answer->'mockReplay' = 'true'::jsonb
          THEN 'replay'::"AttemptEvidence" ELSE 'independent'::"AttemptEvidence" END
        WHERE mock_exam_id = ${mock.id}::uuid
          AND user_id = ${mock.userId}::uuid
          AND skill_id IS NOT NULL
          AND answer <> ${JSON.stringify(MOCK_BLANK_ANSWER)}::jsonb
      `;
    }

    const reached = await creditMock({ facts, timeZone: zone, tx });
    const measuredAfter = await measureIn({ facts: facts.preparation, now: finishedAt, tx });
    const glasses = await grantGlasses(tx, { glasses: "goggles", userId: mock.userId });

    const result = {
      ...facts.result,
      preparation:
        measuredBefore === null || measuredAfter === null
          ? null
          : { after: measuredAfter, before: measuredBefore },
      ...(glasses && { glasses }),
      reached,
    };

    await tx.mockExam.update({ data: { result }, where: { id: mock.id } });

    return { recorded, zone };
  });
}

/**
 * The replan reads only finished mocks, so the write that makes the mock one owes it: a run that
 * stops before this point owes it again when it's retried.
 */
async function finishSettledMock({
  mock,
  timeZone,
}: {
  mock: MockSitting;
  timeZone: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.mockExam.updateMany({
      data: { status: "finished" },
      where: { id: mock.id, status: "handedIn" },
    });

    if (count > 0) {
      await oweFollowUps({
        db: tx,
        followUps: listSettledMockWork({ mock, timeZone }),
        userId: mock.userId,
      });
    }

    return count > 0;
  });
}

async function readSettleFacts(mock: MockSitting): Promise<SettleFacts | null> {
  const grading = await loadMockGrading(mock);
  const verdicts = readMockVerdicts(mock.verdicts);
  const { questions, unresolved } = gradeMockPaper({ grading, mock, verdicts });

  if (unresolved.length > 0) {
    return null;
  }

  const [plan, preparation, result] = await Promise.all([
    findPlanBlock(mock),
    mock.goalId ? loadPreparationFacts({ goalId: mock.goalId, userId: mock.userId }) : null,
    readStoredMockResult(mock.result) ?? scoreClosedMock({ grading, mock, questions }),
  ]);

  return {
    finishedAt: mock.finishedAt ?? new Date(),
    grading,
    mock,
    plan,
    preparation,
    questions,
    result,
  };
}

/**
 * Internal, for the `settleMock` follow-up: `userId` comes from its row. Settles a handed-in mock's
 * progress, then its day and its placement's lessons, and marks it finished last, so the result
 * says it settled only once everything it earned is saved. Every step is safe to repeat.
 */
export async function settleMock({
  mockId,
  relearnSkillIds = [],
  timeZone,
  userId,
}: SettleMockInput): Promise<void> {
  const mock = await findMockSitting(prisma, mockId);

  if (mock?.userId !== userId || mock.status !== "handedIn") {
    return;
  }

  const facts = await readSettleFacts(mock);

  // A typed answer that became final after this run listed them owes its own settlement, which
  // grades it first.
  if (!facts) {
    return;
  }

  const { recorded, zone } = await settleProgress({ facts, timeZone });

  publishLearnerAnswer({
    events: recorded.flatMap(({ events }) => events),
    platform: null,
    userId,
  });

  if (facts.plan) {
    await finishStudyBlockFor({
      blockId: facts.plan.block.id,
      input: { timeZone },
      sessionId: facts.plan.session.id,
      userId,
    });
  }

  if (mock.goalId && relearnSkillIds.length > 0) {
    await restorePathLessons({
      goalId: mock.goalId,
      now: facts.finishedAt,
      skillIds: relearnSkillIds,
    });
  }

  const finished = await finishSettledMock({ mock, timeZone: zone });

  revalidateCacheTags([getLearnerModelCacheTag(userId)]);

  if (finished) {
    trackMockCompletion({ mock, result: facts.result });
  }
}
