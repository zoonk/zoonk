import "server-only";
import { type StudyBlockStartInput } from "../sessions/contract";
import { needsPlus } from "./_utils/challenge-plus";
import { findOwnedChallenge } from "./_utils/owned-challenge";
import { getChallengeKey, startPathChallenge } from "./_utils/path-challenge";
import { type ChallengeDestination } from "./challenge-contract";

export type StartChallengeResult =
  | { destination: ChallengeDestination; status: "ready" }
  | { status: "notToday" }
  | { status: "signUpRequired" }
  | { status: "blockFinished" | "notFound" | "plusRequired" | "questionsNeeded" | "unauthorized" };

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

  const stopKey = getChallengeKey(owned.challenge);

  if (!stopKey) {
    return { status: "notFound" };
  }

  if (await needsPlus(owned.challenge)) {
    return { status: "plusRequired" };
  }

  return startPathChallenge({ goalId: goal.id, input, stopKey });
}
