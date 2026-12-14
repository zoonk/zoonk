import { z } from "zod";
import "server-only";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type PassMarks, getPassMarks } from "../../library/exams/pass-marks";
import { getTrueFalseLabels } from "../../library/exams/true-false-labels";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { sharedWrittenNames } from "../../library/exams/words/written-part-word";
import {
  NO_RESULT_MOMENTS,
  loadResultMoments,
  prefersGlasses,
} from "../../milestones/load-ceremony";
import { loadPracticeEntries } from "../../mistakes/_utils/practice-entries";
import { toIsoDate } from "../../plans/path/plan-date";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { BRAIN_POWER_BONUS } from "../../sessions/brain-power";
import { NOTHING_REACHED } from "../../sessions/reached";
import { reachedSchema } from "../../sessions/reached-schema";
import { type SubjectLabel, subjectLabels } from "../_utils/subject-labels";
import { type ExamAreaColor, colorExamAreas, getExamAreaColor } from "../exam-area-colors";
import { getExamDocument } from "../exam-document";
import { formatExamName } from "../exam-name";
import { getPointsScope } from "../scoring/mock-points";
import { getExamTotal, getScoreNotes } from "../scoring/mock-scoring";
import { loadMockPlanOffers } from "./_utils/mock-adapt";
import { loadExamPlanAreas } from "./_utils/mock-candidates";
import { loadCurrentSection } from "./_utils/mock-current-section";
import { loadMockEssayViews } from "./_utils/mock-essays";
import { loadMockMissionMoment, loadMockWeek } from "./_utils/mock-mission-moment";
import { countFinishedMocksBefore } from "./_utils/mock-number";
import { loadMockReview } from "./_utils/mock-review";
import { getAskedItemIds, toSectionViews } from "./_utils/mock-sections";
import { loadMockSpeaking } from "./_utils/mock-speaking";
import { loadAskedTypedParts } from "./_utils/mock-typed-parts";
import { type MockSitting, type OwnedMock, findOwnedMock } from "./_utils/owned-mock";
import { readMockSizeSource } from "./_utils/read-mock-structure";
import { MOCK_CHECKLIST } from "./mock-checklist";
import {
  type MockConditions,
  type MockResult,
  type MockView,
  readStoredMockResult,
} from "./mock-contract";
import { type MockTypedPart, listSatMockLeftOut } from "./mock-left-out";
import { getMockDays } from "./mock-plan";
import { nameMockResult, nameMockShape } from "./mock-result-names";
import { getMockVerdict } from "./mock-verdict";
import { mockWritingPlace } from "./mock-writing-place";
import { withMockWrittenPoints } from "./mock-written-points";

const keptReachedSchema = z.object({
  reached: reachedSchema.extend({
    level: z.union([
      reachedSchema.shape.level,
      reachedSchema.shape.level
        .unwrap()
        .omit({ brainPower: true })
        .strict()
        .transform(() => null),
    ]),
  }),
});

