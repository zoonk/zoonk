import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { after } from "next/server";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../../../cache/tags";
import { startFollowUps } from "../../../follow-ups/follow-up-starter";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { loadSkillsToRelearn } from "../../../learner/_utils/load-skill-claims";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { analyzeMock, getMockMeasure } from "../mock-analysis";
import {
  type MockConditions,
  type MockResult,
  mockConditionsSchema,
  readStoredMockResult,
} from "../mock-contract";
import {
  type GradedQuestion,
  type MockGrading,
  getMockVerdicts,
  gradeMockPaper,
  loadMockGrading,
  readMockVerdicts,
  toGradedAnswers,
} from "./grade-mock";
import { HANDED_IN } from "./handed-in-mock";
import { loadExamPlanAreas, loadSkillAreas } from "./mock-candidates";
import { type KnownMockReads } from "./mock-view-parts";
import {
  type MockSitting,
  findMockSitting,
  getSectionDeadline,
  hasTimeRunOutAway,
} from "./owned-mock";
import { listHandInEssayWork } from "./settled-mock-work";

type HandInStatus = "expired" | "finished" | "notRunning";

/** What a hand-in answered, with the sitting it closed and what it read, so its view reads neither again. */
export type HandIn = { closed: MockSitting | null; known: KnownMockReads; status: HandInStatus };

const PREVIOUS_MOCKS_READ = 10;

export function withSectionTimeout({
  mock,
  now,
}: {
  mock: MockSitting;
  now: Date;
}): MockConditions {
  const { conditions, sectionIndex } = mock;

  const timedOut =
    sectionIndex < conditions.sections.length &&
    now.getTime() >= getSectionDeadline(mock).getTime();

  return timedOut
    ? { ...conditions, timedOutSections: [...conditions.timedOutSections, sectionIndex] }
    : conditions;
}

function isLike(mock: MockConditions, other: MockConditions): boolean {
  return (
    other.purpose !== "placement" &&
    other.scoring === mock.scoring &&
    JSON.stringify(other.shape) === JSON.stringify(mock.shape)
  );
}

/**
 * The latest scored mock of the same shape handed in before this one. A paper scored after its
 * hand-in, once its typed answers are graded, never compares with one handed in later.
 */
async function loadPreviousMeasure(mock: MockSitting): Promise<number | null> {
  if (!mock.goalId || mock.conditions.purpose === "placement") {
    return null;
  }

  const previous = await prisma.mockExam.findMany({
    orderBy: { finishedAt: "desc" },
    select: { conditions: true, result: true },
    take: PREVIOUS_MOCKS_READ,
    where: {
      goalId: mock.goalId,
      id: { not: mock.id },
      result: { not: { equals: null } },
      status: HANDED_IN,
      ...(mock.finishedAt && { finishedAt: { lt: mock.finishedAt } }),
    },
  });

  const like = previous.find((row) => {
    const conditions = mockConditionsSchema.safeParse(row.conditions).data;
    return conditions ? isLike(mock.conditions, conditions) : false;
  });

  const result = readStoredMockResult(like?.result);
  return result ? getMockMeasure(result) : null;
}

/** Only a placement teaches its misses again, from the skills it found before its answers count. */
async function loadSkillsToRelearnOn(mock: MockSitting, grading: MockGrading) {
  if (!mock.goalId || mock.conditions.purpose !== "placement") {
    return new Set<string>();
  }

  return loadSkillsToRelearn({
    goalId: mock.goalId,
    skillIds: [...new Set([...grading.items.values()].map((item) => item.skillId))],
    userId: mock.userId,
  });
}

async function readHandIn({ mock, timeZone }: { mock: MockSitting; timeZone: string }) {
  const [grading, planAreas, previous] = await Promise.all([
    loadMockGrading(mock),
    mock.goalId
      ? loadExamPlanAreas(mock.goalId)
      : { areas: new Map<string, string>(), graph: parsePlanGraph(null) },
    loadPreviousMeasure(mock),
  ]);

  const relearn = await loadSkillsToRelearnOn(mock, grading);
  return { areas: planAreas.areas, grading, planAreas, previous, relearn, timeZone };
}

type HandInReads = Awaited<ReturnType<typeof readHandIn>>;

/** Which drafts were graded: a save that lands while the hand-in waits for the lock changes it. */
function getDraftsFingerprint(mock: Pick<MockSitting, "answers">): string {
  const drafts = mock.answers.map((draft) => `${draft.itemId}:${draft.revision ?? ""}`).toSorted();

  return createHash("md5").update(drafts.join(",")).digest("hex");
}

type ScoreFacts = Pick<HandInReads, "areas" | "grading" | "previous">;

function scoreMock({
  conditions,
  questions,
  reads,
}: {
  conditions: MockConditions;
  questions: readonly GradedQuestion[];
  reads: ScoreFacts;
}): MockResult {
  const answers = toGradedAnswers({
    areas: reads.areas,
    grading: reads.grading,
    mock: { conditions },
    questions,
  });

  const spentMs = answers.reduce((sum, answer) => sum + answer.durationMs, 0);

  return analyzeMock({
    answers,
    conditions,
    minutesUsed: Math.round(spentMs / MS_PER_MINUTE),
    preparation: null,
    previous: reads.previous,
  });
}

/**
 * Closes the sitting with its score and verdicts, only if its drafts are still the ones graded. A
 * typed answer that needs a model leaves the score to the follow-up that grades it.
 */
