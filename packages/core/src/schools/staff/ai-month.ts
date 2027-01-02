import "server-only";
import { db, matching, sum, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { logWarning } from "@zoonk/utils/logger";
import { ADMIN_URL } from "@zoonk/utils/url";
import { readContracts } from "../../contracts/read-contracts";
import { takeTry } from "../access/daily-tries";
import { findPriceTable } from "../billing/get-prices";
import { SCHOOLS_TEAM } from "../plans/ask-to-talk";
import { getPaidUsd } from "./paid-usd";

/** The part of what a school pays that its AI may cost before our team looks at it. */
const TOLD_FROM_SHARE = 0.2;
const MONTH = "YYYY-MM".length;
/** Longer than any month, so one is told of once. */
const TOLD_FOR_DAYS = 32;

function toMonth(now: Date): { from: Date; to: Date } {
  const startOf = (month: number) => new Date(Date.UTC(now.getUTCFullYear(), month, 1));
  return { from: startOf(now.getUTCMonth()), to: startOf(now.getUTCMonth() + 1) };
}

/** Who each of these plans is for, and what it pays. */
async function readPaid({ now, planIds }: { now: Date; planIds: readonly string[] }) {
  const plans = await db.query.subscriptions.findMany({
    columns: { id: true, plan: true, provider: true, referenceId: true, seats: true },
    where: { id: { in: [...planIds] } },
  });

  const signerIds = [...new Set(plans.map(({ referenceId }) => referenceId))];

  const [contracts, signers] = await Promise.all([
    readContracts({ now, organizationIds: signerIds, product: "schools" }),
    db.query.schools.findMany({
      columns: { id: true, name: true, place: true },
      where: { id: { in: signerIds } },
    }),
  ]);

  const isAnyByCard = plans.some(({ provider }) => provider === "stripe");
  const prices = isAnyByCard ? await findPriceTable() : null;

  return new Map(
    plans.flatMap((plan) => {
      const signer = signers.find(({ id }) => id === plan.referenceId);
      const contract = contracts.find(({ subscriptionId }) => subscriptionId === plan.id) ?? null;

      return signer
        ? [
            [
              plan.id,
              {
                paidUsd: getPaidUsd({ place: signer.place, plan: { ...plan, contract }, prices }),
                signer,
              },
            ],
          ]
        : [];
    }),
  );
}

/** This month, beside what the school pays for it. `planId` is null for one with no plan of its own. */
export async function readAiMonth({
  now,
  planId,
  schoolIds,
}: {
  now: Date;
  planId: string | null;
  schoolIds: readonly string[];
}): Promise<{ costUsd: number; isHigh: boolean; paidUsd: number | null }> {
  const { from, to } = toMonth(now);

  const [row] = await db
    .select({ usd: sum(tables.schoolAiDays.costUsd).mapWith(Number) })
    .from(tables.schoolAiDays)
    .where(
      matching.schoolAiDays({ day: { gte: from, lt: to }, organizationId: { in: [...schoolIds] } }),
    );

  const costUsd = row?.usd ?? 0;

  const paidUsd = planId
    ? ((await readPaid({ now, planIds: [planId] })).get(planId)?.paidUsd ?? null)
    : null;

  return { costUsd, isHigh: paidUsd !== null && costUsd > paidUsd * TOLD_FROM_SHARE, paidUsd };
}

const showUsd = (usd: number) => `$${usd.toFixed(2)}`;

/**
 * Our team hears once a month of each plan whose AI costs more than a share of what it pays. It's only for us: the
 * school goes on as it was. Run just after midnight, so on the 1st it looks at the month that ended.
 */
export async function tellCostlySchools(now: Date): Promise<void> {
  const { from, to } = toMonth(new Date(now.getTime() - MS_PER_DAY));

  const spent = await db
    .select({
      planId: tables.schoolAiDays.planId,
      usd: sum(tables.schoolAiDays.costUsd).mapWith(Number),
    })
    .from(tables.schoolAiDays)
    .where(matching.schoolAiDays({ day: { gte: from, lt: to }, payer: "contract" }))
    .groupBy(tables.schoolAiDays.planId);

  const plans = await readPaid({ now, planIds: spent.map(({ planId }) => planId) });
  const month = toIsoDay(from).slice(0, MONTH);

  for (const { planId, usd: sumUsd } of spent) {
    const usd = sumUsd ?? 0;
    const { paidUsd = null, signer } = plans.get(planId) ?? {};

    const isTold =
      signer &&
      paidUsd !== null &&
      usd > paidUsd * TOLD_FROM_SHARE &&
      // oxlint-disable-next-line no-await-in-loop -- A few at most.
      (await takeTry({
        key: `school-ai-costly:${planId}:${month}`,
        lastsMs: TOLD_FOR_DAYS * MS_PER_DAY,
        limit: 1,
      }));

    if (isTold) {
      // oxlint-disable-next-line no-await-in-loop -- See above.
      const { error } = await sendEmail({
        subject: `Schools: AI for ${signer.name} cost ${showUsd(usd)} of the ${showUsd(paidUsd)} it pays`,
        textBody: [
          `That's ${month} so far. Nothing changes for the school.`,
          "",
          new URL(`/schools/${signer.id}?tab=use`, ADMIN_URL).toString(),
        ].join("\n"),
        to: SCHOOLS_TEAM,
      });

      if (error) {
        logWarning("Failed to email the team about what a school's AI costs", { error, planId });
      }
    }
  }
}
