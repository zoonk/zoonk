import "server-only";
import { type StudySessionBlock } from "@zoonk/db";
import { after } from "next/server";
import { type AnalyticsEvent } from "../../analytics/events";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { type CheckpointOutcome } from "../../checkpoints/_utils/checkpoint-outcome";
import { type BlockPayload } from "../block-payload";
import { getHyperdriveLevel, scoreAnswers } from "../brain-power";
import { trackCapsulesOpened } from "./capsule-events";
import { type SessionAnswer, loadSessionAnswers } from "./session-answers";
import { type QuestionBlockSettlement } from "./settle-question-block";
import { type StudySessionRow } from "./study-session-access";

type SessionRef = Pick<StudySessionRow, "goalId" | "id" | "userId">;

/** Server-side outcomes prevent ad blockers from hiding them; defer delivery until after the response. */
function trackSessionEvent({ event, session }: { event: AnalyticsEvent; session: SessionRef }) {
  after(() =>
    trackLearnerEvents({ events: [event], goalId: session.goalId, userId: session.userId }),
  );
}

/** Call once after the block is marked done. */
export function trackBlockCompleted({
  block,
  seconds,
  session,
}: {
  block: Pick<StudySessionBlock, "kind" | "position">;
  seconds: number;
  session: SessionRef;
}): void {
  trackSessionEvent({
    event: {
      name: "Block Completed",
      properties: {
        block_kind: block.kind,
        position: block.position,
        seconds,
        session_id: session.id,
      },
    },
    session,
  });
}

function trackCheckpointCompleted({
  checkpoint,
  session,
}: {
  checkpoint: CheckpointOutcome | null;
  session: SessionRef;
}): void {
  if (!checkpoint) {
    return;
  }

  if (checkpoint.weeklyActivity === "trickster") {
    trackSessionEvent({
      event: {
        name: "Weekly Trickster Finished",
        properties: {
          correct: checkpoint.correct,
          passed: checkpoint.passed,
          questions: checkpoint.total,
        },
      },
      session,
    });

    return;
  }

  trackSessionEvent({
    event:
      checkpoint.kind === "weekly"
        ? {
            name: "Big Challenge Finished",
            properties: { correct: checkpoint.correct, questions: checkpoint.total },
          }
        : {
            name: "Boss Finished",
            properties: {
              boss: checkpoint.kind === "finalBoss" ? "final" : "phase",
              passed: checkpoint.passed,
            },
          },
    session,
  });
}

function trackHyperdriveReached({
  answers,
  attemptId,
  session,
}: {
  answers: readonly SessionAnswer[];
  attemptId: string;
  session: SessionRef;
}): void {
  const multiplier = getHyperdriveLevel(scoreAnswers({ answers }).streak);

  const previous = getHyperdriveLevel(
    scoreAnswers({ answers: answers.filter((answer) => answer.id !== attemptId) }).streak,
  );

  if (multiplier >= 2 && multiplier > previous) {
    trackSessionEvent({
      event: { name: "Hyperdrive Reached", properties: { multiplier } },
      session,
    });
  }
}

export async function loadAnsweredSession({
  session,
  attemptId,
  created,
}: {
  session: StudySessionRow;
  attemptId: string;
  created: boolean;
}) {
  const answers = await loadSessionAnswers({
    blocks: session.blocks,
    sessionId: session.id,
    userId: session.userId,
  });

  if (created) {
    trackHyperdriveReached({ answers, attemptId, session });
  }

  return answers;
}

export function trackQuestionBlockCompleted({
  block,
  payload,
  session,
  settlement,
}: {
  block: StudySessionBlock;
  payload: BlockPayload;
  session: StudySessionRow;
  settlement: QuestionBlockSettlement;
}): void {
  trackBlockCompleted({ block, seconds: settlement.seconds, session });

  trackCheckpointCompleted({
    checkpoint: payload.checkpoint?.mock ? null : settlement.checkpoint,
    session,
  });

  if (block.kind === "review") {
    trackCapsulesOpened({ answers: settlement.answers, payload, session });
  }
}
