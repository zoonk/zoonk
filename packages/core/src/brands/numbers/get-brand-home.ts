import "server-only";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type ProblemSummary, findTopProblem } from "../problems/_utils/asked-problems";
import { listHomeCards } from "./_utils/list-home-cards";
import { type LearningWeek, countWeeklyFinishers } from "./_utils/weekly-learners";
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

  const now = await getRequestInstant();

  const [cards, topProblem, weeks] = await Promise.all([
    listHomeCards(reader),
    findTopProblem(reader.organizationId),
    countWeeklyFinishers({ now, organizationId: reader.organizationId, timeZone }),
  ]);

  return { cards, status: "ready", subscribed: reader.subscribed, topProblem, weeks };
}
