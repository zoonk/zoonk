import "server-only";
import { readPathItem } from "../../plans/path/build-path";
import { isCloser } from "../../plans/path/path-item";
import { readBlockPayload } from "../../sessions/block-payload";
import { type StudyBlockStartInput } from "../../sessions/contract";
import { openStop } from "../../stops/start-stop";
import { type ChallengeStatus } from "../challenge-contract";
import { type StartChallengeResult } from "../start-challenge";
import { needsPlus } from "./challenge-plus";
import { findLastCheckpointResult } from "./checkpoint-results";
import {
  type ChallengeBlock,
  type OwnedChallenge,
  findChallengeBlock,
  isChallengeCall,
} from "./owned-challenge";

/** A fight and a language unit's closer are on a path; an older plan's weekly challenge isn't. */
export function getChallengeKey({ item }: Pick<OwnedChallenge, "item">): string | null {
  const path = readPathItem(item);
  return path && isCloser(path) ? path.key : null;
}

function isUnfinished(block: ChallengeBlock | null): block is ChallengeBlock {
  return block?.status === "active" && block.startedAt !== null;
}

/** A fight is under way from its first answer: until then its intro still offers Start. */
function isUnderWay(challenge: OwnedChallenge, block: ChallengeBlock | null): boolean {
  return (
    block !== null &&
    (isChallengeCall(challenge) || readBlockPayload(block).checkpointAnswers.length > 0)
  );
}

/**
 * What a path's challenge is now: free to start at any time, under way while its block is, and free
 * again after a fight that wasn't won.
 */
export async function loadPathChallenge(challenge: OwnedChallenge) {
  const { item } = challenge;

  const [lastResult, plusRequired, block] = await Promise.all([
    findLastCheckpointResult({ planItemId: item.id, userId: challenge.userId }),
    needsPlus(challenge),
    findChallengeBlock({ challenge }),
  ]);

  const unfinished = isUnfinished(block) ? block : null;
  const live: ChallengeStatus = isUnderWay(challenge, unfinished) ? "started" : "ready";
  const open: ChallengeStatus = plusRequired ? "plusRequired" : live;

  return {
    activeBlock: unfinished,
    lastResult,
    plusRequired,
    previewBlock: block,
    status: item.status === "done" || item.status === "testedOut" ? ("done" as const) : open,
  };
}

/** Starts a path's challenge through its stop, or goes on with it. `notToday` means it's over or gone. */
export async function startPathChallenge({
  goalId,
  input,
  stopKey,
}: {
  goalId: string;
  input: StudyBlockStartInput;
  stopKey: string;
}): Promise<StartChallengeResult> {
  const started = await openStop({
    afterWriting: input.afterWriting,
    goalId,
    stopKey,
    timeZone: input.timeZone,
  });

  switch (started.status) {
    case "opened": {
      const { opening } = started;

      return "sessionId" in opening && opening.blockId
        ? {
            destination: { blockId: opening.blockId, sessionId: opening.sessionId },
            status: "ready",
          }
        : { status: "notToday" };
    }

    case "questionsNeeded":
    case "writingNeeded":
      return { status: "questionsNeeded" };
    case "plusRequired":
    case "signUpRequired":
    case "unauthorized":
      return { status: started.status };
    case "changed":
    case "goalNotActive":
    case "lessonRefused":
    case "needsChoice":
    case "notFound":
      return { status: "notToday" };
    default:
      return started satisfies never;
  }
}
