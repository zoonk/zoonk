import "server-only";
import { prisma } from "@zoonk/db";
import {
  arePhaseChallengesRequired,
  withoutLockedPhaseChallenges,
} from "../checkpoints/_utils/phase-challenge-access";
import { getAllowance } from "../entitlements/get-allowance";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { getSession } from "../users/get-session";
import { isCurrentSession } from "./_utils/current-session";
import { persistEntitlementLapseRefill } from "./_utils/entitlement-lapse-refill";
import { readLessonScreens } from "./_utils/lesson-screens";
import { openSessionBlock, openingResult } from "./_utils/open-session-block";
import { loadOpenedBlockViews } from "./_utils/opened-block-views";
import { openSavedDay } from "./_utils/saved-mock-review";
import { selectNextStudyBlock } from "./_utils/select-next-study-block";
import { isUnstudiedSkippedDay } from "./_utils/session-ledger";
import { type StudyBlockView } from "./_utils/session-view";
import {
  STUDY_SESSION_INCLUDE,
  type StudySessionRow,
  findStudySessionFor,
} from "./_utils/study-session-access";
import { isLearnerSkipped } from "./block-payload";
import { getNextBlock } from "./day-blocks";
import { getSessionPageView } from "./get-session-page-view";
import { type OpenStudyBlockInput, type OpenStudyBlockResult } from "./open-block-contract";

type Target<Kind extends OpenStudyBlockInput["target"]["kind"]> = Extract<
  OpenStudyBlockInput["target"],
  { kind: Kind }
>;

type OpenedSession =
  | {
      day: Pick<StudySessionRow, "endedAt" | "id" | "userId"> & {
        visibleBlocks: StudySessionRow["blocks"];
      };
      session: {
        id: string;
        current: boolean;
        blocks: StudyBlockView[];
        nextBlockId: string | null;
      };
      status: "ready";
    }
  | { status: "goalNotActive" | "retryable" };

async function openSavedSession({
  session,
  targetBlockId,
  timeZone: deviceTimeZone,
  userId,
}: {
  session: StudySessionRow;
  targetBlockId?: string;
  timeZone: string | undefined;
  userId: string;
}): Promise<OpenedSession> {
  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: deviceTimeZone });
  const now = new Date();
  const current = isCurrentSession({ now, session, timeZone });

  if (current && session.goal && session.goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const refilled =
    current && session.goal
      ? await persistEntitlementLapseRefill({ goal: session.goal, session, timeZone })
      : session;

  if (!refilled) {
    return { status: "retryable" };
  }

  const required =
    !session.goal || (await arePhaseChallengesRequired({ goalKind: session.goal.kind, userId }));

  const visible = withoutLockedPhaseChallenges({
    blocks: refilled.blocks,
    phaseChallengesRequired: required,
  });

  const visibleViews = await loadOpenedBlockViews({
    now,
    session: { ...refilled, blocks: visible },
    timeZone,
    userId,
  });

  const target = targetBlockId
    ? visibleViews.find((block) => block.id === targetBlockId)
    : getNextBlock(visibleViews);

  // Queue reconciliation only appends work, so existing work does not wait for it. Entitlement replacement still runs before target selection.
  const selected =
    current &&
    refilled.goal &&
    (!target || (target.status !== "pending" && target.status !== "active"))
      ? await openSavedDay({ session: refilled, timeZone })
      : refilled;

  const visibleBlocks =
    selected === refilled
      ? visible
      : withoutLockedPhaseChallenges({
          blocks: selected.blocks,
          phaseChallengesRequired: required,
        });

  const views =
    selected === refilled
      ? visibleViews
      : await loadOpenedBlockViews({
          now,
          session: { ...selected, blocks: visibleBlocks },
          timeZone,
          userId,
        });

  const view = await readLessonScreens({
    blocks: views,
    current,
    id: selected.id,
    nextBlockId: getNextBlock(views)?.id ?? null,
  });

  const day = { endedAt: selected.endedAt, id: selected.id, userId, visibleBlocks };
  return { day, session: view, status: "ready" };
}

type BlockOpenContext = {
  expectedLessonId?: string;
  showsMapReview?: boolean;
  timeZone: string | undefined;
  userId: string;
};

