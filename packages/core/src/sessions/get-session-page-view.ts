import "server-only";
import { type GoalKind, prisma } from "@zoonk/db";
import { getAllowance } from "../entitlements/get-allowance";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readLessonStates } from "../learner/facts/lesson-states";
import { getRequestInstant } from "../learner/facts/request-instant";
import { getSession } from "../users/get-session";
import { withCappedNext } from "./_utils/capped-next";
import { withLessonScreens } from "./_utils/lesson-screens";
import { readSavedDayView } from "./_utils/read-saved-day-view";
import { readStudyDay } from "./_utils/read-study-day";
import { type StudySessionView } from "./_utils/session-view";
import { STUDY_SESSION_INCLUDE } from "./_utils/study-session-access";
import { type HeldStart } from "./completion-queue-contract";
import { type TodayStudySessionInput } from "./contract";
import { type DayBlockRef, toDayBlockRef } from "./day-block";
import { type UnstartedDayView } from "./day-view";

export type NextStopFacts = { ref: DayBlockRef };
type SessionPageFields = {
  dayEndsAt: number;
  goal: { id: string; kind: GoalKind };
  /** The cap holding the stop this screen shows, known before any tap. */
  held: HeldStart | null;
  localDate: Date;
  next: NextStopFacts | null;
  userId: string;
};
export type SessionPageView = SessionPageFields & { session: StudySessionView };
type SessionPageViewResult =
  | { status: "unauthorized" | "notFound" | "noGoal" | "goalNotActive" }
  | { goal: SessionPageFields["goal"]; status: "preparing" }
  | (SessionPageFields & { day: UnstartedDayView; status: "unstarted" })
  | (SessionPageView & { status: "ready" });

function readNextStop(session: StudySessionView | UnstartedDayView): NextStopFacts | null {
  const next = session.blocks.find((block) => block.position === session.nextPosition);
  return next ? { ref: toDayBlockRef(next) } : null;
}

/** The stop an address names is the one its screen shows while it can still be played. */
function findOpenedBlock(session: StudySessionView | UnstartedDayView, blockId?: string) {
  return session.blocks.find(
    (block) =>
      "id" in block &&
      block.id === blockId &&
      (block.status === "active" || block.status === "pending"),
  );
}

/** Read-only entry data; never creates session or block ids. */
export async function getSessionPageView(
  input: TodayStudySessionInput & { blockId?: string; showsMapReview?: boolean },
): Promise<SessionPageViewResult> {
  "use cache: private";

  const actor = await getSession();

  if (!actor) {
    return { status: "unauthorized" };
  }

  if (input.blockId && input.goalId) {
    return { status: "notFound" };
  }

  const userId = actor.user.id;

  const saved = input.blockId
    ? await prisma.studySession.findFirst({
        include: STUDY_SESSION_INCLUDE,
        where: { blocks: { some: { id: input.blockId } }, userId },
      })
    : null;

  if (input.blockId && !saved?.goal) {
    return { status: "notFound" };
  }

  const goalId = saved?.goalId ?? input.goalId ?? (await findActiveGoalId(userId));

  if (!goalId) {
    return { status: "noGoal" };
  }

  const goal = saved?.goal ?? (await prisma.goal.findFirst({ where: { id: goalId, userId } }));

  if (!goal) {
    return { status: "notFound" };
  }

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const timeZone = getAnswerTimeZone({ goal, timeZone: input.timeZone });

  const day = saved
    ? {
        selection: null,
        session: await readSavedDayView({
          session: saved,
          showsMapReview: input.showsMapReview,
          timeZone,
          userId,
        }),
      }
    : await readStudyDay({
        goal,
        now: await getRequestInstant(),
        showsMapReview: input.showsMapReview,
        timeZone,
        userId,
      });

  const goalView = { id: goal.id, kind: goal.kind };

  if (!day) {
    return { goal: goalView, status: "preparing" };
  }

  const [lessons, allowance] = await Promise.all([
    readLessonStates([...new Set(day.session.blocks.flatMap((block) => block.lessonId ?? []))]),
    getAllowance(),
  ]);

  const { held, view: session } = await withCappedNext({
    allowance,
    only: findOpenedBlock(day.session, input.blockId),
    userId,
    view: day.session,
  });

  const fields: SessionPageFields = {
    dayEndsAt: session.dayEndsAt,
    goal: goalView,
    held,
    localDate: session.localDate,
    next: readNextStop(session),
    userId,
  };

  const screened = withLessonScreens(session, lessons, { saved: day.selection === null });

  const result: SessionPageViewResult =
    screened.status === "unstarted"
      ? { ...fields, day: screened, status: "unstarted" }
      : { ...fields, session: screened, status: "ready" };

  return inLearnerScript(result, { language: getGoalContentLanguage(goal), userId });
}
