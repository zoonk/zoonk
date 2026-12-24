import "server-only";
import { and, prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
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
  gradeMockPaper,
  loadMockGrading,
  readMockVerdicts,
  toGradedAnswers,
} from "./grade-mock";
import { HANDED_IN } from "./handed-in-mock";
import { loadExamPlanAreas, loadSkillAreas } from "./mock-candidates";
import { type MockSitting, getSectionDeadline } from "./owned-mock";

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
    other.scoring === mock.scoring && JSON.stringify(other.shape) === JSON.stringify(mock.shape)
  );
}

/**
 * The latest scored mock of the same shape handed in before this one. A paper scored after its
 * hand-in, once its typed answers are graded, never compares with one handed in later.
 */
async function loadPreviousMeasure(mock: MockSitting): Promise<number | null> {
  if (!mock.goalId) {
    return null;
  }

  const { finishedAt } = mock;

  const previous = await prisma.orm.public.MockExam.where(HANDED_IN)
    .where({ goalId: mock.goalId })
    .where((row) => and(row.id.neq(mock.id), row.result.isNotNull()))
    .with((query) => finishedAt && query.where((row) => row.finishedAt.lt(finishedAt)))
    .orderBy((row) => row.finishedAt.desc())
    .limit(PREVIOUS_MOCKS_READ)
    .select("conditions", "result")
    .all();

  const like = previous.find((row) => {
    const conditions = mockConditionsSchema.safeParse(row.conditions).data;
    return conditions ? isLike(mock.conditions, conditions) : false;
  });

  const result = readStoredMockResult(like?.result);
  return result ? getMockMeasure(result) : null;
}

export async function readHandIn({ mock, timeZone }: { mock: MockSitting; timeZone: string }) {
  const [grading, planAreas, previous] = await Promise.all([
    loadMockGrading(mock),
    mock.goalId
      ? loadExamPlanAreas(mock.goalId)
      : { areas: new Map<string, string>(), graph: parsePlanGraph(null) },
    loadPreviousMeasure(mock),
  ]);

  return { areas: planAreas.areas, grading, planAreas, previous, timeZone };
}

export type HandInReads = Awaited<ReturnType<typeof readHandIn>>;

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

export type GradedPaper = {
  conditions: MockConditions;
  graded: ReturnType<typeof gradeMockPaper>;
  result: MockResult | null;
};

/** A typed answer that needs a model leaves the score to the follow-up that grades it. */
export function gradeSitting({
  mock,
  now,
  reads,
}: {
  mock: MockSitting;
  now: Date;
  reads: HandInReads;
}): GradedPaper {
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

  return { conditions, graded, result };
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
