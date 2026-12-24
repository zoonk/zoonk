import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type UserSort } from "@/lib/user-sort";
import { findUserActiveSubscription } from "@zoonk/core/subscriptions/find-user-active-subscription";
import { getUserSearchWhere } from "@zoonk/core/users/user-search";
import { type Filter, type Subscription, asc, db, desc, matching, tables } from "@zoonk/db";

async function cachedListUsers(limit: number, offset: number, sort: UserSort, search?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = getSignedUpUserWhere({ search });

  const [users, total] = await Promise.all([
    sort === "brain-power"
      ? findUsersByBrainPower({ limit, offset, where })
      : db.query.users.findMany({
          limit,
          offset,
          orderBy: newestFirst,
          where,
          with: { progress: true },
        }),
    db.$count(tables.users, matching.users(where)),
  ]);

  const userIds = users.map((user) => user.id);

  const subscriptions =
    userIds.length > 0
      ? await db.query.subscriptions.findMany({ where: { referenceId: { in: [...userIds] } } })
      : [];

  const subscriptionsByUserId = groupSubscriptionsByUser({ subscriptions });

  const usersWithPlan = users.map((user) => addUserPlan({ subscriptionsByUserId, user }));

  return { total, users: usersWithPlan };
}

export async function listUsers(params: {
  limit: number;
  offset: number;
  search?: string;
  sort: UserSort;
}) {
  return cachedListUsers(params.limit, params.offset, params.sort, params.search);
}

function getSignedUpUserWhere({ search }: { search?: string }) {
  return {
    ...(search && getUserSearchWhere({ search })),
    isAnonymous: false,
  } satisfies Filter<"users">;
}

function newestFirst(user: typeof tables.users) {
  return [desc(user.createdAt), asc(user.id)];
}

/**
 * Postgres sorts a missing progress row above every number, so a plain descending order would open
 * the list with the users who never earned any. They follow the ranked ones here, newest first.
 */
async function findUsersByBrainPower({
  limit,
  offset,
  where,
}: {
  limit: number;
  offset: number;
  where: ReturnType<typeof getSignedUpUserWhere>;
}) {
  const ranked = { ...where, progress: true } satisfies Filter<"users">;

  const rankedUsers = await db.query.users.findMany({
    limit,
    offset,
    // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
    orderBy: { progress: { totalBrainPower: "desc" }, createdAt: "desc", id: "asc" },
    where: ranked,
    with: { progress: true },
  });

  if (rankedUsers.length === limit) {
    return rankedUsers;
  }

  const rankedTotal = await db.$count(tables.users, matching.users(ranked));

  const unrankedUsers = await db.query.users.findMany({
    limit: limit - rankedUsers.length,
    offset: Math.max(0, offset - rankedTotal),
    orderBy: newestFirst,
    where: { ...where, progress: false },
    with: { progress: true },
  });

  return [...rankedUsers, ...unrankedUsers];
}

function addUserPlan<TUser extends { id: string }>({
  subscriptionsByUserId,
  user,
}: {
  subscriptionsByUserId: Map<string, Subscription[]>;
  user: TUser;
}) {
  return {
    ...user,
    plan: findUserActiveSubscription(subscriptionsByUserId.get(user.id) ?? [])?.plan ?? "free",
  };
}

function groupSubscriptionsByUser({ subscriptions }: { subscriptions: Subscription[] }) {
  const subscriptionsByUserId = new Map<string, Subscription[]>();

  for (const subscription of subscriptions) {
    const userSubscriptions = subscriptionsByUserId.get(subscription.referenceId) ?? [];
    subscriptionsByUserId.set(subscription.referenceId, [...userSubscriptions, subscription]);
  }

  return subscriptionsByUserId;
}
