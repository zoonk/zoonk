import "server-only";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type AskedProblem, findTopProblem } from "../problems/_utils/asked-problems";
import { listHomeCards } from "./_utils/list-home-cards";
import { type LearningWeek, countWeeklyFinishes, hasOtherLearners } from "./_utils/weekly-learners";
import { type HomeCard } from "./home-cards";

export type { LearningWeek } from "./_utils/weekly-learners";

/**
 * What the company's team reads first: what to answer next, how many lessons people finish, and
 * what else it could do.
 */
export async function getBrandHome({
  organizationId,
  timeZone,
}: { organizationId?: string; timeZone?: string } = {}): Promise<
  | BrandRefusal
  | {
      cards: HomeCard[];
      /** Nobody but the person reading has opened its lessons lately, and no visitor asked it anything. */
      isNew: boolean;
      status: "ready";
      subscribed: boolean;
      topProblem: AskedProblem | null;
      weeks: LearningWeek[];
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const { subscribed, userId } = reader;

  const counting = {
    now: await getRequestInstant(),
    organizationId: reader.organizationId,
    timeZone,
  };

  const [cards, topProblem, weeks, hasOthers] = await Promise.all([
    listHomeCards(reader),
    findTopProblem(reader.organizationId),
    countWeeklyFinishes(counting),
    hasOtherLearners({ ...counting, userId }),
  ]);

  // What a company told us its customers ask, while it set its page up, isn't anyone coming yet.
  const isNew = !hasOthers && !topProblem?.asks;

  return { cards, isNew, status: "ready", subscribed, topProblem, weeks };
}
