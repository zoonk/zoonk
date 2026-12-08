import { type Plan } from "@zoonk/db";
import "server-only";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { withoutLockedPhaseChallenges } from "../../checkpoints/_utils/phase-challenge-access";
import { readEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { getExamPrepAccess as getTierExamPrep } from "../../entitlements/limits";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { loadStudyWeek } from "../../progress/_utils/load-study-week";
import { getDayMissions } from "../missions/get-day-missions";
import { type DayProgressReader } from "../missions/mission-day-views";
import { getVisibleSessionTotal } from "../session-minutes";
import { loadCatchUpView } from "./catch-up";
import { getCarryOverEnd, isCurrentSession } from "./current-session";
import { getGoalDayMinutes } from "./day-minutes";
import { getExamPrepAccess } from "./exam-access";
import { withExtraStudyCheck } from "./extra-blocks";
import { type LessonStatesReader } from "./lesson-screens";
import { loadSessionBlockViews } from "./load-session-block-views";
import { type DayOutlines, getDayOutlines } from "./outlining-stand-ins";
import { type PlannedStudyDay } from "./plan-study-day";
import { getSessionLessonReservation } from "./session-lesson-reservation";
import { type SessionPlanItem } from "./session-plan-item";
import { EMPTY_WEEK, type StudySessionView, toStudySessionView } from "./session-view";
import { type StudySessionRow } from "./study-session-access";

async function loadDayOutlines({
  dayMinutes,
  plan,
  session,
}: {
  dayMinutes: number;
  plan: Pick<Plan, "graph" | "lessonsAskedAt"> | null;
  session: StudySessionRow;
}): Promise<DayOutlines> {
  if (
    !session.goal ||
    session.status === "completed" ||
    (dayMinutes === 0 && !session.blocks.some(needsReplacement))
  ) {
    return null;
  }

  return getDayOutlines({ goal: session.goal, localDate: session.localDate, plan });
}

function loadViewPlan({ fresh, session }: { fresh?: PlannedStudyDay; session: StudySessionRow }) {
  if (fresh) {
    return {
      graph: fresh.plan.graph,
      items: fresh.plan.items,
      lessonsAskedAt: fresh.plan.lessonsAskedAt,
      settings: fresh.plan.settings,
    };
  }

  return session.goalId ? readSavedPlan(session.userId, session.goalId) : null;
}

async function loadSessionBasics({
  initialDay,
  session,
}: {
  initialDay?: PlannedStudyDay;
  session: StudySessionRow;
}) {
  const fresh =
    session.startedAt === null && session.blocks.every((block) => block.status === "pending")
      ? initialDay
      : undefined;

  const [viewer, plan] = await Promise.all([
    fresh ? { tier: fresh.plan.tier } : readEntitlementViewer(),
    loadViewPlan({ fresh, session }),
  ]);

  return { plan, viewer };
}

async function loadLessonReservation({
  current,
  plan,
  ...input
}: Parameters<typeof getSessionLessonReservation>[0] & { current: boolean }) {
  if (!current || !plan) {
    return { lessonPlaceholder: null, lessonRoom: false, unwrittenRoom: false };
  }

  const prerequisites = await loadSkillPrerequisites(
    parsePlanGraph(plan.graph).skills.map((skill) => skill.skillId),
  );

  return getSessionLessonReservation({ ...input, plan, prerequisites });
}

function needsReplacement(block: StudySessionRow["blocks"][number]) {
  return (
    block.kind === "learn" &&
    block.lessonId === null &&
    (block.status === "pending" || block.status === "active")
  );
}

function getDayLessonWait({
  current,
  outlines,
  session,
  unwrittenRoom,
  ...reservation
}: Awaited<ReturnType<typeof loadLessonReservation>> & {
  current: boolean;
  outlines: DayOutlines;
  session: StudySessionRow;
}) {
  const waitingForReplacement =
    current && outlines === "awaiting" && session.blocks.some(needsReplacement);

  return {
    ...reservation,
    lessonRoom: reservation.lessonRoom || waitingForReplacement,
    outlines: unwrittenRoom || waitingForReplacement ? (outlines ?? "idle") : null,
  };
}

export async function loadStudySessionView({
  blueprint,
  initialDay,
  readCatchUp,
  readDayProgress,
  readLessonStates,
  session: storedSession,
  showsMapReview,
  timeZone,
  userId,
  weekDate = storedSession.localDate,
}: {
  blueprint?: LearnerExamBlueprint | null;
  /** A GET's request-wide catch-up items; without it, they're read fresh. */
  readCatchUp?: () => Promise<readonly SessionPlanItem[]>;
  readDayProgress?: DayProgressReader;
  readLessonStates?: LessonStatesReader;
  session: StudySessionRow;
  showsMapReview?: boolean;
  timeZone: string;
  userId: string;
  /** Today may show the request's week while the carried session retains yesterday's local day. */
  weekDate?: Date;
  initialDay?: PlannedStudyDay;
}): Promise<StudySessionView> {
  const [basics, week, blockViews] = await Promise.all([
    loadSessionBasics({ initialDay, session: storedSession }),
    storedSession.goal
      ? loadStudyWeek({ goal: storedSession.goal, localDate: weekDate })
      : EMPTY_WEEK,
    loadSessionBlockViews({
      blueprint,
      readLessonStates,
      session: storedSession,
      timeZone,
      userId,
      ...(initialDay &&
        storedSession.startedAt === null &&
        storedSession.blocks.every((block) => block.status === "pending") && {
          answers: [],
          preparing: initialDay.preparing,
        }),
    }),
  ]);

  const { plan, viewer } = basics;
  const { answers } = blockViews;

  const visibleBlocks = withoutLockedPhaseChallenges({
    blocks: blockViews.displayBlocks,
    phaseChallengesRequired: storedSession.goal?.kind !== "language" || viewer?.tier === "plus",
  });

  const visibleBlockIds = new Set(visibleBlocks.map((block) => block.id));

  const session = {
    ...storedSession,
    blocks: visibleBlocks,
    plannedMinutes: getVisibleSessionTotal({
      blocks: storedSession.blocks,
      planned: storedSession.plannedMinutes,
      visibleIds: visibleBlockIds,
    }),
  };

  const dayMinutes = session.goal
    ? getGoalDayMinutes({
        date: session.localDate,
        goal: session.goal,
        planSettings: plan?.settings,
      })
    : 0;

  const displayBlocks = blockViews.displayBlocks.filter((block) => visibleBlockIds.has(block.id));

  const now = new Date();
  const current = isCurrentSession({ now, session, timeZone });
  const today = getDateInTimeZone({ date: now, timeZone });

  const dayEndsAt =
    current && session.localDate < today ? getCarryOverEnd(session).getTime() : undefined;

  const examAccess = session.goal
    ? getExamPrepAccess({
        examPrep: viewer ? getTierExamPrep(viewer.tier) : null,
        goal: session.goal,
      })
    : { includesMockExams: true };

  const [outlines, missions, { unwrittenRoom, ...reservation }] = await Promise.all([
    loadDayOutlines({ dayMinutes, plan, session }),
    getDayMissions({
      displayBlocks,
      preparing: blockViews.preparing,
      readProgress: readDayProgress,
      session,
      timeZone,
      ...(current && { through: new Date() }),
    }),
    loadLessonReservation({ access: examAccess, current, plan, session }),
  ]);

  const view = toStudySessionView({
    answers,
    blockViews: blockViews.blocks.filter((block) => visibleBlockIds.has(block.id)),
    current,
    dayEndsAt,
    dayMinutes,
    examAccess,
    ...getDayLessonWait({ current, outlines, session, unwrittenRoom, ...reservation }),
    missions,
    session,
    timeZone,
    week,
  });

  const [extraTime, catchUp] = await Promise.all([
    withExtraStudyCheck({ day: view, session, showsMapReview, timeZone, userId }),
    loadCatchUpView({
      blocks: session.blocks,
      dailyMinutes: session.goal?.dailyMinutes ?? 0,
      examTomorrow: view.examTomorrow,
      freshStart: session.freshStart,
      goalId: session.goalId,
      readItems: readCatchUp,
    }),
  ]);

  return { ...view, catchUp, extraTime };
}
