import "server-only";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type ProblemSummary, findTopProblem } from "../problems/_utils/asked-problems";
import { listHomeCards } from "./_utils/list-home-cards";
import {
  type LearningWeek,
  countWeeklyFinishers,
  hasOtherFinishers,
} from "./_utils/weekly-learners";
import { type HomeCard } from "./home-cards";

export type { LearningWeek } from "./_utils/weekly-learners";

/**
 * What the company's team reads first: what to answer next, how many people are learning, and what
 * else it could do.
 */
export async function getBrandHome({
  organizationId,
  timeZone,
}: { organizationId?: string; timeZone?: string } = {}): Promise<
  | BrandRefusal
  | {
      cards: HomeCard[];
      /** Nobody but the person reading has learned with the company lately, or asked it anything. */
      isNew: boolean;
      status: "ready";
      subscribed: boolean;
      topProblem: ProblemSummary | null;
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
    countWeeklyFinishers(counting),
    hasOtherFinishers({ ...counting, userId }),
  ]);

  // What a company told us its customers ask, while it set its academy up, isn't anyone coming yet.
  const isNew = !hasOthers && !topProblem?.people;

  return { cards, isNew, status: "ready", subscribed, topProblem, weeks };
}
