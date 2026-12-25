import "server-only";
import { trackedAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type SubscriptionFilter } from "@/lib/subscription";
import { type Subscription, db, foundRow, sql } from "@zoonk/db";

type SubscriptionPageReference = Pick<Subscription, "id" | "referenceId">;

async function cachedListSubscriptions(filter: SubscriptionFilter, limit: number, offset: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [pageReferences, total] = await Promise.all([
    findSubscriptionPageReferences({ filter, limit, offset }),
    countUserSubscriptions(filter),
  ]);

  const [subscriptionRows, users] = await Promise.all([
    db.query.subscriptions.findMany({ where: { id: { in: pageReferences.map(({ id }) => id) } } }),
    db.query.users.findMany({
      where: { id: { in: pageReferences.map(({ referenceId }) => referenceId) } },
    }),
  ]);

  const subscriptionsById = new Map(subscriptionRows.map((row) => [row.id, row]));
  const usersById = new Map(users.map((user) => [user.id, user]));

  const subscriptions = pageReferences.flatMap(({ id, referenceId }) => {
    const subscription = subscriptionsById.get(id);
    const user = usersById.get(referenceId);

    return subscription && user ? [{ ...subscription, user }] : [];
  });

  return { subscriptions, total };
}

export type AdminSubscription = Awaited<
  ReturnType<typeof listSubscriptions>
>["subscriptions"][number];

export async function listSubscriptions({
  filter,
  limit,
  offset,
}: {
  filter: SubscriptionFilter;
  limit: number;
  offset: number;
}) {
  return cachedListSubscriptions(filter, limit, offset);
}

/** The subscriptions table has no user relation, so users are joined in SQL for the page only. */
async function findSubscriptionPageReferences({
  filter,
  limit,
  offset,
}: {
  filter: SubscriptionFilter;
  limit: number;
  offset: number;
}) {
  const whereCondition = getSubscriptionWhereCondition(filter);

  return db
    .execute<SubscriptionPageReference>(sql`
    SELECT subscriptions.id, subscriptions.reference_id AS "referenceId"
    FROM subscriptions
    INNER JOIN users ON users.id = subscriptions.reference_id
    WHERE ${whereCondition}
    ORDER BY
      subscriptions.period_start DESC NULLS LAST,
      subscriptions.period_end DESC NULLS LAST,
      subscriptions.id DESC
    LIMIT ${limit}
    OFFSET ${offset}
  `)
    .then(({ rows }) => rows);
}

async function countUserSubscriptions(filter: SubscriptionFilter) {
  const whereCondition = getSubscriptionWhereCondition(filter);

  const { rows } = await db.execute<{ count: bigint }>(sql`
    SELECT COUNT(*) AS count
    FROM subscriptions
    INNER JOIN users ON users.id = subscriptions.reference_id
    WHERE ${whereCondition}
  `);

  return Number(foundRow(rows).count);
}

function getSubscriptionWhereCondition(filter: SubscriptionFilter) {
  return sql`${trackedAnalyticsUserSql} AND ${getSubscriptionStatusCondition(filter)}`;
}

function getSubscriptionStatusCondition(filter: SubscriptionFilter) {
  return filter === "all" ? sql`TRUE` : sql`subscriptions.status = ${filter}`;
}
