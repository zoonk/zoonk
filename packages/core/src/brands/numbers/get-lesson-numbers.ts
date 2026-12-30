import "server-only";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type LessonNumbers, countLessonNumbers } from "./_utils/lesson-numbers";

export type { LessonNumbers } from "./_utils/lesson-numbers";

/** What a company's numbers cover unless someone asks for another period. */
export const NUMBERS_DAYS = 30;

/** How far visitors get in each lesson of the company's page. A company that doesn't pay reads it too. */
export async function getLessonNumbers({
  days = NUMBERS_DAYS,
  organizationId,
}: { days?: number; organizationId?: string } = {}): Promise<
  BrandRefusal | { lessons: LessonNumbers[]; status: "ready" }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const lessons = await countLessonNumbers({
    days,
    now: await getRequestInstant(),
    organizationId: reader.organizationId,
  });

  return { lessons, status: "ready" };
}
