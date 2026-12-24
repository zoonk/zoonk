import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type UserSort } from "@/lib/user-sort";
import { findUserActiveSubscription } from "@zoonk/core/subscriptions/find-user-active-subscription";
import { getUserSearchWhere } from "@zoonk/core/users/user-search";
import { type Subscription, countRows, prisma } from "@zoonk/db";

const cachedListUsers = cacheAdminData(
  async (limit: number, offset: number, sort: UserSort, search?: string) => {
    const matching = signedUpUsers({ search });

    const [users, total] = await Promise.all([
      sort === "brain-power"
        ? findUsersByBrainPower({ limit, matching, offset })
        : matching
            .orderBy([(user) => user.createdAt.desc(), (user) => user.id.asc()])
            .offset(offset)
            .limit(limit)
            .include("progress")
            .all(),
      countRows(matching),
    ]);

    const userIds = users.map((user) => user.id);

    const subscriptions =
      userIds.length > 0
        ? await prisma.orm.public.Subscription.where((row) => row.referenceId.in(userIds)).all()
        : [];

    const subscriptionsByUserId = groupSubscriptionsByUser({ subscriptions });

    const usersWithPlan = users.map((user) => addUserPlan({ subscriptionsByUserId, user }));

    return { total, users: usersWithPlan };
  },
);

export async function listUsers(params: {
  limit: number;
  offset: number;
  search?: string;
  sort: UserSort;
}) {
  return cachedListUsers(params.limit, params.offset, params.sort, params.search);
}

function signedUpUsers({ search }: { search?: string }) {
  const matchesSearch = getUserSearchWhere({ search });

  return prisma.orm.public.User.where({ isAnonymous: false }).with(
    (users) => matchesSearch && users.where(matchesSearch),
  );
}

/**
 * Postgres sorts a missing progress row above every number, so a plain descending order would open
 * the list with the users who never earned any. They follow the ranked ones here, newest first.
 */
async function findUsersByBrainPower({
  limit,
  matching,
  offset,
}: {
  limit: number;
  matching: ReturnType<typeof signedUpUsers>;
  offset: number;
}) {
  const ranked = matching.where((user) => user.progress.some());

  const rankedUsers = await ranked
    .orderBy([
      (user) => user.progress.totalBrainPower.desc(),
      (user) => user.createdAt.desc(),
      (user) => user.id.asc(),
    ])
    .offset(offset)
    .limit(limit)
    .include("progress")
    .all();

  if (rankedUsers.length === limit) {
    return rankedUsers;
  }

  const rankedTotal = await countRows(ranked);

  const unrankedUsers = await matching
    .where((user) => user.progress.none())
    .orderBy([(user) => user.createdAt.desc(), (user) => user.id.asc()])
    .offset(Math.max(0, offset - rankedTotal))
    .limit(limit - rankedUsers.length)
    .include("progress")
    .all();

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
