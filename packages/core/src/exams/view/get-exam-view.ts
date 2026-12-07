import "server-only";
import { isLiveCallAvailable } from "@zoonk/ai/tasks/language/live-call-session";
import { type ExamBlueprint, type Goal, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAllowance } from "../../entitlements/get-allowance";
import { loadSpeakingPaper } from "../../language/exam-speaking/_utils/exam-speaking-setup";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readPreparationInputs } from "../../learner/facts/preparation-inputs";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type PassMarks, getPassMarks } from "../../library/exams/pass-marks";
import { readExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readBlueprintContent } from "../../library/exams/save-exam-blueprint";
import { getDayBeforePlan, loadShortPlanDay } from "../../plans/_utils/load-short-plan-day";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { parsePlanPhases, parsePlanSettings } from "../../plans/planner/plan-state";
import { getExamPrepAccess } from "../../sessions/_utils/exam-access";
import { resolveViewGoal } from "../../view-models/_utils/resolve-view-goal";
import { getExamCalendar, toExamDates, toStageDates } from "../_utils/exam-calendar";
import { type NoticeDates, loadNoticeDates } from "../_utils/notice-day";
import { readExamPicks, toChosenStructure } from "../choices/exam-choices";
import { loadTargetCutoff } from "../cutoffs/load-target-cutoff";
import { loadGoalScoreEstimate } from "../estimates/load-goal-estimate";
import { loadGoalWrittenProjection } from "../estimates/load-goal-written-projection";
import { getExamDocument } from "../exam-document";
import { formatExamName, getExamName } from "../exam-name";
import {
  getDaysToExam,
  getExamDayChecklist,
  getExamStage,
  getFinalStretchStart,
} from "../final-stretch/final-stretch-rules";
import { getSpeakingMockExam } from "../language-exam";
import { type ExamMap, buildExamMap } from "../map/exam-map";
import { loadSkillAreas } from "../mocks/_utils/mock-candidates";
import { toExamResultView } from "../results/exam-result-contract";
import { getExamScale } from "../scoring/exam-scales";
import { getMockScoring, getWrongPenalty } from "../scoring/mock-scoring";
import { countRemainingMocks } from "./_utils/count-remaining-mocks";
import { getExamFormat } from "./_utils/exam-format";
import { loadExamHistory } from "./_utils/exam-history";
import { listExamTools } from "./_utils/exam-tools";
import { colorExamViewAreas } from "./_utils/exam-view-colors";
import { loadNextMock } from "./_utils/next-mock";
import { loadRunningMocks, pickExamMocks } from "./_utils/running-mock";
import { type ExamView } from "./exam-view-contract";

export type ExamViewResult =
  | { exam: ExamView; status: "ready" }
  | { status: "noGoal" | "notExam" | "notFound" | "unauthorized" };

async function loadMap({
  blueprint,
  goalId,
  plan,
  structure,
  userId,
}: {
  blueprint: ExamBlueprint | null;
  goalId: string;
  plan: SavedPlan | null;
  structure: ExamStructure | null;
  userId: string;
}): Promise<ExamMap | null> {
  if (!blueprint || !structure) {
    return null;
  }

  const content = readBlueprintContent(blueprint);
  const areas = await loadSkillAreas(goalId, plan ?? undefined);

  const learnerSkills = await prisma.learnerSkill.findMany({
    select: { skillId: true, state: true },
    where: { skillId: { in: [...areas.keys()] }, userId },
  });

  const states = new Map(learnerSkills.map((row) => [row.skillId, row.state]));

  return buildExamMap({
    examName: formatExamName(blueprint),
    frequency: content.topicFrequency,
    skills: [...areas].map(([skillId, area]) => ({ area, state: states.get(skillId) ?? "new" })),
    structure,
  });
}

function readLearnerStructure({
  plan,
  structure,
}: {
  plan: SavedPlan | null;
  structure: ExamStructure | null;
}): ExamStructure | null {
  return structure ? toChosenStructure({ picks: readExamPicks(plan?.settings), structure }) : null;
}

function loadExamNoticeDates({
  blueprint,
  goal,
  plan,
  today,
}: {
  blueprint: ExamBlueprint | null;
  goal: Pick<Goal, "details" | "examBlueprintId" | "id" | "kind" | "targetDate">;
  plan: SavedPlan | null;
  today: Date;
}): Promise<NoticeDates> {
  return loadNoticeDates({
    blueprint,
    goal,
    goalDate: goal.targetDate ? toIsoDate(goal.targetDate) : null,
    noticeDate: plan ? parsePlanSettings(plan.settings).noticeDate : null,
    today: toIsoDate(today),
  });
}

function getExamPassMarks({
  blueprint,
  goal,
  structure,
}: {
  blueprint: ExamBlueprint | null;
  goal: Pick<Goal, "language">;
  structure: ExamStructure | null;
}): PassMarks | null {
  if (!blueprint || !structure) {
    return null;
  }

  const passMarks = getPassMarks({ blueprint, goal, structure });

  const isForeign = passMarks && passMarks.language !== getBaseLanguage(goal.language);
  const scaled = structure.mock?.scoring.scale?.passScore;

  return isForeign && typeof scaled === "number" ? null : passMarks;
}

function readTargetScore(details: unknown): string | null {
  const target = isJsonObject(details) ? details.targetScore : null;

  if (typeof target === "number") {
    return String(target);
  }

  return typeof target === "string" && target.trim() ? target.trim() : null;
}

const STATED_SCORINGS: ReadonlySet<string> = new Set([
  "itemResponseTheory",
  "raw",
  "wrongCancelsRight",
]);

