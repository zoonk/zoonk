import "server-only";
import { type StudyBlockStartInput } from "../sessions/contract";
import { type StartStudyBlockResult } from "../sessions/start-study-block";
import { needsPlus } from "./_utils/challenge-plus";
import { findOwnedChallenge } from "./_utils/owned-challenge";
import { isPathChallenge, startPathChallenge } from "./_utils/path-challenge";
import { type ChallengeDestination } from "./challenge-contract";

export type StartChallengeResult =
  | { destination: ChallengeDestination; status: "ready" }
  | { status: "notToday" }
  | Exclude<StartStudyBlockResult, { status: "ready" | "lessonRefused" }>;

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

  const { goal } = owned.challenge;

  if (goal.status !== "active") {
    return { status: "notToday" };
  }

  if (!isPathChallenge(owned.challenge)) {
    return { status: "notFound" };
  }

  if (await needsPlus(owned.challenge)) {
    return { status: "plusRequired" };
  }

  return startPathChallenge({ challenge: owned.challenge, input });
}
