import "server-only";
import { type WritingNeedsChoice } from "../exams/essays/writing-contract";
import { startMock } from "../exams/mocks/start-mock";
import { readBlockPayload } from "../sessions/block-payload";
import { type StudyBlockStartInput } from "../sessions/contract";
import { ensureStudySession } from "../sessions/ensure-study-session";
import { type StartStudyBlockResult, startStudyBlock } from "../sessions/start-study-block";
import { needsPlus } from "./_utils/challenge-plus";
import { findOwnedChallenge } from "./_utils/owned-challenge";
import { isOnPath, isPathChallenge, startPathChallenge } from "./_utils/path-challenge";
import { admitWeeklyRematch, findLatestWeeklyBlock } from "./_utils/weekly-rematch";
import { type ChallengeDestination } from "./challenge-contract";

/** On questionsNeeded, request question generation before starting again; plusRequired requires upgrading. */
export type StartChallengeResult =
  | WritingNeedsChoice
  | { destination: ChallengeDestination; status: "ready" }
  | Extract<StartStudyBlockResult, { status: "earlierFirst" }>
  | { status: "notToday" }
  | { status: "signUpRequired" }
  | { status: "preparing" }
  | { status: "blockFinished" | "notFound" | "plusRequired" | "questionsNeeded" | "unauthorized" };

type StartedBlock = { id: string; isMock: boolean; sessionId: string };

async function startBlock({
  block,
  input,
}: {
  block: StartedBlock;
  input: StudyBlockStartInput;
}): Promise<Exclude<StartChallengeResult, { status: "ready" }> | { status: "ready" }> {
  if (block.isMock) {
    const started = await startMock({ blockId: block.id, input });

    if (started.status === "expired") {
      throw new Error(`Mock block ${block.id} didn't start again after its time ran out.`);
    }

    if (started.status === "needsChoice") {
      return started;
    }

    if (started.status === "ready") {
      return { status: "ready" };
    }

    return { status: started.status === "finished" ? "blockFinished" : started.status };
  }

  const start = await startStudyBlock({ blockId: block.id, input, sessionId: block.sessionId });
  return start.status === "lessonRefused" ? { status: "notFound" } : start;
}

/**
 * Starts or resumes a challenge. On a path it has no day: it starts while its stop is open, or once
 * its phase's lessons are done, and a fight that wasn't won can be fought again right away. A plan
 * still laid out on dates starts it in today's session and refuses one outside it.
 */
export async function startChallenge({
  input,
  planItemId,
}: {
  input: StudyBlockStartInput;
  planItemId: string;
}): Promise<StartChallengeResult> {
  const owned = await findOwnedChallenge({ planItemId, timeZone: input.timeZone });

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, item, timeZone, today, userId } = owned.challenge;

  if (goal.status !== "active") {
    return { status: "notToday" };
  }

  if (isOnPath(owned.challenge) && !isPathChallenge(owned.challenge)) {
    return { status: "notFound" };
  }

  if (await needsPlus(owned.challenge)) {
    return { status: "plusRequired" };
  }

  if (isOnPath(owned.challenge)) {
    return startPathChallenge({ challenge: owned.challenge, input });
  }

  const session = await ensureStudySession({ goal, localDate: today, timeZone, userId });

  const saved = findLatestWeeklyBlock(session, item.id);

  const block =
    saved?.status === "completed" &&
    readBlockPayload(saved).checkpoint?.weeklyActivity === "trickster"
      ? ((await admitWeeklyRematch(owned.challenge, session)) ?? saved)
      : saved;

  if (!block) {
    return { status: "notToday" };
  }

  const payload = readBlockPayload(block);

  const started = await startBlock({
    block: { id: block.id, isMock: Boolean(payload.checkpoint?.mock), sessionId: session.id },
    input,
  });

  if (started.status !== "ready") {
    return started;
  }

  return {
    destination: {
      blockId: block.id,
      kind: payload.checkpoint?.mock ? "mock" : "checkpoint",
      sessionId: session.id,
    },
    status: "ready",
  };
}
