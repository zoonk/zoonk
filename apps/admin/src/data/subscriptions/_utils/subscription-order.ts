import { type SQL, desc, sql, type tables } from "@zoonk/db";

export function subscriptionOrder(subscription: typeof tables.subscriptions): SQL[] {
  return [
    sql`${subscription.periodStart} DESC NULLS LAST`,
    sql`${subscription.periodEnd} DESC NULLS LAST`,
    desc(subscription.id),
  ];
}
