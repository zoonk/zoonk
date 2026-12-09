import "server-only";
import { type Milestone, prisma } from "@zoonk/db";
import { type BeltLevelResult, calculateBeltLevel } from "@zoonk/utils/belt-level";
import { io } from "next/cache";
import { loadUnshownCertificates } from "../certificates/_utils/unshown-certificates";
import { type OwnedCertificateFacts } from "../certificates/certificate-contract";
import { loadVisiblePhaseBlocks } from "../checkpoints/_utils/phase-challenge-access";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readGoalPlan } from "../learner/_utils/read-goal-plan";
import { readPreparationInputs } from "../learner/facts/preparation-inputs";
import { readSavedPlan } from "../learner/facts/saved-plan";
import { readActiveSubscription } from "../learner/facts/subscription";
import { loadCeremony } from "../milestones/load-ceremony";
import { type StudyWeek, loadStudyWeek } from "../progress/_utils/load-study-week";
import { toStudiedMinutes } from "../progress/studied-minutes";
import { findReminderOffer } from "../reminders/_utils/reminder-offer";
import { type ReminderOffer } from "../reminders/study-reminder-contract";
import { readGoalLessons } from "../view-models/syllabus/_utils/load-goal-lessons";
import { measureSessionState } from "./_utils/capture-snapshot";
import { isCurrentSession } from "./_utils/current-session";
import { withExtraStudyCheck } from "./_utils/extra-blocks";
import {
  type SkillMove,
  countSessionMistakes,
  loadBuddyMeal,
  loadComesBack,
  loadSealedCapsules,
  loadSkillNames,
  loadTomorrow,
} from "./_utils/load-summary-parts";
import { getNetScore, getNetScoredItemIds } from "./_utils/net-score";
import { loadPreparingMockPositions } from "./_utils/preparing-mock-blocks";
import { loadSessionAnswers } from "./_utils/session-answers";
import { isUnstudiedSkippedDay, sumSessionSeconds } from "./_utils/session-ledger";
import {
  type SessionState,
  getMovedSkills,
  readSessionEnd,
  readSessionSnapshot,
} from "./_utils/session-snapshot";
import { EMPTY_WEEK, toStudyBlockViews, toStudySessionView } from "./_utils/session-view";
import { type StudySessionRow, findOwnedStudySession } from "./_utils/study-session-access";
import { scoreAnswers } from "./brain-power";
import { type StudySessionTimeZoneInput } from "./contract";
import { type ExtraTime } from "./extra-time";
import { type Mission } from "./missions";
import { getDayMissions } from "./missions/get-day-missions";

type Change<TValue> = { after: TValue; before: TValue };

type StudySessionSummary = {
  accuracy: number | null;
  /** Only new or due material builds this streak. */
  bestStreak: number;
  belt: (Change<BeltLevelResult> & { colorChanged: boolean; stripesGained: number }) | null;
  brainPower: number;
  capsulesSealed: { lessonId: string; opensOn: Date | null; title: string | null }[];
  ceremony: Milestone | null;
  certificates: OwnedCertificateFacts[];
  comesBack: { date: Date; skills: number }[];
  correct: number;
  energy: Change<number> | null;
  extraTime: ExtraTime;
  /** True after the first finish, even while extra blocks remain. */
  finished: boolean;
  fullMeal: boolean;
  /** Actual recorded time, consistent with learner stats. */
  minutes: number;
  missions: Mission[];
  mistakesSaved: number;
  /** Right minus wrong for net-scored questions only; null when none exist. */
  netScore: number | null;
  newCards: { description: string; name: string; skillId: string }[];
  buddyAte: { fixes: number; newIdeas: number; reviews: number };
  preparation: Change<number | null>;
  /** Share of plan lessons studied or known; null for exam goals. */
  progress: Change<number | null>;
  questions: number;
  /** Asked where the day's study ends, since that's when coming back tomorrow is on the learner's mind. */
  reminderOffer: ReminderOffer;
  sessionId: string;
  skillsMoved: SkillMove[];
  status: "active" | "completed" | "planned";
  tomorrow: { title: string } | null;
  topHyperdrive: number;
  week: Pick<StudyWeek, "days">;
};

