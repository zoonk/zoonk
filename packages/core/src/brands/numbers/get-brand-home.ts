import "server-only";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type ProblemSummary, findTopProblem } from "../problems/_utils/asked-problems";
import { type LearningWeek, countWeeklyFinishers } from "./_utils/weekly-learners";

export type { LearningWeek } from "./_utils/weekly-learners";

/** What the company's team reads first: what to answer next, and how many people are learning. */
export async function getBrandHome({
  organizationId,
  timeZone,
}: { organizationId?: string; timeZone?: string } = {}): Promise<
  | BrandRefusal
  | {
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

  const [topProblem, weeks] = await Promise.all([
    findTopProblem(reader.organizationId),
    countWeeklyFinishers({ now, organizationId: reader.organizationId, timeZone }),
  ]);

  return { status: "ready", subscribed: reader.subscribed, topProblem, weeks };
}
