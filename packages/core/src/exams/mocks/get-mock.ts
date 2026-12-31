import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type PassMarks, getPassMarks } from "../../library/exams/pass-marks";
import { getTrueFalseLabels } from "../../library/exams/true-false-labels";
import { sharedWrittenNames } from "../../library/exams/words/written-part-word";
import {
  NO_RESULT_MOMENTS,
  loadResultMoments,
  prefersGlasses,
} from "../../milestones/load-ceremony";
import { toIsoDate } from "../../plans/path/plan-date";
import { toSiteResult } from "../../sessions/_utils/site-results";
import { BRAIN_POWER_BONUS } from "../../sessions/brain-power";
import { type SubjectLabel } from "../_utils/subject-labels";
import { type ExamAreaColor, colorExamAreas } from "../exam-area-colors";
import { getExamDocument } from "../exam-document";
import { formatExamName } from "../exam-name";
import { getPointsScope } from "../scoring/mock-points";
import { getExamTotal, getScoreNotes } from "../scoring/mock-scoring";
import { isHandedIn } from "./_utils/handed-in-mock";
import { loadCurrentSection } from "./_utils/mock-current-section";
import { loadMockMissionMoment, loadMockWeek } from "./_utils/mock-mission-moment";
import { countFinishedMocksBefore } from "./_utils/mock-number";
import { getAskedItemIds, toSectionViews } from "./_utils/mock-sections";
import { loadMockSpeaking } from "./_utils/mock-speaking";
import { loadAskedTypedParts } from "./_utils/mock-typed-parts";
import { type KnownMockReads, loadFinished, loadMockAreas } from "./_utils/mock-view-parts";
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

/**
 * The plan follows a mock right after it settles, then its result says what that moved. One query
 * reads both, or a view could say the plan has followed and leave out what it moved.
 */
async function loadPlanFollowing({
  goal,
  mock,
  userId,
}: OwnedMock & { mock: MockSitting }): Promise<{
  isFollowing: boolean;
  moved: Pick<MockResult, "movedTopics">;
}> {
  if (!goal || mock.status !== "finished") {
    return { isFollowing: false, moved: {} };
  }

  const row = await db.query.mockExams.findFirst({
    columns: { result: true },
    extras: {
      owed: () =>
        db.$count(
          tables.followUps,
          matching.followUps({
            failedAt: { isNull: true },
            key: goal.id,
            kind: "catchUpMockReplan",
            userId,
          }),
        ),
    },
    where: { id: mock.id },
  });

  const movedTopics = readStoredMockResult(row?.result)?.movedTopics;
  return { isFollowing: (row?.owed ?? 0) > 0, moved: movedTopics ? { movedTopics } : {} };
}

function getStatus(mock: MockSitting): MockView["status"] {
  if (mock.status === "handedIn") {
    return mock.result ? "finished" : "handedIn";
  }

  return mock.status === "active" ? "running" : mock.status;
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

function describeOwner({
  conditions,
  owned,
  result,
  typed,
  year,
}: {
  conditions: MockConditions;
  owned: OwnedMock & { mock: MockSitting };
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
    mockId: owned.mock.id,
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

/** The parts that need the exam's areas, read once the areas are. */
async function loadAreaParts({
  breakUntil,
  known,
  owned,
  running,
}: {
  breakUntil: Date | null;
  known?: KnownMockReads;
  owned: OwnedMock & { mock: MockSitting };
  running: MockSitting | null;
}) {
  const read = await loadMockAreas(owned, known?.planAreas);
  const { areas } = read;

  const [current, finished] = await Promise.all([
    running && !breakUntil ? loadCurrentSection({ areas, mock: running }) : null,
    loadFinished({ areas, conditions: owned.mock.conditions, known, owned }),
  ]);

  return { ...read, current, finished };
}

/** The view of an owned mock that has started, as read or as a hand-in just closed it. */
export async function buildMockView({
  blockId,
  known,
  mock,
  owned: read,
}: {
  blockId: string;
  known?: KnownMockReads;
  mock: MockSitting;
  owned: OwnedMock;
}): Promise<MockView> {
  const owned = { ...read, mock };
  const { conditions } = mock;
  const running = mock.status === "active" ? mock : null;

  const breakUntil =
    running && running.sectionStartedAt.getTime() > Date.now() ? running.sectionStartedAt : null;

  const [
    { colorFor, current, finished, nameOf, year },
    number,
    typed,
    speaking,
    missionMoment,
    moments,
    week,
    plan,
  ] = await Promise.all([
    loadAreaParts({ breakUntil, known, owned, running }),
    getMockNumber(owned),
    loadAskedTypedParts(getAskedItemIds(conditions).map((entry) => entry.itemId)),
    loadMockSpeaking(mock),
    loadMockMissionMoment({ mock, timeZone: getAnswerTimeZone({ goal: owned.goal }) }),
    mock.status === "finished"
      ? loadResultMoments(owned.userId, prefersGlasses(mock.result, "goggles"))
      : NO_RESULT_MOMENTS,
    loadMockWeek(mock),
    loadPlanFollowing(owned),
  ]);

  const names = sharedWrittenNames({ day: conditions.day, structure: owned.structure });
  const writtenName = (name: string) => names.get(name) ?? name;
  const place = mockWritingPlace({ conditions, writtenName });

  const view = {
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
    ...presentResult({
      colorFor,
      nameOf,
      owned,
      result: finished.result && { ...finished.result, ...plan.moved },
      writtenName,
    }),
    reusedQuestions: conditions.reused,
    review: finished.review,
    scoring: conditions.scoring,
    sections: toSectionViews({
      colorFor,
      conditions,
      current: running ? running.sectionIndex : null,
      finished: isHandedIn(mock),
      writtenName,
    }),
    settling: mock.status === "handedIn" || plan.isFollowing,
    shape: nameMockShape(conditions.shape, nameOf),
    speaking,
    startTime: conditions.startTime,
    status: getStatus(mock),
    timeZone: conditions.timeZone,
    week,
  };

  return toSiteResult((await getLearnerScope()) ?? {}, view);
}

/** Accepts a plan's mock's block id or an anytime mock's own id; running questions contain no answers. */
export async function getMock(blockId: string): Promise<MockViewResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready" || !found.owned.mock) {
    return found.status === "ready" ? { status: "notFound" } : found;
  }

  return {
    mock: await buildMockView({ blockId, mock: found.owned.mock, owned: found.owned }),
    status: "ready",
  };
}
