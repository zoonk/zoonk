import "server-only";
import { prisma } from "@zoonk/db";
import { readAiPrice } from "./_utils/ai-price";
import { placeHolds } from "./holds";

/**
 * For work a company asked for or approved, with no learner behind it: writing a page's answer,
 * keeping its lessons current. The caller must have authorized the company's own operation. `id`
 * names the piece of work, so a retry gets the same hold. Null means the company doesn't pay, for
 * want of a subscription or of room under its limit.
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
}): Promise<string | null> {
  const price = readAiPrice();

  const held =
    price === null
      ? null
      : await prisma.$transaction((tx) =>
          placeHolds(tx, {
            asks: [{ id, micros: Math.ceil(costMicros * price), work: "system" }],
            lessonId,
            now: new Date(),
            organizationId,
          }),
        );

  return held?.ids[0] ?? null;
}
