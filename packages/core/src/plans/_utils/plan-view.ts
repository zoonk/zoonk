import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { getAllowance } from "../../entitlements/get-allowance";
import { loadGoalDateKind } from "../../exams/_utils/goal-date-estimate";
import { loadNoticeDates } from "../../exams/_utils/notice-day";
import { loadExamChoiceViews } from "../../exams/choices/load-exam-choices";
import { getExamAreaColor } from "../../exams/exam-area-colors";
import { getExamDocument } from "../../exams/exam-document";
import { toLanguageAimView } from "../../language/aims/language-aims";
import { readGoalLanguageFocus } from "../../language/aims/language-focus";
import { readChallengeResults } from "../../learner/facts/challenge-results";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { readTaughtStandInSkills } from "../../learner/facts/taught-stand-in-skills";
import { readFocusTestSummary } from "../../learner/placement/focus-test-summary";
import { getOwnLevel } from "../../learner/placement/placement-contract";
import { getMinutesPerItem, getPlanStatus } from "../../preparation/plan-status";
import { loadStudyWeek } from "../../progress/_utils/load-study-week";
import { readSyllabusInput } from "../../view-models/syllabus/_utils/read-syllabus-input";
import { hasSyllabusNotice } from "../../view-models/syllabus/_utils/syllabus-input";
import { getNoticeWaitState } from "../notice-wait";
import { type PlanView } from "../plan-view-contract";
import { getSkillArea } from "../planner/graph-areas";
import { getPlanCalendar, toIsoDate } from "../planner/plan-calendar";
import { type PlanGraph, type PlanSettings } from "../planner/plan-state";
import { foldChangeAreas } from "./fold-part-areas";
import { loadPlanReadProjection } from "./load-plan-read";
import { loadGraphPartAreas } from "./part-areas";
import { findPlanPhase } from "./phase-states";
import { listPlanAreaNames } from "./plan-area-order";
import { loadPlanChangeViews } from "./plan-change-view";
import { type PlanContext } from "./plan-context";
import { loadPlanCourse } from "./plan-course";
import { getPlanEnd } from "./plan-end";
import { MINUTES_PER_HOUR, buildEstimateView, loadPlanWritingWork } from "./plan-estimate-view";
import { buildSavedPlanNumbersView } from "./plan-numbers-view";
import { buildPlanPath } from "./plan-path-view";
import { getSkillAreas } from "./plan-phase-views";
import { readPlanPlacementTest } from "./plan-placement-test";
import { type PlanReadContext } from "./plan-read-projection";
import { buildScheduleView } from "./plan-schedule-view";
import { getPlanSummaryBasis, readFreshPlanSummary } from "./plan-summary";
import { buildPlanTimingView } from "./plan-timing-view";
import { loadPlanTools, toPlanToolViews } from "./plan-tools";
import { readPlanTodayWithRedos } from "./read-lesson-redo-views";
import { readSavedCourseForecast } from "./saved-course-forecast";
import { readPlanOffers, readSavedBases, readSavedFeasibility } from "./saved-plan-advice";
import { getShortPlanShape, toShortPlanView } from "./short-plan-view";
import { getWrittenPracticeView } from "./written-practice-view";

function buildAreas({
  graph,
  isExam,
  partAreas,
  settings,
}: {
  graph: PlanGraph;
  isExam: boolean;
  partAreas: ReadonlyMap<string, string>;
  settings: PlanSettings;
}): PlanView["areas"] {
  const names = graph.skills.map((skill) => getSkillArea({ graph, skill }));

  const colorFor = isExam ? getExamAreaColor({ graph }) : null;

  return listPlanAreaNames({ focusAreas: settings.focusAreas, graph }).map((name) => ({
    colorKey: colorFor?.(name) ?? null,
    focusPart: settings.focusParts.find((part) => part.area === name)?.name ?? null,
    focused: settings.focusAreas.includes(name),
    name,
    partOf: partAreas.get(name) ?? null,
    pastBasics: settings.pastBasicsAreas.includes(name),
    reduced: settings.reducedAreas.includes(name),
    skillCount: names.filter((area) => area === name).length,
    skipped: settings.skippedAreas.includes(name),
  }));
}