async function closeSitting({
  mock,
  now,
  reads,
  tx,
}: {
  mock: MockSitting;
  now: Date;
  reads: HandInReads;
  tx: TransactionClient;
}): Promise<MockSitting | null> {
  const conditions = withSectionTimeout({ mock, now });

  // Typed answers of the sections closed earlier may already have a model's verdict.
  const graded = gradeMockPaper({
    grading: reads.grading,
    mock: { ...mock, conditions },
    verdicts: readMockVerdicts(mock.verdicts),
  });

  const result =
    graded.unresolved.length === 0
      ? scoreMock({ conditions, questions: graded.questions, reads })
      : null;

  const spendsUses = Boolean(mock.goalId) && conditions.purpose !== "placement";
  const verdicts = getMockVerdicts(graded);

  const closed = await tx.$queryRaw<{ id: string }[]>`
    WITH closed AS (
      UPDATE mock_exams
      SET status = 'handedIn',
        finished_at = ${now.toISOString()}::timestamp,
        conditions = ${JSON.stringify(conditions)}::jsonb,
        result = ${result ? JSON.stringify(result) : null}::jsonb,
        verdicts = coalesce(verdicts, '{}'::jsonb) || ${JSON.stringify(verdicts)}::jsonb,
        updated_at = ${now.toISOString()}::timestamp
      WHERE id = ${mock.id}::uuid
        AND status = 'active'
        AND section_index = ${mock.sectionIndex}
        AND (
          SELECT md5(coalesce(
            string_agg(item_id::text || ':' || coalesce(revision::text, ''), ',' ORDER BY item_id),
            ''
          ))
          FROM mock_exam_answers
          WHERE mock_exam_id = ${mock.id}::uuid
        ) = ${getDraftsFingerprint(mock)}
      RETURNING id
    ),
    spent AS (
      UPDATE mock_item_uses
      SET spent_at = ${now.toISOString()}::timestamp
      WHERE ${spendsUses}
        AND mock_exam_id IN (SELECT id FROM closed)
        AND (spent_at IS NULL OR spent_at > ${now.toISOString()}::timestamp)
    )
    SELECT id FROM closed
  `;

  if (closed.length === 0) {
    return null;
  }

  const relearnSkillIds = graded.questions.flatMap((question) =>
    question.grade.isCorrect || !reads.relearn.has(question.item.skillId)
      ? []
      : [question.item.skillId],
  );

  await oweFollowUps({
    db: tx,
    followUps: [
      {
        input: {
          mockId: mock.id,
          ...(relearnSkillIds.length > 0 && { relearnSkillIds: [...new Set(relearnSkillIds)] }),
          timeZone: reads.timeZone,
        },
        kind: "settleMock",
      },
      ...listHandInEssayWork({ mock, timeZone: reads.timeZone }),
    ],
    userId: mock.userId,
  });

  return {
    ...mock,
    conditions,
    finishedAt: now,
    result,
    status: "handedIn",
    updatedAt: now,
    verdicts,
  };
}

/** For a closed paper whose typed answers got their verdicts after the hand-in. */
export async function scoreClosedMock({
  grading,
  mock,
  questions,
}: {
  grading: MockGrading;
  mock: MockSitting;
  questions: readonly GradedQuestion[];
}): Promise<MockResult> {
  const [areas, previous] = await Promise.all([
    mock.goalId ? loadSkillAreas(mock.goalId) : new Map<string, string>(),
    loadPreviousMeasure(mock),
  ]);

  return scoreMock({ conditions: mock.conditions, questions, reads: { areas, grading, previous } });
}

/**
 * A repeated hand-in of a paper still settling starts its owed settlement again, in case the first
 * start was lost; a running one ignores the second start.
 */
export function wakeSettlement(mock: MockSitting | null): void {
  if (mock?.status === "handedIn") {
    after(() => startFollowUps(mock.userId));
  }
}

function toHandInStatus(mock: MockSitting | null, section: number): HandInStatus | null {
  if (mock?.status === "expired") {
    return "expired";
  }

  if (mock?.status === "handedIn" || mock?.status === "finished") {
    return "finished";
  }

  return mock?.status === "active" && mock.sectionIndex === section ? null : "notRunning";
}

/**
 * Closes the paper and keeps its score; a follow-up records what its answers change. The drafts are
 * graded before the learner lock, and the close counts only if no save landed since.
 */
export async function handInMock({
  mock,
  timeZone,
}: {
  mock: MockSitting;
  timeZone: string;
}): Promise<HandIn> {
  const reads = await readHandIn({ mock, timeZone });

  const known = { items: reads.grading.items, planAreas: reads.planAreas };

  const handIn = await writeLearnerChange<Omit<HandIn, "known">>(
    { userId: mock.userId },
    async (tx) => {
      const now = new Date();

      if (hasTimeRunOutAway({ mock, now: now.getTime() })) {
        return unchanged({ closed: null, status: "expired" as const });
      }

      const closed = await closeSitting({ mock, now, reads, tx });

      if (closed) {
        return { closed, status: "finished" };
      }

      // Another request handed it in, a section moved, or a save landed since the drafts were read.
      const current = await findMockSitting(tx, mock.id);
      const refused = toHandInStatus(current, mock.sectionIndex);

      if (refused || !current) {
        return unchanged({ closed: null, status: refused ?? ("notRunning" as const) });
      }

      const retried = await closeSitting({ mock: current, now, reads, tx });

      return retried
        ? { closed: retried, status: "finished" }
        : unchanged({ closed: null, status: "notRunning" as const });
    },
  );

  revalidateCacheTags([getLearnerModelCacheTag(mock.userId)]);
  return { ...handIn, known };
}