export type StudySessionSummaryResult =
  | { status: "ready"; summary: StudySessionSummary }
  | { status: "notFound" }
  | { status: "unauthorized" };

function getBeltChange(before: number, after: number): StudySessionSummary["belt"] {
  const from = calculateBeltLevel(before);
  const to = calculateBeltLevel(after);
  const colorChanged = from.color !== to.color;

  return {
    after: to,
    before: from,
    colorChanged,
    stripesGained: colorChanged ? to.level : Math.max(0, to.level - from.level),
  };
}

/** Completed summaries use saved end state; stopped sessions use current state. */
async function measureSummaryState({
  session,
  timeZone,
  userId,
}: {
  session: StudySessionRow;
  timeZone: string;
  userId: string;
}): Promise<SessionState> {
  const end = session.endedAt ? readSessionEnd(session.endSnapshot) : null;
  const { goal } = session;

  return (
    end ??
    measureSessionState({
      goalId: session.goalId,
      now: new Date(),
      ...(goal && {
        reads: {
          lessons: () => readGoalLessons({ goal, userId }),
          preparation: () => readPreparationInputs(userId, goal.id),
        },
      }),
      timeZone,
      userId,
    })
  );
}

async function readGoalSkillIds(goalId: string | null): Promise<string[]> {
  if (!goalId) {
    return [];
  }

  const plan = await readGoalPlan(goalId);
  return plan.skills.map((skill) => skill.id);
}

function readSummaryExtra({
  day,
  session,
  showsMapReview,
  timeZone,
  userId,
}: Pick<
  Parameters<typeof withExtraStudyCheck>[0],
  "day" | "session" | "showsMapReview" | "timeZone" | "userId"
>) {
  return withExtraStudyCheck({
    day,
    readSkillIds: () => readGoalSkillIds(session.goalId),
    session,
    showsMapReview,
    timeZone,
    userId,
  });
}

async function readSummaryWeek(session: StudySessionRow) {
  if (!session.goal) {
    return EMPTY_WEEK;
  }

  const plan = await readSavedPlan(session.userId, session.goal.id);

  return loadStudyWeek({
    goal: session.goal,
    localDate: session.localDate,
    planSettings: plan?.settings ?? null,
  });
}