async function getAccess(context: PlanReadContext): Promise<PlanView["access"]> {
  if (context.goal.kind !== "exam") {
    return { mocksRequirePlus: false };
  }

  const allowance = await getAllowance();
  const examPrep = allowance?.examPrep ?? null;

  return { mocksRequirePlus: !(examPrep?.includesMockExams ?? false) };
}

async function loadChapterTitles(chapterIds: string[]): Promise<Map<string, string>> {
  const chapters = await prisma.chapter.findMany({
    select: { id: true, title: true },
    where: { id: { in: chapterIds } },
  });

  return new Map(chapters.map((chapter) => [chapter.id, chapter.title]));
}

function readPlanStatus({
  phaseChallengesRequired,
  catchUp,
  context,
  studiesPastTarget,
}: {
  phaseChallengesRequired: boolean;
  catchUp: number;
  context: PlanReadContext;
  studiesPastTarget: boolean;
}): PlanView["status"] {
  const { goal, items, phases, plan, today } = context;

  return getPlanStatus({
    catchUp,

    goalKind: goal.kind,
    items,
    minutesPerItem: getMinutesPerItem({
      estimateHours: plan.estimateHours,
      itemCount: items.length,
    }),
    phaseChallengesRequired,
    phases,
    studiesPastTarget,
    targetDate: goal.targetDate,
    today,
  });
}

function buildSteeringView({
  items,
  settings,
}: Pick<PlanReadContext, "items"> & { settings: PlanSettings }): PlanView["steering"] {
  return {
    difficultyBias: settings.difficultyBias,
    lessonsStudied: items.filter((item) => item.kind === "lesson" && item.status === "done").length,
    practiceBias: settings.practiceBias,
    skippedActivities: settings.skippedActivities,
  };
}

type PlanViewInput = { context: PlanContext; now: Date };

function readPlanFocusTest({ goal, timeZone, today }: PlanContext) {
  return readFocusTestSummary({ goal, localDate: today, timeZone });
}

function readPhaseChallengeAccess(goal: PlanContext["goal"]) {
  return arePhaseChallengesRequired({
    goalKind: goal.kind,
    readSubscription: readActiveSubscription,
    userId: goal.userId,
  });
}

function isPlanReady(context: PlanContext): boolean {
  return (
    context.phases.length > 0 &&
    (context.goal.planRevealedAt !== null || !context.plan.buildFailedAt)
  );
}

function readOpenChallengeResults(userId: string, items: PlanReadContext["items"]) {
  return readChallengeResults(
    userId,
    items.flatMap((item) =>
      item.kind === "boss" && item.id && item.status === "todo" ? [item.id] : [],
    ),
  );
}

