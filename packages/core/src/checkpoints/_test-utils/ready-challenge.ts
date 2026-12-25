import { getChallenge } from "../get-challenge";

export async function readyChallenge(planItemId: string) {
  const result = await getChallenge({ planItemId });

  if (result.status !== "ready") {
    throw new Error(`Expected the challenge, got ${result.status}`);
  }

  return result.challenge;
}
