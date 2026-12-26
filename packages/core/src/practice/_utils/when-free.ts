import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type TeamsAnswer } from "../../teams/access/teams-answer";

/** Marks and an answer each take about two seconds. After this, whoever was having one made isn't coming back. */
const LOST_SECONDS = 20;
export const LOST_MS = LOST_SECONDS * MS_PER_SECOND;

export const COMING = "coming";

const POLL_MS = 500;
const PATIENCE_SECONDS = 25;

/**
 * Claims something of a line sent again, such as after the connection dropped. While the first try goes on it
 * waits, and then finds what that one made or takes it over.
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
