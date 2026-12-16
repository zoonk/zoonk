import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { getExamCalendar, getGoalDateKind, toStageDates } from "../../exams/_utils/exam-calendar";
import { loadNoticeDates } from "../../exams/_utils/notice-day";
import { loadExamChoiceViews } from "../../exams/choices/load-exam-choices";
import { getExamDocument } from "../../exams/exam-document";
import { getExamStage } from "../../exams/final-stretch/final-stretch-rules";
import { getNextLevelOffer } from "../../goals/next-level-offer";
import { toLanguageAimView } from "../../language/aims/language-aims";
import { readGoalLanguageFocus } from "../../language/aims/language-focus";
import { readOpenSetLessonKey } from "../../learner/facts/open-set-lesson";
import { getOwnLevel } from "../../learner/placement/placement-contract";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { loadLearnerReleases } from "../../library/products/learner-releases";
import { hasSyllabusNotice } from "../../view-models/syllabus/_utils/syllabus-input";
import { loadNotice } from "../../view-models/syllabus/_utils/syllabus-notice";
import { canChooseChapterLessons } from "../_utils/chapter-selection";
import { loadLessonRedoLessons } from "../_utils/load-lesson-redo-lessons";
import { loadGraphPartAreas } from "../_utils/part-areas";
import { getPlanAccess } from "../_utils/plan-access";
import { type PlanContext } from "../_utils/plan-context";
import { loadPlanCourse } from "../_utils/plan-course";
import { readPlanPlacementTest } from "../_utils/plan-placement-test";
import { loadPlanTools, toPlanToolViews } from "../_utils/plan-tools";
import { readPlanUnitCalls } from "../_utils/plan-unit-call-view";
import {
  buildAreas,
  buildSteeringView,
  loadChapterTitles,
  readPhaseChallengeAccess,
  readPlanFocusTest,
} from "../_utils/plan-view";
import { getWrittenPracticeView, loadWrittenPracticeView } from "../_utils/written-practice-view";
import { getNoticeWaitState } from "../notice-wait";
import { getBaseChoices } from "../path/plan-bases";
import { addDays, toIsoDate } from "../path/plan-date";
import { type PlanPathView } from "../plan-path-view-contract";
import { loadSavedPathBases } from "./load-path-inputs";
import { readPathChangeViews } from "./path-change-view";
import { loadPlanPathData } from "./path-items";
import { pathPhasesView } from "./path-phases-view";
import { getPathPhaseStates, isPathFinished } from "./path-progress";

async function readExamDate(
  context: PlanContext,
  blueprint: LearnerExamBlueprint | null,
): Promise<PlanPathView["examDate"]> {
  const { goal, state, today } = context;

  if (goal.kind !== "exam") {
    return null;
  }

  const date = goal.targetDate ? toIsoDate(goal.targetDate) : null;

  const notice = await loadNoticeDates({
    blueprint,
    goal,
    goalDate: date,
    noticeDate: state.settings.noticeDate,
    today: toIsoDate(today),
  });

  const examDays = toStageDates(getExamCalendar({ blueprint, goal }));
  const over = getExamStage({ examDays, today }) === "afterExam";
  const lastDay = examDays.at(-1);

  return {
    ...getGoalDateKind({ blueprint, goal }),
    date,
    noSitting: notice.noSitting,
    noticeDay: notice.day,
    over,
    overAt:
      lastDay && !over
        ? getStartOfLocalDay({
            localDate: addDays(lastDay, 1),
            timeZone: context.timeZone,
          }).toISOString()
        : undefined,
  };
}

/** Whether the exam has a notice the Plan can open, and the written practice it asks for. */
async function readNoticeFacts(
  { goal, state: { graph, settings } }: PlanContext,
  blueprint: LearnerExamBlueprint | null,
) {
  const [notice, writtenPractice] = await Promise.all([
    loadNotice(goal, blueprint, settings),
    loadWrittenPracticeView({
      goal,
      graph,
      settings,
      structure: blueprint ? readLearnerExamContent(blueprint).structure : null,
    }),
  ]);

  return { hasNotice: hasSyllabusNotice(notice), writtenPractice };
}

async function readPendingRedos(context: PlanContext): Promise<PlanPathView["pendingRedos"]> {
  const pending =
    context.state.settings.lessonRedos?.filter((redo) => redo.status === "pending") ?? [];

  const lessons = await loadLessonRedoLessons(pending, context.goal.userId);
  const titles = new Map(lessons.map(({ id, title }) => [id, title]));

  return pending.flatMap(({ id, lessonId }) => {
    const lessonTitle = titles.get(lessonId);
    return lessonTitle ? [{ id, lessonId, lessonTitle }] : [];
  });
}