async function openNext({
  expectedLessonId,
  showsMapReview,
  target,
  timeZone,
  userId,
}: { target: Target<"next"> } & BlockOpenContext): Promise<OpenStudyBlockResult> {
  const owned = await findStudySessionFor({ sessionId: target.sessionId, userId });

  if (owned.status !== "ready") {
    return owned;
  }

  const opened = await openSavedSession({ session: owned.session, timeZone, userId });

  if (opened.status !== "ready") {
    return opened;
  }

  const { session } = opened;

  if (!session.current) {
    return openingResult({ kind: "today" });
  }

  const selection = await selectNextStudyBlock({
    allowance: await getAllowance(),
    blocks: session.blocks,
    userId,
  });

  const next = selection?.block;
  const shown = session.blocks.find((block) => block.id === target.expectedBlockId);

  if (
    target.expectedBlockId &&
    next?.id !== target.expectedBlockId &&
    (next?.checkpoint?.mock || shown?.checkpoint?.mock)
  ) {
    return openingResult({ kind: "changed" });
  }

  if (next) {
    if (selection.availability.status === "limitReached" && expectedLessonId === undefined) {
      return openingResult({ blockId: next.id, kind: "session", sessionId: session.id });
    }

    return openSessionBlock({
      block: next,
      expectedLessonId,
      goalId: owned.session.goalId,
      sessionId: session.id,
      showsMapReview,
      timeZone,
      userId,
    });
  }

  // The day isn't over while a mock is still being prepared, so there's no summary yet: Today says when to come back.
  if (
    (await isUnstudiedSkippedDay(prisma, opened.day)) ||
    session.blocks.some((block) => block.preparing && block.status === "pending")
  ) {
    return openingResult({ kind: "today" });
  }

  const seenWithoutPendingRewards = await prisma.studySummaryVisit.findUnique({
    select: { visitId: true },
    where: {
      user: { certificates: { none: { shownAt: null } }, milestones: { none: { shownAt: null } } },
      userDate: { localDate: owned.session.localDate, userId },
    },
  });

  return openingResult(
    seenWithoutPendingRewards
      ? { kind: "today" }
      : { blockId: null, kind: "session", sessionId: session.id },
  );
}

async function openTappedBlock({
  expectedLessonId,
  showsMapReview,
  target,
  timeZone,
  userId,
}: { target: Target<"block"> } & BlockOpenContext): Promise<OpenStudyBlockResult> {
  const saved = await prisma.studySession.findFirst({
    include: STUDY_SESSION_INCLUDE,
    where: { blocks: { some: { id: target.blockId } }, userId },
  });

  if (!saved) {
    return { status: "notFound" };
  }

  if (saved.blocks.some((block) => block.id === target.blockId && isLearnerSkipped(block))) {
    return openingResult({ kind: "today" });
  }

  const opened = await openSavedSession({
    session: saved,
    targetBlockId: target.blockId,
    timeZone,
    userId,
  });

  if (opened.status !== "ready") {
    return opened;
  }

  const block = opened.session.blocks.find((candidate) => candidate.id === target.blockId);

  if (!block) {
    return { status: "notFound" };
  }

  // A day that's over starts nothing new, as Continue and missions don't; work under way goes on.
  if (block.preparing || (!opened.session.current && block.status === "pending")) {
    return openingResult({ kind: "today" });
  }

  return openSessionBlock({
    block,
    expectedLessonId,
    goalId: saved.goalId,
    sessionId: opened.session.id,
    showsMapReview,
    timeZone,
    userId,
  });
}

/**
 * A mission opens only a block of today still free to start; anything else, a block a plan change
 * removed included (before or while it opens), reads the host again.
 */
async function openMission({
  target,
  timeZone,
}: {
  target: Target<"mission">;
  timeZone: string | undefined;
}): Promise<OpenStudyBlockResult> {
  const day = await getSessionPageView({ blockId: target.blockId, timeZone });

  if (day.status === "unauthorized") {
    return { status: day.status };
  }

  const block =
    day.status === "ready" && day.session.current
      ? day.session.blocks.find(
          (candidate) =>
            candidate.id === target.blockId &&
            (candidate.status === "pending" || candidate.status === "active") &&
            candidate.waitReason === null &&
            !candidate.preparing &&
            candidate.maps === null,
        )
      : undefined;

  if (day.status !== "ready" || !block) {
    return openingResult({ kind: "changed" });
  }

  const opened = await openSessionBlock({
    block,
    goalId: day.session.goalId,
    sessionId: day.session.id,
    timeZone,
    userId: day.userId,
  });

  const finished =
    opened.status === "ready" &&
    opened.opening.kind === "session" &&
    opened.opening.blockId === null;

  return finished || opened.status === "notFound" ? openingResult({ kind: "changed" }) : opened;
}

/**
 * Opens a study block the learner chose (Continue, a tap, a mission) and says which screen shows it.
 * Starting it, when the screen doesn't start it itself, prepares the session's next lessons.
 */
export async function openStudyBlock({
  expectedLessonId,
  showsMapReview,
  target,
  timeZone,
}: OpenStudyBlockInput & {
  expectedLessonId?: string;
  showsMapReview?: boolean;
}): Promise<OpenStudyBlockResult> {
  if (target.kind === "mission") {
    return openMission({ target, timeZone });
  }

  const actor = await getSession();

  if (!actor) {
    return { status: "unauthorized" };
  }

  const userId = actor.user.id;

  return target.kind === "next"
    ? openNext({ expectedLessonId, showsMapReview, target, timeZone, userId })
    : openTappedBlock({ expectedLessonId, showsMapReview, target, timeZone, userId });
}
