import "server-only";
import { type PlanScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { CADENCE_OF_PACE, WRITTEN_PACES } from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { type Goal, db } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getTaughtRegion, getVarietyName } from "@zoonk/utils/language-regions";
import { loadExamNoticeFacts } from "../../exams/_utils/exam-notice-facts";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { readLanguageAim } from "../../language/aims/language-aims";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { getLibraryCourse } from "../../library/courses/get-library-course";
import { notebookOf, visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { readMistakeSnapshot } from "../../mistakes/mistake-snapshot";
import { loadNotebookSkillIds } from "../../mistakes/notebook-skills";
import { type PlanChapter, listPlanChapters } from "../../plans/_utils/plan-chapters";
import { loadPlanContext } from "../../plans/_utils/plan-context";
import { getGoalPath } from "../../plans/get-goal-plan";
import { toIsoDate } from "../../plans/path/plan-date";
import { parsePlanGraph, parsePlanSettings } from "../../plans/path/plan-state";
import { listWrittenOnlyAreas } from "../../plans/path/written-practice";
import { type PlanPathView } from "../../plans/plan-path-view-contract";
import { loadGoalCutoff } from "./goal-cutoff";
import { loadCountryFacts, toContentCountryName } from "./plan-country-facts";
import { loadPlanDayContext } from "./plan-day-context";

const STAGE_CHAPTERS_AHEAD = 8;

const RECENT_MISTAKES = 3;
const MAX_MISTAKE_TEXT = 300;

function toStage(plan: PlanPathView): PlanScopeContext["stage"] {
  const stage = plan.stages.find((candidate) => candidate.state === "current");

  if (!stage) {
    return null;
  }

  const ahead = stage.chapters.filter((chapter) => chapter.state !== "done");
  const shown = ahead.slice(0, STAGE_CHAPTERS_AHEAD);

  return {
    chapters: shown.map(({ lessonsDone, lessonsKnown = 0, lessonsTotal, state, title }) => ({
      lessonsDone: lessonsDone - lessonsKnown,
      lessonsKnown,
      lessonsTotal,
      state: lessonsKnown === lessonsTotal ? "testedOut" : state,
      title,
    })),
    chaptersDone: stage.chapters.length - ahead.length,
    chaptersLater: ahead.length - shown.length,
    lessonsDone: stage.lessonsDone,
    lessonsTotal: stage.lessonsTotal,
    number: stage.number,
  };
}

async function loadCourse({
  goal,
  plan,
}: {
  goal: Goal;
  plan: PlanPathView;
}): Promise<{ course: PlanScopeContext["course"]; ownCourse: boolean; country: string | null }> {
  const planCourse = goal.kind === "exam" ? null : plan.course;
  const course = planCourse ? await getLibraryCourse({ courseId: planCourse.courseId }) : null;

  if (!planCourse || !course) {
    return { country: null, course: null, ownCourse: false };
  }

  const inPlan = new Set(
    planCourse.levels.filter((level) => level.inPlan).map(({ level }) => level),
  );

  return {
    country: course.country,
    course: {
      description: course.description,
      levels: course.levels.map((band) => ({
        chapters: band.chapters.map((chapter) => chapter.title),
        inPlan: inPlan.has(band.level),
        level: band.level,
      })),
      targetLanguage: course.targetLanguage,
      title: course.title,
    },
    ownCourse: course.visibility === "private",
  };
}

/** Read as a move finds them, so every title the buddy sees is one it can pass on. */
async function loadMovableChapters(goal: Goal): Promise<PlanScopeContext["chapters"]> {
  const context = await loadPlanContext({ goal });

  if (!context) {
    return undefined;
  }

  const chapters = await listPlanChapters(context);

  const titlesOf = (place: PlanChapter["place"]) =>
    chapters.filter((chapter) => chapter.place === place).map((chapter) => chapter.title);

  return { ahead: titlesOf("ahead"), easier: titlesOf("easier"), leftOut: titlesOf("leftOut") };
}

type PlanSetup = NonNullable<PlanScopeContext["setup"]>;

/** The plan's areas list only what lessons teach, so a learner's "take the essay out" needs these. */
async function loadWrittenTests(goal: Goal): Promise<PlanSetup["writtenTests"]> {
  const plan = goal.kind === "exam" ? await readSavedPlan(goal.userId, goal.id) : null;

  if (!plan) {
    return undefined;
  }

  const settings = parsePlanSettings(plan.settings);
  const names = listWrittenOnlyAreas({ goal, graph: parsePlanGraph(plan.graph), settings });

  return names.length > 0
    ? names.map((name) => ({ name, skipped: settings.skippedAreas.includes(name) }))
    : undefined;
}

function toWrittenSetup({
  writtenPractice,
}: PlanPathView): Pick<PlanSetup, "writtenCadence" | "writtenLessonsBetween"> {
  if (!writtenPractice) {
    return { writtenCadence: null };
  }

  const { cadence, lessonsBetween } = writtenPractice;

  return {
    writtenCadence: WRITTEN_PACES.find((pace) => CADENCE_OF_PACE[pace] === cadence) ?? null,
    writtenLessonsBetween: {
      allAlong: lessonsBetween.weekly,
      halfAsOften: lessonsBetween.biweekly,
    },
  };
}

function toSetup(plan: PlanPathView, { writtenTests }: Pick<PlanSetup, "writtenTests">): PlanSetup {
  return {
    areas: plan.areas.map((area) => ({
      focusPart: area.focusPart,
      focused: area.focused,
      name: area.name,
      pastBasics: area.pastBasics,
      reduced: area.reduced,
      skipped: area.skipped,
    })),
    difficultyBias: plan.steering.difficultyBias,
    ownLevel: plan.ownLevel,
    ...(plan.steering.mocks && { mocks: plan.steering.mocks }),
    review: plan.steering.review,
    ...toWrittenSetup(plan),
    ...(writtenTests && { writtenTests }),
  };
}

function shorten(text: string | null | undefined): string | null {
  return text ? text.slice(0, MAX_MISTAKE_TEXT) : null;
}

/** Fixed ones too: a learner who fixed a mistake still asks about it. */
async function loadRecentMistakes(goal: Goal): Promise<NonNullable<PlanScopeContext["mistakes"]>> {
  const skillIds = await loadNotebookSkillIds({ goal });

  const mistakes = await db.query.mistakes.findMany({
    columns: { snapshot: true, status: true },
    limit: RECENT_MISTAKES,
    orderBy: { createdAt: "desc" },
    where: { ...visibleMistakeWhere, ...notebookOf(goal, skillIds) },
    with: { skill: { columns: { name: true } } },
  });

  return mistakes.map((mistake) => {
    const snapshot = readMistakeSnapshot(mistake.snapshot);

    return {
      answer: shorten(snapshot.answer),
      correctAnswer: shorten(snapshot.correctAnswer),
      ...(mistake.status === "fixed" && { fixed: true as const }),
      question: shorten(snapshot.question) ?? "",
      skill: mistake.skill?.name ?? null,
    };
  });
}

function getGoalTarget(goal: Goal): string | null {
  if (goal.kind === "language") {
    return isJsonObject(goal.details) ? readLanguageAim(goal.details) : null;
  }

  const parts = ["targetScore", "targetCourse", "targetPosition"].flatMap(
    (field) => getString(goal.details, field)?.trim() || [],
  );

  return parts.length > 0 ? parts.join(" · ") : null;
}

function getGoalVariety({ targetLanguage: language, targetRegion: region }: Goal) {
  if (!language || !region) {
    return null;
  }

  return {
    chosen: getVarietyName({ language, region, userLanguage: "en" }),
    lessons: getVarietyName({ language, region: getTaughtRegion(language), userLanguage: "en" }),
  };
}

function toGoalContext({
  cutoff,
  goal,
}: {
  cutoff: PlanScopeContext["goal"]["cutoff"];
  goal: Goal;
}): PlanScopeContext["goal"] {
  const variety = getGoalVariety(goal);

  return {
    cutoff,
    kind: goal.kind,
    target: getGoalTarget(goal),
    targetDate: goal.kind === "exam" && goal.targetDate ? toIsoDate(goal.targetDate) : null,
    title: goal.title,
    ...(variety && { variety }),
  };
}

/** A pending plan can answer subject questions but cannot propose plan changes yet. */
async function buildPlanBuildingSnapshot(goal: Goal): Promise<PlanScopeContext> {
  const countries = await loadCountryFacts(goal);

  const [exam, cutoff] = await Promise.all([
    loadExamNoticeFacts(goal, { blueprint: countries.blueprint }),
    loadGoalCutoff(goal),
  ]);

  return {
    challenges: [],
    course: null,
    exam,
    goal: {
      ...toGoalContext({ cutoff, goal }),
      ...(countries.contentCountry && { contentCountry: countries.contentCountry }),
    },
    language: goal.language,
    ...(countries.learnerHomeCountry && { learnerHomeCountry: countries.learnerHomeCountry }),
    mistakes: [],
    scope: { kind: "plan" },
    setup: null,
    stage: null,
    today: null,
    version: 1,
  };
}

/** Returns null without a plan. */
export async function buildPlanContextSnapshot(
  goal: Goal,
  {
    conversation,
  }: {
    /** Only the goal's own conversation may link actions on the currently open goal. */
    conversation?: LearnerScope;
  } = {},
): Promise<PlanScopeContext | null> {
  const result = await getGoalPath(goal.id);

  if (result.status !== "ready") {
    return null;
  }

  if (!result.plan.ready) {
    return buildPlanBuildingSnapshot(goal);
  }

  const { plan } = result;

  const countries = await loadCountryFacts(goal);

  const activeGoalId = conversation
    ? await findActiveGoalId(goal.userId, countries.profile, db, conversation.organizationId)
    : null;

  const scope = { activeGoal: activeGoalId === goal.id };

  const [
    { country: sourceCountry, course, ownCourse },
    day,
    mistakes,
    exam,
    cutoff,
    chapters,
    writtenTests,
  ] = await Promise.all([
    loadCourse({ goal, plan }),
    loadPlanDayContext({ goal, plan, scope }),
    loadRecentMistakes(goal),
    loadExamNoticeFacts(goal, { blueprint: countries.blueprint }),
    loadGoalCutoff(goal),
    goal.kind === "language" ? loadMovableChapters(goal) : undefined,
    loadWrittenTests(goal),
  ]);

  const contentCountry = toContentCountryName({
    blueprintCountry: countries.blueprint?.country,
    existingCountry: sourceCountry,
    goal,
  });

  return {
    ...(chapters && { chapters }),
    course,
    ...day,
    exam,
    goal: { ...toGoalContext({ cutoff, goal }), ...(contentCountry && { contentCountry }) },
    language: goal.language,
    ...(countries.learnerHomeCountry && { learnerHomeCountry: countries.learnerHomeCountry }),
    mistakes,
    privateContent: ownCourse || exam?.fromMaterial === true,
    scope: { kind: "plan" },
    ...(scope.activeGoal && { selectedGoal: true as const }),
    setup: toSetup(plan, { writtenTests }),
    stage: toStage(plan),
    version: 1,
  };
}
