import "server-only";
import { db } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { TEAMS_PLAN } from "../../teams/money/_utils/teams-plan";
import { listGone, listOwnerless } from "../../teams/people/_utils/owners";
import { COMPANY_PLAN } from "./_utils/company-plan";

/** A checkout left open can be paid for a day. */
const LATE_CHECKOUT_MS = 2 * MS_PER_DAY;

/**
 * Every company with a plan, by card or by contract, every one that ever went to Stripe, a checkout we never
 * heard of included, and every one nobody owns. Whoever lost their page is here only until their plan ended and its
 * last bill went out.
 */
export async function listBilledCompanies(): Promise<string[]> {
  const [running, ownerless, gone] = await Promise.all([
    db.query.subscriptions.findMany({
      columns: { referenceId: true },
      where: { endedAt: { isNull: true }, plan: { in: [COMPANY_PLAN.name, TEAMS_PLAN.name] } },
    }),
    listOwnerless(db),
    listGone(db),
  ]);

  const companies = await db.query.organizations.findMany({
    columns: { id: true },
    where: {
      OR: [
        {
          id: {
            in: [
              ...running.map((plan) => plan.referenceId),
              ...gone.map(({ organizationId }) => organizationId),
              ...ownerless.flatMap(({ closedAt, organizationId }) =>
                closedAt ? [] : organizationId,
              ),
            ],
          },
        },
        { brandPeriods: { billedAt: { isNull: true } } },
        {
          OR: [
            { brandSite: true },
            { kind: "teams" },
            { hiddenFrom: { createdAt: { gt: new Date(Date.now() - LATE_CHECKOUT_MS) } } },
          ],
          stripeCustomerId: { isNotNull: true },
        },
      ],
    },
  });

  return companies.map(({ id }) => id);
}
