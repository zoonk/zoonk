import "server-only";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readBlockPayload } from "../block-payload";
import { isCurrentSession } from "./current-session";
import { hasSameBlocks } from "./day-block-content";
import { type DayBlockInput } from "./day-block-view";
import { hasSameGoalInputs } from "./goal-input-snapshot";
import { planPreparingMockReview } from "./plan-preparing-mock-review";
import { loadPreparingMockPositions } from "./preparing-mock-blocks";
import { followSavedDay } from "./refresh-study-day-selection";
import { lockSessionQueue } from "./session-queue-lock";
import { type StudySessionRow } from "./study-session-access";

type SavedReview = { session: StudySessionRow; timeZone: string; preparing?: ReadonlySet<number> };

function getMockReviewGoal({ session, timeZone }: SavedReview) {
  if (
    session.goal?.kind !== "exam" ||
    session.goal.status !== "active" ||
    session.status === "completed" ||
    !isCurrentSession({ now: new Date(), session, timeZone })
  ) {
    return null;
  }

  const pending = session.blocks.filter(
    (block) => block.status === "pending" || block.status === "active",
  );

  if (
    pending.length === 0 ||
    !pending.every(
      (block) => block.status === "pending" && readBlockPayload(block).checkpoint?.mock,
    )
  ) {
    return null;
  }

  return session.goal;
}

export async function planSavedMockReview(input: SavedReview) {
  const goal = getMockReviewGoal(input);

  if (!goal) {
    return null;
  }

  const { session, timeZone } = input;
  const positions = input.preparing ?? (await loadPreparingMockPositions(session));

  const review = await planPreparingMockReview({
    blocks: session.blocks,
    goal,
    localDate: session.localDate,
    preparing: positions,
    timeZone,
  });

  return (
    review && {
      ...review,
      brainPower: 0,
      position: Math.max(-1, ...session.blocks.map((block) => block.position)) + 1,
      status: "pending" as const,
    }
  );
}

/** Plans on the pool, then writes only if the locked goal and queue are still what it planned from. */
export async function persistSavedMockReview(
  input: SavedReview & { matches?: (blocks: readonly DayBlockInput[]) => boolean },
): Promise<StudySessionRow> {
  const next = await planSavedMockReview(input);

  if (!next || (input.matches && !input.matches([...input.session.blocks, next]))) {
    return input.session;
  }

  return writeLearnerChange<StudySessionRow>(
    { userId: input.session.userId },
    async (transaction) => {
      const session = await lockSessionQueue({ sessionId: input.session.id, tx: transaction });

      if (!session) {
        throw new Error("The study session no longer exists.");
      }

      if (
        !input.session.goal ||
        !hasSameGoalInputs({ current: session.goal, planned: input.session.goal }) ||
        !getMockReviewGoal({ session, timeZone: input.timeZone }) ||
        !hasSameBlocks({ locked: session.blocks, read: input.session.blocks })
      ) {
        return unchanged(session);
      }

      const block = await transaction.studySessionBlock.create({
        data: { ...next, sessionId: session.id },
      });

      const saved = await transaction.studySession.update({
        data: { plannedMinutes: { increment: next.estimatedMinutes } },
        where: { id: session.id },
      });

      return { ...session, ...saved, blocks: [...session.blocks, block] };
    },
  );
}

export async function openSavedDay({ session, timeZone }: SavedReview) {
  const refilled = await persistSavedMockReview({ session, timeZone });
  return followSavedDay({ session: refilled, timeZone });
}
