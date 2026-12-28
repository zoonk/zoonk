import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type UserSort } from "@/lib/user-sort";
import { findCurrentPlans } from "@zoonk/core/subscriptions/find-current-plans";
import { getUserSearchWhere } from "@zoonk/core/users/user-search";
import { type Filter, asc, db, desc, matching, tables } from "@zoonk/db";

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

  const plans = await findCurrentPlans(
    db,
    users.map((user) => user.id),
  );

  return { total, users: users.map((user) => ({ ...user, plan: plans.get(user.id) ?? "free" })) };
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
    storeReviewer: false,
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
