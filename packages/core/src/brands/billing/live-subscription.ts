import "server-only";
import { type Subscription, db } from "@zoonk/db";
import { COMPANY_PLAN } from "./_utils/company-plan";

/**
 * The plan by card a company can still manage, one whose payment is overdue included. Of two paid at once the first
 * stays, and we cancel the other.
 */
export function findLiveSubscription(organizationId: string): Promise<Subscription | null> {
  return db.query.subscriptions
    .findFirst({
      orderBy: { id: "asc" },
      where: {
        endedAt: { isNull: true },
        plan: COMPANY_PLAN.name,
        provider: "stripe",
        referenceId: organizationId,
        status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
      },
    })
    .then((row) => row ?? null);
}
