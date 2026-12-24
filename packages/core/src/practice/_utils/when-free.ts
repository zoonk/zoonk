import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type TeamsAnswer } from "../../teams/access/teams-answer";

/** Marks and an answer each take about two seconds. After this, whoever was having one made isn't coming back. */
const LOST_SECONDS = 20;
export const LOST_MS = LOST_SECONDS * MS_PER_SECOND;

/** What a claim refuses with while the first try of the very same line is still going on. */
export const COMING = "coming";

const POLL_MS = 500;
/** Past a lost try, so whoever waits takes it over. */
const PATIENCE_SECONDS = 25;

/**
 * Claims something of a line sent again, such as after the connection dropped. While the first try goes on it
 * waits, and then finds what that one made or takes it over, so nobody is told to try once more.
 */
export async function whenFree<Data>(
  claim: () => Promise<TeamsAnswer<Data>>,
  until = Date.now() + PATIENCE_SECONDS * MS_PER_SECOND,
): Promise<TeamsAnswer<Data>> {
  const claimed = await claim();
  const isComing = claimed.status === "refused" && claimed.reason === COMING;

  if (!isComing || Date.now() > until) {
    return claimed;
  }

  await wait(POLL_MS);
  return whenFree(claim, until);
}
