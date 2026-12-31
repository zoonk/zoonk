import "server-only";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageRefusal } from "../profile/write-result";
import { type PageMission } from "./contract";
import { loadPageMission } from "./load-page-mission";

/** For someone without a study goal, whose Learn has no read of its own to carry it. */
export async function getPageMission(): Promise<
  OwnPageRefusal | { pageMission: PageMission | null; status: "ready" }
> {
  "use cache: private";

  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const pageMission = await loadPageMission({
    now: await getRequestInstant(),
    userId: owner.userId,
  });

  return { pageMission, status: "ready" };
}