function isScoringStated(structure: ExamStructure | null): boolean {
  const method = structure?.mock?.scoring.method;
  return method !== undefined && STATED_SCORINGS.has(method);
}

function getScoringRule(structure: ExamStructure | null): ExamView["scoring"]["rule"] {
  if (!isScoringStated(structure)) {
    return null;
  }

  const method = structure?.mock?.scoring.method;

  if (method === "itemResponseTheory") {
    return "irt";
  }

  return getWrongPenalty(structure) > 0 ? "net" : "raw";
}

function toNoticeScale(structure: ExamStructure | null): ExamView["scoring"]["noticeScale"] {
  const scale = structure?.mock?.scoring.scale;

  return scale
    ? { max: scale.max, min: scale.min, name: scale.name, passScore: scale.passScore }
    : null;
}

export async function getExamView({
  goalId: requestedGoalId,
  timeZone: requestTimeZone,
}: {
  goalId?: string;
  timeZone?: string;
}): Promise<ExamViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(requestedGoalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const { id: goalId, userId } = goal;

  if (goal.kind !== "exam") {
    return { status: "notExam" };
  }

  const [blueprint, now, plan] = await Promise.all([
    goal.examBlueprintId ? readExamBlueprint(goal.examBlueprintId) : null,
    getRequestInstant(),
    readSavedPlan(userId, goalId),
  ]);

  const calendar = getExamCalendar({ blueprint, goal });
  const timeZone = getAnswerTimeZone({ goal, timeZone: requestTimeZone });
  const today = getDateInTimeZone({ date: now, timeZone });

  const notice = blueprint ? readBlueprintContent(blueprint).structure : null;
  const structure = readLearnerStructure({ plan, structure: notice });

  const scale = getExamScale({ blueprint, goal });

  const [inputs, allowance] = await Promise.all([
    readPreparationInputs(userId, goalId),
    getAllowance(),
  ]);

  const { includesMockExams } = getExamPrepAccess({ examPrep: allowance?.examPrep ?? null, goal });

  const [
    map,
    history,
    estimate,
    result,
    shortPlan,
    nextMock,
    running,
    cutoff,
    noticeDates,
    speaking,
    writtenProjection,
  ] = await Promise.all([
    loadMap({ blueprint, goalId, plan, structure, userId }),
    loadExamHistory({ goalId, today }),
    loadGoalScoreEstimate({
      blueprint,
      examPart: inputs.examPart,
      goal,
      ledgerMocks: inputs.mockResults,
    }),
    prisma.examResult.findUnique({ where: { goalId } }),
    plan ? loadShortPlanDay({ goal, source: plan, today }) : null,
    loadNextMock({ blueprint, goal, today }),
    loadRunningMocks({ goalId, userId }),
    loadTargetCutoff({ blueprint, details: goal.details, examBlueprintId: goal.examBlueprintId }),
    loadExamNoticeDates({ blueprint, goal, plan, today }),
    loadSpeakingPaper({
      access: includesMockExams ? "open" : "plusRequired",
      goal: { ...goal, examBlueprint: blueprint },
    }),
    loadGoalWrittenProjection({ blueprint, examPart: inputs.examPart, goal, structure, userId }),
  ]);

  const mockStops = pickExamMocks({ next: nextMock, running });

  const remainingPlannedMocks = countRemainingMocks({
    excludedIds: new Set([
      mockStops.nextMock?.planItemId,
      ...running.map((entry) => entry.planItemId),
    ]),
    firstExamDay: toExamDates(calendar)[0],
    includesMockExams,
    plan,
    today,
  });

  const finalStretchStart = getFinalStretchStart(parsePlanPhases(plan?.phases));

  return {
    exam: {
      ...colorExamViewAreas({
        graph: plan?.graph,
        includesMockExams,
        map,
        notice,
        progress: history.progress,
      }),
      calibration: history.calibration,
      checklist: getExamDayChecklist(blueprint),
      cutoff,
      dayBefore: getDayBeforePlan({ includesMockExams, shortPlan, today }),
      days: calendar.days,
      daysEstimated: calendar.estimated,
      daysLeft: getDaysToExam({ targetDate: toExamDates(calendar)[0] ?? null, today }),
      estimate,
      examDocument: getExamDocument(goal),
      examName: getExamName({ blueprint, goal }),
      format: getExamFormat({ days: calendar.namedMonth ? [] : calendar.days, structure }),
      goalId,
      mocks: history.mocks,
      mocksRequirePlus: !includesMockExams,
      namedMonth: calendar.namedMonth,
      ...mockStops,
      noSitting: noticeDates.noSitting,
      noticeDay: noticeDates.day,
      passMarks: getExamPassMarks({ blueprint, goal, structure }),
      prepared: history.prepared,
      remainingPlannedMocks,
      result: result ? toExamResultView(result) : null,
      scoring: {
        method: getMockScoring({ blueprint, goal, structure }),
        note: structure?.mock?.scoring.description ?? null,
        noticeScale: toNoticeScale(structure),
        rule: getScoringRule(structure),
        scale,
        stated: isScoringStated(structure),
        wrongPenalty: getWrongPenalty(structure),
      },
      sessionsDone: history.sessionsDone,
      speaking,
      speakingMock: getSpeakingMockExam(goal),
      speakingMockPaused: getSpeakingMockExam(goal) !== null && !isLiveCallAvailable(),
      stage: getExamStage({ examDays: toStageDates(calendar), finalStretchStart, today }),
      targetScore: readTargetScore(goal.details),
      timeZone: calendar.timeZone,
      tools: listExamTools(structure),
      ...(writtenProjection && { writtenProjection }),
    },
    status: "ready",
  };
}