async function readPathBases({
  blueprint,
  context,
  now,
  projectedBases,
}: {
  blueprint: LearnerExamBlueprint | null;
  context: PlanContext;
  now: Date;
  projectedBases?: Awaited<ReturnType<typeof loadSavedPathBases>>;
}): Promise<PlanPathView["bases"]> {
  const bases = projectedBases ?? (await loadSavedPathBases({ blueprint, context, now }));

  if (bases.length === 0) {
    return null;
  }

  const choices = getBaseChoices({ bases, choices: context.state.settings.baseChoices });

  return {
    items: bases
      .filter((base) => !base.known)
      .map(({ known: _known, ...base }) => ({
        ...base,
        choice: choices.get(base.skillId) ?? "essential",
      })),
    knownCount: bases.filter((base) => base.known).length,
  };
}

export async function buildPathView({
  context,
  now,
}: {
  context: PlanContext;
  now: Date;
}): Promise<PlanPathView> {
  const {
    goal,
    state: { settings },
  } = context;

  const [
    { bases: projectedBases, graph, items, phases },
    phaseChallengesRequired,
    openSetKey,
    blueprint,
  ] = await Promise.all([
    loadPlanPathData({ context, now }),
    readPhaseChallengeAccess(goal),
    readOpenSetLessonKey(goal.userId, goal.id),
    goal.examBlueprintId
      ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
      : null,
  ]);

  const { current } = getPathPhaseStates({
    items,
    openSetKey,
    phaseChallengesRequired,
    phases: phases.length,
  });

  const finished = isPathFinished({ items, phaseChallengesRequired });
  const planCourse = loadPlanCourse({ goal, items });
  const chapterIds = [...new Set(items.flatMap((item) => item.chapterId ?? []))];

  const canChoose = canChooseChapterLessons({
    goal,
    inputsKey: context.plan.inputsKey,
    items: context.items,
  });

  const [
    access,
    bases,
    calls,
    planChanges,
    chapterTitles,
    { course },
    examChoices,
    examDate,
    next,
    partAreas,
    pendingRedos,
    placementTest,
    noticeFacts,
    products,
    tools,
  ] = await Promise.all([
    getPlanAccess({ goalKind: goal.kind, phaseChallengesRequired }),
    readPathBases({ blueprint, context, now, projectedBases }),
    readPlanUnitCalls({ goal, items, session: null }),
    readPathChangeViews(context),
    loadChapterTitles(chapterIds),
    planCourse,
    loadExamChoiceViews({ blueprint, goal, picks: settings }),
    readExamDate(context, blueprint),
    finished
      ? getNextLevelOffer({ goal, graph, items, phaseChallengesRequired, planCourse })
      : null,
    loadGraphPartAreas({ goal, graph }),
    readPendingRedos(context),
    readPlanPlacementTest(context, now),
    readNoticeFacts(context, goal.kind === "exam" ? blueprint : null),
    loadLearnerReleases({ goal, graph: context.state.graph }),
    loadPlanTools({ blueprint, currentPhase: current, goal, items }),
  ]);

  const path = pathPhasesView({
    calls,
    chapterTitles,
    goalKind: goal.kind,
    items,
    locked: access.callsRequirePlus ?? false,
    openSetKey,
    phaseChallengesRequired,
    phases,
  });

  const state = goal.status === "paused" || goal.status === "archived" ? "paused" : null;

  return {
    ...path,
    access,
    areas: buildAreas({ graph, isExam: goal.kind === "exam", partAreas, settings }),
    bases,
    ...planChanges,
    course,
    examChoices,
    examDate,
    examDocument: getExamDocument(goal),
    focusTest: readPlanFocusTest(context),
    goalId: goal.id,
    hasNotice: noticeFacts.hasNotice,
    keepsStudying: goal.kind === "exam" && settings.fullCourse,
    languageAim:
      goal.kind === "language" && isJsonObject(goal.details)
        ? toLanguageAimView({ details: goal.details, targetLanguage: goal.targetLanguage })
        : null,
    languageFocus: readGoalLanguageFocus(goal),
    next,
    notice: getNoticeWaitState({ noticeWaitUntil: context.plan.noticeWaitUntil, now }),
    ownLevel: getOwnLevel({ goal }),
    pendingRedos,
    placementTest,
    planId: context.plan.id,
    ...(products.length > 0 && {
      productCourses: products.map(({ courseId, release, chapters }) => ({
        chapters: chapters
          .filter((chapter) => canChoose && !chapterIds.includes(chapter.chapterId))
          .map(({ chapterId, title }) => ({ chapterId, title })),
        courseId,
        release,
      })),
    }),
    ready: phases.length > 0 && (goal.planRevealedAt !== null || !context.plan.buildFailedAt),
    state: finished ? "finished" : state,
    steering: buildSteeringView({
      items,
      mocksAllowed: goal.kind === "exam" && !access.mocksRequirePlus,
      settings,
      today: context.today,
    }),
    tools: toPlanToolViews({ settings, tools }),
    writtenPractice:
      noticeFacts.writtenPractice ?? getWrittenPracticeView({ goal, graph, settings }),
  };
}
