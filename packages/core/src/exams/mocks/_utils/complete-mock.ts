import { prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { after } from "next/server";
import { trackLearnerEvents } from "../../../analytics/track-learner-event";
import "server-only";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../../../cache/tags";
import { type FollowUp } from "../../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { loadSkillsToRelearn } from "../../../learner/_utils/load-skill-claims";
import { restorePathLessons } from "../../../learner/_utils/restore-path-lessons";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { awardMilestones } from "../../../milestones/award-milestones";
import { grantGlasses } from "../../../milestones/grant-glasses";
import { readPreparationInputs } from "../../../preparation/_utils/load-preparation-inputs";
import { loadPreparationFacts } from "../../../preparation/_utils/preparation-facts";
import { measurePreparation } from "../../../preparation/section-preparation";
import { readBlockPayload } from "../../../sessions/block-payload";
import { finishStudyBlock } from "../../../sessions/finish-study-block";
import { NOTHING_REACHED, type Reached, getReached } from "../../../sessions/reached";
import { type ProgressChange } from "../../../stats/credit-activity";
import { type GradedMockAnswer, analyzeMock, getMockMeasure } from "../mock-analysis";
import {
  type MockConditions,
  type MockResult,
  mockConditionsSchema,
  readStoredMockResult,
} from "../mock-contract";
import { gradeMock, loadMockGrading } from "./grade-mock";
import { readMockEssayText } from "./mock-answers";
import { loadSkillAreas } from "./mock-candidates";
import { MOCK_BLANK_ANSWER } from "./mock-item-grading";
import { getAskedItemIds, getEssayItemIds } from "./mock-sections";
import { type MockSitting, type OwnedMock } from "./owned-mock";
import { settleAnytimeMock } from "./settle-anytime-mock";

type PreparationFacts = Awaited<ReturnType<typeof loadPreparationFacts>>;

/** Before and after a hand-in, from the same plan facts: only the learner's evidence is read again. */
async function measureGoalPreparation(facts: PreparationFacts | null) {
  if (!facts) {
    return null;
  }

  const now = new Date();
  const inputs = await readPreparationInputs({ facts, now });

  return measurePreparation({ ...inputs, asOf: now }).value;
}

async function measureBeforeHandIn(mock: MockSitting) {
  const facts = mock.goalId
    ? await loadPreparationFacts({ goalId: mock.goalId, userId: mock.userId })
    : null;

  return { before: await measureGoalPreparation(facts), facts };
}

/** Only a placement mock reads these here; any other mock's path refresh reads its own. */
async function loadMockSkillsToRelearn(mock: MockSitting): Promise<Set<string>> {
  if (!mock.goalId || mock.conditions.purpose !== "placement") {
    return new Set();
  }

  const asked = await prisma.item.findMany({
    select: { skillId: true },
    where: { id: { in: getAskedItemIds(mock.conditions).map((entry) => entry.itemId) } },
  });

  return loadSkillsToRelearn({
    goalId: mock.goalId,
    skillIds: [...new Set(asked.map((item) => item.skillId))],
    userId: mock.userId,
  });
}

const PREVIOUS_MOCKS_READ = 10;

function isLike(mock: MockConditions, other: MockConditions): boolean {
  return (
    other.purpose !== "placement" &&
    other.scoring === mock.scoring &&
    JSON.stringify(other.shape) === JSON.stringify(mock.shape)
  );
}

async function loadPreviousMeasure(mock: MockSitting): Promise<number | null> {
  if (!mock.goalId || mock.conditions.purpose === "placement") {
    return null;
  }

  const previous = await prisma.mockExam.findMany({
    orderBy: { finishedAt: "desc" },
    select: { conditions: true, result: true },
    take: PREVIOUS_MOCKS_READ,
    where: { goalId: mock.goalId, id: { not: mock.id }, status: "finished" },
  });

  const like = previous.find((row) => {
    const conditions = mockConditionsSchema.safeParse(row.conditions).data;
    return conditions ? isLike(mock.conditions, conditions) : false;
  });

  const result = readStoredMockResult(like?.result);
  return result ? getMockMeasure(result) : null;
}

async function keepAskedQuestions({ blockId, mock }: { blockId: string; mock: MockSitting }) {
  const asked = getAskedItemIds(mock.conditions).map((entry) => entry.itemId);

  await writeLearnerChange({ userId: mock.userId }, async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM study_session_blocks WHERE id = ${blockId}::uuid FOR UPDATE
    `;

    const block = await tx.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });
    const payload = readBlockPayload(block);

    if (
      asked.length === payload.itemIds.length &&
      asked.every((id, index) => id === payload.itemIds[index])
    ) {
      return unchanged(null);
    }

    await tx.studySessionBlock.update({
      data: { payload: { ...payload, itemIds: asked } },
      where: { id: blockId },
    });

    return null;
  });
}

async function settleMock({
  graded,
  mock,
  owned,
  timeZone,
}: {
  graded: readonly GradedMockAnswer[];
  mock: MockSitting;
  owned: OwnedMock;
  timeZone: string;
}): Promise<{ brainPower: ProgressChange | null; reached: Reached }> {
  if (!owned.block) {
    const progress = await settleAnytimeMock({ graded, mock, timeZone });

    return progress
      ? { brainPower: progress.brainPower, reached: getReached(progress) }
      : { brainPower: null, reached: NOTHING_REACHED };
  }

  await keepAskedQuestions({ blockId: owned.block.id, mock });

  const finished = await finishStudyBlock({
    blockId: owned.block.id,
    input: { timeZone },
    sessionId: owned.block.sessionId,
  });

  return {
    brainPower: null,
    reached: finished.status === "ready" ? finished.completion.reached : NOTHING_REACHED,
  };
}

async function trackCompletion({
  graded,
  mock,
  result,
}: {
  graded: readonly GradedMockAnswer[];
  mock: MockSitting;
  result: MockResult;
}) {
  await trackLearnerEvents({
    events: [
      {
        name: "Big Challenge Finished",
        properties: { correct: result.correct, questions: result.total },
      },
      {
        name: "Mock Exam Completed",
        properties: {
          correct: result.correct,
          exam_blueprint_id: mock.examBlueprintId,
          minutes: Math.round(result.minutesUsed),
          questions: graded.length,
        },
      },
    ],
    goalId: mock.goalId,
    userId: mock.userId,
  });
}

/** Placement sets the plan's start, which its next screen shows; other mocks owe their replan. */
async function restorePlacementLessons({
  graded,
  mock,
  toRelearn,
}: {
  graded: readonly GradedMockAnswer[];
  mock: MockSitting;
  toRelearn: ReadonlySet<string>;
}): Promise<void> {
  if (!mock.goalId || mock.conditions.purpose !== "placement") {
    return;
  }

  await restorePathLessons({
    goalId: mock.goalId,
    now: new Date(),
    skillIds: graded.flatMap((answer) =>
      answer.outcome !== "right" && toRelearn.has(answer.skill.id) ? [answer.skill.id] : [],
    ),
  });
}

/**
 * What grading and the result read before anything is written. None of it depends on the claim, so
 * a hand-in starts these alongside it.
 */
export function readHandIn(mock: MockSitting) {
  return Promise.all([
    mock.goalId ? loadSkillAreas(mock.goalId) : new Map<string, string>(),
    measureBeforeHandIn(mock),
    loadPreviousMeasure(mock),
    loadMockSkillsToRelearn(mock),
    loadMockGrading(mock),
  ]);
}

export async function completeMock({
  mock,
  owned,
  reads = readHandIn(mock),
  timeZone,
}: {
  mock: MockSitting;
  owned: OwnedMock;
  /** Already started alongside the claim; read here when absent. */
  reads?: ReturnType<typeof readHandIn>;
  timeZone: string;
}): Promise<MockResult> {
  const [areas, { before, facts }, previous, toRelearn, grading] = await reads;

  const graded = await gradeMock({
    areas,
    grading,
    mock,
    practicedLanguage: owned.goal?.targetLanguage ?? null,
    sessionId: owned.block?.sessionId ?? null,
    timeZone,
  });

  const { brainPower, reached } = await settleMock({ graded, mock, owned, timeZone });

  const [measured] = await Promise.all([
    measureGoalPreparation(facts),
    brainPower && awardMilestones({ brainPower, userId: mock.userId }),
  ]);

  const spentMs = graded.reduce((sum, answer) => sum + answer.durationMs, 0);

  const result = analyzeMock({
    answers: graded,
    conditions: mock.conditions,
    minutesUsed: Math.round(spentMs / MS_PER_MINUTE),
    preparation: before === null || measured === null ? null : { after: measured, before },
    previous,
  });

  const finished = await writeLearnerChange({ userId: mock.userId }, async (tx) => {
    const glasses = await grantGlasses(tx, { glasses: "goggles", userId: mock.userId });

    const { count } = await tx.mockExam.updateMany({
      data: {
        finishedAt: new Date(),
        result: { ...result, ...(glasses && { glasses }), reached },
        status: "finished",
      },
      where: { id: mock.id, status: "active" },
    });

    if (!count) {
      return unchanged(count);
    }

    const followUps: FollowUp[] = [];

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

    if (mock.conditions.writingAdmissionId) {
      const itemIds = getEssayItemIds(mock.conditions).filter((itemId) =>
        readMockEssayText(mock.answers.find((answer) => answer.itemId === itemId)?.answer),
      );

      if (itemIds.length > 0) {
        followUps.push({
          input: { goalId: mock.goalId, itemIds, mockId: mock.id, timeZone },
          kind: "gradeMockEssays",
        });
      }
    }

    if (mock.goalId && mock.conditions.purpose !== "placement") {
      const now = new Date();

      await tx.mockItemUse.updateMany({
        data: { spentAt: now },
        where: { OR: [{ spentAt: null }, { spentAt: { gt: now } }], mockExamId: mock.id },
      });

      followUps.push(
        {
          input: { examBlueprintId: mock.examBlueprintId, goalId: mock.goalId, later: true },
          kind: "prepareMockSupply",
        },
        // After the mock counts as finished, so the plan reads it as the latest one.
        { input: { goalId: mock.goalId, timeZone }, kind: "catchUpMockReplan" },
      );
    }

    await oweFollowUps({ db: tx, followUps, userId: mock.userId });
    return count;
  });

  if (finished === 0) {
    return result;
  }

  await restorePlacementLessons({ graded, mock, toRelearn });

  revalidateCacheTags([getLearnerModelCacheTag(mock.userId)]);
  after(() => trackCompletion({ graded, mock, result }));

  return result;
}