export type MockViewResult =
  | { mock: MockView; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

async function getMockNumber(owned: OwnedMock): Promise<number> {
  const earlier = await countFinishedMocksBefore({
    createdAt: owned.mock?.createdAt,
    goalId: owned.goal?.id ?? null,
  });

  return earlier + 1;
}

async function loadMockAreas(owned: OwnedMock) {
  const { areas, graph } = owned.goal
    ? await loadExamPlanAreas(owned.goal.id)
    : { areas: new Map<string, string>(), graph: parsePlanGraph(null) };

  const exam = owned.blueprint && readLearnerExamContent(owned.blueprint);
  const colorFor = getExamAreaColor({ graph, structure: exam?.structure ?? null });

  const nameOf = subjectLabels({
    areas: [...areas.values()],
    subjects: owned.structure?.subjects ?? [],
  });

  return {
    areas: new Map([...areas].map(([id, area]) => [id, nameOf(area)])),
    colorFor,
    nameOf,
    year: exam?.edition.year ?? null,
  };
}

function getStatus(mock: MockSitting | null): MockView["status"] {
  if (!mock) {
    return "ready";
  }

  return mock.status === "active" ? "running" : mock.status;
}

async function loadFinished({
  areas,
  conditions,
  owned,
}: {
  areas: Map<string, string>;
  conditions: MockConditions;
  owned: OwnedMock;
}) {
  if (owned.mock?.status !== "finished") {
    return {
      adapt: null,
      essays: [],
      mistakes: [],
      practiceAvailable: false,
      reached: NOTHING_REACHED,
      result: null,
      review: [],
    };
  }

  const result = readStoredMockResult(owned.mock.result);
  const reached = keptReachedSchema.safeParse(owned.mock.result).data?.reached ?? NOTHING_REACHED;

  const [review, offers, { grades, numericBlankItems, views: essays }, practice] =
    await Promise.all([
      loadMockReview({ areas, mock: owned.mock, userId: owned.userId }),
      loadMockPlanOffers({
        blueprint: owned.blueprint,
        goal: owned.goal,
        purpose: conditions.purpose,
        result,
      }),
      loadMockEssayViews({ areas, mock: owned.mock }),
      loadPracticeEntries({ mockId: owned.mock.id, skillIds: null, userId: owned.userId }),
    ]);

  return {
    ...review,
    adapt: offers?.view ?? null,
    essays,
    practiceAvailable: practice.length > 0,
    reached,
    result: withMockWrittenPoints({ conditions, essays, grades, numericBlankItems, result }),
  };
}

function getMockPassMarks({
  conditions,
  owned,
}: {
  conditions: MockConditions;
  owned: OwnedMock;
}): PassMarks | null {
  const isWholeExam = conditions.fullLength && getMockDays(owned.structure).length === 1;

  return isWholeExam && owned.structure && owned.goal
    ? getPassMarks({ language: owned.goal.language, structure: owned.structure })
    : null;
}

/** The sitting once the mock started; a mock still to take has none. */
function getSittingId({ mock }: OwnedMock): string | null {
  return mock?.id ?? null;
}

function describeOwner({
  conditions,
  owned,
  result,
  typed,
  year,
}: {
  conditions: MockConditions;
  owned: OwnedMock;
  result: MockResult | null;
  typed: readonly MockTypedPart[];
  year: number | null;
}) {
  const leftOut = listSatMockLeftOut({ conditions, structure: owned.structure, typed });

  const wholeExam =
    getPointsScope(conditions) !== "none" && getMockDays(owned.structure).length === 1;

  return {
    date: toIsoDate(owned.sessionDate),
    examDocument: owned.goal ? getExamDocument(owned.goal) : "notice",
    examName: owned.blueprint ? formatExamName(owned.blueprint) : (owned.goal?.title ?? null),
    goalId: owned.goal?.id ?? null,
    leftOut,
    mockId: getSittingId(owned),
    passMarks: getMockPassMarks({ conditions, owned }),
    scoreNotes: getScoreNotes({
      blueprint: owned.blueprint,
      goal: owned.goal,
      marked: Boolean(conditions.marking),
      scoring: conditions.scoring,
      structure: owned.structure,
      total: getExamTotal({ leftOut, result, structure: owned.structure, wholeExam }),
      year,
    }),
    scoringNote: owned.structure?.mock?.scoring.description ?? null,
    sessionId: owned.block?.sessionId ?? null,
    sizeSource: readMockSizeSource(owned.blueprint),
    trueFalseLabels: getTrueFalseLabels(owned.structure),
  };
}

function presentResult({
  writtenName,
  colorFor,
  nameOf,
  owned,
  result,
}: {
  writtenName: SubjectLabel;
  colorFor: ExamAreaColor;
  nameOf: SubjectLabel;
  owned: OwnedMock;
  result: MockResult | null;
}) {
  if (!result) {
    return { result: null, verdict: null };
  }

  const named = nameMockResult({ nameOf, result });
  const points = result.points;
  const written = points?.written?.map((part) => ({ ...part, name: writtenName(part.name) }));

  return {
    result: {
      ...named.result,
      ...(points && written && { points: { ...points, written } }),
      areas: colorExamAreas({ areas: named.result.areas, colorFor }),
    },
    verdict: getMockVerdict({
      nameOf: named.label,
      result,
      subjects: owned.structure?.subjects ?? [],
    }),
  };
}

/** Accepts a plan's mock's block id or an anytime mock's own id; running questions contain no answers. */
export async function getMock(blockId: string): Promise<MockViewResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { owned } = found;
  const { mock } = owned;

  if (!mock) {
    return { status: "notFound" };
  }

  const { conditions } = mock;

  const { areas, colorFor, nameOf, year } = await loadMockAreas(owned);
  const running = mock?.status === "active" ? mock : null;

  const breakUntil =
    running && running.sectionStartedAt.getTime() > Date.now() ? running.sectionStartedAt : null;

  const [number, current, finished, typed, speaking, missionMoment, moments, week] =
    await Promise.all([
      getMockNumber(owned),
      running && !breakUntil ? loadCurrentSection({ areas, mock: running }) : null,
      loadFinished({ areas, conditions, owned }),
      loadAskedTypedParts(getAskedItemIds(conditions).map((entry) => entry.itemId)),
      loadMockSpeaking(mock),
      loadMockMissionMoment({ mock, timeZone: getAnswerTimeZone({ goal: owned.goal }) }),
      mock?.status === "finished"
        ? loadResultMoments(owned.userId, prefersGlasses(mock.result, "goggles"))
        : NO_RESULT_MOMENTS,
      loadMockWeek(mock),
    ]);

  const names = sharedWrittenNames({ day: conditions.day, structure: owned.structure });
  const writtenName = (name: string) => names.get(name) ?? name;
  const place = mockWritingPlace({ conditions, writtenName });

  return {
    mock: {
      ...describeOwner({ conditions, owned, result: finished.result, typed, year }),
      adapt: finished.adapt,
      blockId,
      brainPower: BRAIN_POWER_BONUS.weeklyChallenge,
      breakUntil: breakUntil?.toISOString() ?? null,
      ...moments,
      checklist: [...MOCK_CHECKLIST],
      current: current && { ...current, questions: current.questions.map(place) },
      day: conditions.day,
      essays: finished.essays.map(place),
      examQuestions: conditions.examQuestions,
      fullLength: conditions.fullLength,
      minutes: conditions.sections.reduce((sum, section) => sum + section.minutes, 0),
      missionMoment,
      mistakes: finished.mistakes,
      number,
      pacing: conditions.pacing,
      planItemId: owned.payload.planItemId,
      practiceAvailable: finished.practiceAvailable,
      purpose: conditions.purpose,
      questions: conditions.sections.reduce((sum, section) => sum + section.questions, 0),
      reached: finished.reached,
      ...presentResult({ colorFor, nameOf, owned, result: finished.result, writtenName }),
      reusedQuestions: conditions.reused,
      review: finished.review,
      scoring: conditions.scoring,
      sections: toSectionViews({
        colorFor,
        conditions,
        current: running ? running.sectionIndex : null,
        finished: mock?.status === "finished",
        writtenName,
      }),
      shape: nameMockShape(conditions.shape, nameOf),
      speaking,
      startTime: conditions.startTime,
      status: getStatus(mock),
      timeZone: conditions.timeZone,
      week,
    },
    status: "ready",
  };
}
