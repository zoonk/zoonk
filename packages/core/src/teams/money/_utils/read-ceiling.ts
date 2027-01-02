import "server-only";
import { type TransactionClient, desc } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { z } from "zod";
import { toMonthCents } from "../../../brands/billing/_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "../../../brands/billing/_utils/bill-terms";
import { listHeld } from "../../../brands/billing/_utils/held";
import { getCeilingState } from "../../../brands/billing/_utils/note-bill";
import { sumOtherMonths } from "./ai-ceiling";

const cents = z.int().nonnegative();

export const ceilingSchema = z.object({
  ceilingCents: cents,
  currency: z.string(),
  state: z.enum(["near", "reached"]).nullable(),
  /** The day of its first bill. Null once that day passed and nothing was paid. */
  until: z.date().nullable(),
  usedCents: cents,
});

export type ShownCeiling = z.output<typeof ceilingSchema>;

export async function readShownCeiling(
  db: TransactionClient,
  {
    now,
    organizationId,
    terms: known = readBillTerms(db, organizationId),
  }: {
    now: Date;
    organizationId: string;
    /** For whoever reads them anyway. */
    terms?: Promise<BillTerms>;
  },
): Promise<ShownCeiling | null> {
  const [terms, held, months] = await Promise.all([
    known,
    listHeld(db, [organizationId]),
    db.query.brandPeriods.findMany({
      limit: 2,
      orderBy: (row) => [desc(row.startsAt), desc(row.id)],
      where: { organizationId },
    }),
  ]);

  const [period, earlier] = months;
  const { ceiling } = terms;

  if (!ceiling || !period || period.closedAt) {
    return null;
  }

  return {
    // Others of the same opener may have used it all.
    ceilingCents: Math.max(0, toMonthCents(ceiling.micros, period)),
    currency: period.currency ?? DEFAULT_CURRENCY,
    state: getCeilingState({ held, period, terms }),
    until: earlier || period.endsAt <= now ? null : period.endsAt,
    usedCents: toMonthCents(sumOtherMonths(ceiling, period) + period.settledMicros, period),
  };
}