/** Requires ownership; completed sessions replay saved end state while stopped sessions reflect current progress. */
export async function getStudySessionSummary({
  input,
  sessionId,
  showsMapReview,
}: {
  input: StudySessionTimeZoneInput;
  sessionId: string;
  showsMapReview?: boolean;
}): Promise<StudySessionSummaryResult> {
  const owned = await findOwnedStudySession(sessionId);

  if (owned.status !== "ready") {
    return owned;
  }

  // A stopped session's current state must be measured at request time, outside prerendering.
  await io();

  const { session, userId } = owned;

  const visibleBlocks = session.endedAt
    ? session.blocks
    : await loadVisiblePhaseBlocks({ ...session, readSubscription: readActiveSubscription });

  if (await isUnstudiedSkippedDay(prisma, { ...session, visibleBlocks })) {
    return { status: "notFound" };
  }

  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });
  const snapshot = readSessionSnapshot(session.startSnapshot);
  const current = isCurrentSession({ now: new Date(), session, timeZone });
  const netScoredItemIds = getNetScoredItemIds(session.blocks);

  const answersRead = loadSessionAnswers({ blocks: session.blocks, sessionId, userId });
  const afterRead = measureSummaryState({ session, timeZone, userId });

  const movesRead = afterRead.then((after) =>
    snapshot ? getMovedSkills({ current: after.skillStates, snapshot }) : [],
  );

  const viewRead = Promise.all([
    answersRead,
    readSummaryWeek(session),
    loadPreparingMockPositions(session).then(async (preparing) => ({
      missions: await getDayMissions({
        preparing,
        session,
        timeZone,
        ...(current && { through: new Date() }),
      }),
      preparing,
    })),
  ]).then(([answers, week, { missions, preparing }]) =>
    toStudySessionView({
      answers,
      blockViews: toStudyBlockViews({
        answers,
        blocks: session.blocks,
        dayOpen: false,
        goalKind: session.goal?.kind ?? null,
        preparing,
      }),
      current,
      dayMinutes: session.plannedMinutes,
      examAccess: { includesMockExams: true },
      missions,
      session,
      week,
    }),
  );

  const [
    answers,
    after,
    view,
    moves,
    names,
    mistakesSaved,
    minutesWithoutGoal,
    comesBack,
    capsulesSealed,
    buddyAte,
    ceremony,
    certificates,
    tomorrow,
    extraTime,
    netScore,
    reminderOffer,
  ] = await Promise.all([
    answersRead,
    afterRead,
    viewRead,
    movesRead,
    movesRead.then((list) => loadSkillNames(list.map((move) => move.skillId))),
    countSessionMistakes({ sessionId, userId }),
    session.goal ? null : sumSessionSeconds(prisma, { sessionId, userId }).then(toStudiedMinutes),
    answersRead.then((list) => loadComesBack({ answers: list, session, timeZone, userId })),
    loadSealedCapsules({ session, timeZone, userId }),
    answersRead.then((list) => loadBuddyMeal({ answers: list, session, userId })),
    loadCeremony(userId),
    loadUnshownCertificates(userId),
    loadTomorrow({ session }),
    viewRead.then((day) => readSummaryExtra({ day, session, showsMapReview, timeZone, userId })),
    netScoredItemIds.length > 0
      ? getNetScore({ itemIds: netScoredItemIds, sessionId, userId })
      : null,
    findReminderOffer({ goalStudyTime: session.goal?.studyTime ?? null, userId }),
  ]);

  const newSkillIds = moves.filter((move) => move.from === "new").map((move) => move.skillId);
  const nameOf = (skillId: string) => names.find((skill) => skill.id === skillId);
  const correct = answers.filter((answer) => answer.isCorrect).length;
  const scored = scoreAnswers({ answers });

  return {
    status: "ready",
    summary: {
      accuracy: answers.length > 0 ? correct / answers.length : null,
      belt: snapshot ? getBeltChange(snapshot.brainPower, after.brainPower) : null,
      bestStreak: scored.topStreak,
      brainPower: view.brainPower,
      buddyAte: { ...buddyAte, newIdeas: newSkillIds.length },
      capsulesSealed,
      ceremony,
      certificates,
      comesBack,
      correct,
      energy: snapshot ? { after: after.energy, before: snapshot.energy } : null,
      extraTime,
      finished: session.endedAt !== null || view.nextBlockId === null,
      fullMeal: view.fullMeal.earned,
      minutes: minutesWithoutGoal ?? view.week.days.find((day) => day.isToday)?.minutes ?? 0,
      missions: view.missions,
      mistakesSaved,
      netScore,
      newCards: newSkillIds.map((skillId) => ({
        description: nameOf(skillId)?.description ?? "",
        name: nameOf(skillId)?.name ?? "",
        skillId,
      })),
      preparation: { after: after.preparation, before: snapshot?.preparation ?? null },
      progress: { after: after.progress, before: snapshot?.progress ?? null },
      questions: answers.length,
      reminderOffer,
      sessionId,
      skillsMoved: moves
        .filter((move) => move.from !== "new")
        .map((move) => ({ ...move, name: nameOf(move.skillId)?.name ?? "" })),
      status: session.status,
      tomorrow,
      topHyperdrive: scored.topLevel,
      week: { days: view.week.days },
    },
  };
}