export async function buildPlanView({
  context: savedContext,
  now,
}: PlanViewInput): Promise<PlanView> {
  const { catchUp, context, summary } = await loadPlanReadProjection({
    context: savedContext,
    now,
  });

  const { goal, items, phases, state } = context;
  const shortPlan = getShortPlanShape({ goal, settings: state.settings });

  const phaseChallengesRequired = await readPhaseChallengeAccess(goal);

  const currentPhase = findPlanPhase({
    goal,
    items,
    phaseChallengesRequired,
    phases,
    settings: state.settings,
    today: context.today,
  });

  const chapterIds = [...new Set(items.flatMap((item) => item.chapterId ?? []))];

  const [
    changes,
    access,
    chapterTitles,
    course,
    tools,
    studyWeek,
    dateKind,
    noticeDates,
    examChoices,
    [today, pendingRedos],
    partAreas,
    taughtSkillIds,
    challengeResults,
    syllabus,
    placementTest,
    writing,
  ] = await Promise.all([
    loadPlanChangeViews({ goal, now, planId: context.plan.id }),
    getAccess(context),
    loadChapterTitles(chapterIds),
    loadPlanCourse({ goal, items }),
    loadPlanTools({ currentPhase, goal, items }),
    loadStudyWeek({ goal, localDate: context.today, planSettings: state.settings }),
    loadGoalDateKind(goal),
    loadNoticeDates({
      goal,
      goalDate: state.goal.targetDate,
      noticeDate: state.settings.noticeDate,
      today: toIsoDate(context.today),
    }),
    loadExamChoiceViews({ examBlueprintId: goal.examBlueprintId, picks: state.settings }),
    readPlanTodayWithRedos(context),
    loadGraphPartAreas({ examBlueprintId: goal.examBlueprintId, graph: state.graph }),
    readTaughtStandInSkills(goal.userId, goal.id),
    readOpenChallengeResults(goal.userId, items),
    readSyllabusInput(goal.userId, goal.id),
    readPlanPlacementTest(context, now),
    loadPlanWritingWork(context),
  ]);

  const skillAreas = getSkillAreas({
    courseTitle: course?.title ?? null,
    goalKind: goal.kind,
    skills: state.graph.skills,
  });

  const calendar = getPlanCalendar({ dailyMinutes: goal.dailyMinutes, settings: state.settings });
  const fullCourse = goal.kind === "exam" && state.settings.fullCourse;

  const status = readPlanStatus({
    catchUp: catchUp.length,
    context,
    phaseChallengesRequired,
    studiesPastTarget: fullCourse,
  });

  const fresh = readFreshPlanSummary({
    basis: getPlanSummaryBasis(context),
    value: context.plan.summary,
  });

  const pastDate = status?.kind === "pastDate";
  const feasibility = readSavedFeasibility(summary);
  const forecast = readSavedCourseForecast({ context, summary });

  return {
    access,
    areas: buildAreas({ ...state, isExam: goal.kind === "exam", partAreas }),
    bases: readSavedBases({ context, settings: state.settings, summary }),
    changes: changes.map((change) => foldChangeAreas({ change, partAreas })),
    course,
    currentPhase,
    end: getPlanEnd({
      goalKind: goal.kind,
      items,
      phaseChallengesRequired,
      phases,
      studiesPastTarget: fullCourse,
      targetDate: goal.targetDate,
      timeZone: context.timeZone,
      today: context.today,
    }),
    estimate: buildEstimateView({ context, finish: forecast.finish, summary, writing }),
    examChoices,
    examDocument: getExamDocument(goal),
    feasibility,
    focusTest: readPlanFocusTest(context),
    goalId: goal.id,
    hasNotice: hasSyllabusNotice(syllabus?.notice),
    languageAim:
      goal.kind === "language" && isJsonObject(goal.details)
        ? toLanguageAimView({ details: goal.details, targetLanguage: goal.targetLanguage })
        : null,
    languageFocus: readGoalLanguageFocus(goal),
    notice: getNoticeWaitState({ noticeWaitUntil: context.plan.noticeWaitUntil, now }),
    numbers: summary
      ? buildSavedPlanNumbersView({ context, coverage: feasibility, writing })
      : null,
    ownLevel: getOwnLevel({ goal }),
    ...readPlanOffers({ fresh, partAreas, pastDate, summary }),
    pendingRedos,
    phases: buildPlanPath({
      access,
      challengeDates: forecast.challengeDates,
      challengeResults,
      chapterTitles,
      context: { ...context, phases: forecast.phases },
      currentPhase,
      estimateMinutes:
        summary?.selected.totalMinutes ?? (context.plan.estimateHours ?? 0) * MINUTES_PER_HOUR,
      phaseChallengesRequired,
      shortPlan,
      skillAreas,
      syllabus,
      taughtSkillIds,
      today,
    }),
    placementTest,
    planId: context.plan.id,
    ready: isPlanReady(savedContext),
    schedule: buildScheduleView({ calendar, context, dateKind, fullCourse, noticeDates }),
    shortPlan: toShortPlanView({ items, shape: shortPlan }),
    status,
    steering: buildSteeringView({ items, settings: state.settings }),
    tools: toPlanToolViews({ settings: state.settings, tools }),
    ...buildPlanTimingView({ access, calendar, context, skillAreas, studyDays: studyWeek.days }),
    weekTime: studyWeek.time,
    writtenPractice:
      syllabus?.writtenPractice ??
      getWrittenPracticeView({ goal, graph: state.graph, settings: state.settings }),
  };
}
