import "server-only";
import { prisma } from "@zoonk/db";
import { readAiPrice } from "./_utils/ai-price";
import { NEW_LESSON_MICROS } from "./_utils/bill-amounts";
import { placeHolds } from "./holds";

export type CompanyWork =
  | { holdId: string; status: "held" }
  /** The limit is full: the work waits for a higher limit or the next month. */
  | { status: "full" }
  /** The company has no plan, or this deployment has no price. */
  | { status: "unpaid" };

/**
 * For work a company starts or causes, with no learner behind it: keeping its lessons current,
 * drawing what its edits need. The caller must have authorized the company's own operation. `id`
 * names the piece of work, so a retry gets the same hold. It starts only while the bill has room
 * for a new lesson, so whatever the owners were told about the limit holds for this work too.
 */
export async function holdCompanyWork({
  costMicros,
  id,
  lessonId,
  organizationId,
}: {
  /** What the work is expected to cost us. */
  costMicros: number;
  id: string;
  lessonId?: string;
  organizationId: string;
}): Promise<CompanyWork> {
  const price = readAiPrice();

  if (price === null) {
    return { status: "unpaid" };
  }

  const placed = await prisma.$transaction((tx) =>
    placeHolds(tx, {
      asks: [{ id, micros: Math.ceil(costMicros * price), work: "system" }],
      lessonId,
      now: new Date(),
      organizationId,
      roomMicros: Number(NEW_LESSON_MICROS),
    }),
  );

  const [holdId] = placed.status === "held" ? placed.ids : [];

  if (holdId) {
    return { holdId, status: "held" };
  }

  return { status: placed.status === "full" ? "full" : "unpaid" };
}

/**
 * For company work that also runs before a company pays and can't repeat without end: a page's one
 * writing per language, one ticket file a day. A full limit leaves it to Zoonk, as before paying.
 */
export async function holdBoundedCompanyWork(
  input: Parameters<typeof holdCompanyWork>[0],
): Promise<string | null> {
  const work = await holdCompanyWork(input);
  return work.status === "held" ? work.holdId : null;
}
