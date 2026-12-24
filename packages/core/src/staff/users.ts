import { isActiveSubscription } from "@zoonk/auth/active-subscription";
import { type TransactionClient, type User, or } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { getUserSearchWhere } from "../users/user-search";
import { staffFindUserSchema, staffSearchUsersSchema } from "./input";
import { staffRead, staffTransaction } from "./read";

function userFacts(user: User) {
  return {
    banExpires: user.banExpires?.toISOString() ?? null,
    banReason: user.banReason,
    banned: user.banned,
    createdAt: user.createdAt.toISOString(),
    email: user.email,
    id: user.id,
    isAnonymous: user.isAnonymous,
    name: user.name,
    role: user.role,
    username: user.username,
  };
}

async function usersWithPlans({ client, users }: { client: TransactionClient; users: User[] }) {
  if (users.length === 0) {
    return [];
  }

  const subscriptions = await client.orm.public.Subscription.where((row) =>
    row.referenceId.in(users.map((user) => user.id)),
  )
    .where(isActiveSubscription(new Date()))
    .orderBy((row) => row.id.desc())
    .all();

  return users.map((user) => ({
    ...userFacts(user),
    effectivePlan:
      subscriptions.find((subscription) => subscription.referenceId === user.id)?.plan ?? "free",
  }));
}

export function findStaffUser(input: unknown) {
  return staffRead({
    call: { model: "User", verb: "users.find" },
    input,
    run: async ({ query }) => {
      const normalized = query.toLowerCase();
      const id = uuidSchema().safeParse(query);

      const user = await staffTransaction(async (client) => {
        const found = await client.orm.public.User.where((row) =>
          or(
            row.email.eq(normalized),
            row.username.eq(normalized),
            ...(id.success ? [row.id.eq(id.data)] : []),
          ),
        ).first();

        const [facts] = await usersWithPlans({ client, users: found ? [found] : [] });
        return facts ?? null;
      });

      return { data: { user }, rows: user === null ? 0 : 1 };
    },
    schema: staffFindUserSchema,
  });
}

export function searchStaffUsers(input: unknown) {
  return staffRead({
    call: { model: "User", verb: "users.search" },
    input,
    run: async ({ query, limit }) => {
      const users = await staffTransaction(async (client) => {
        const matching = getUserSearchWhere({ search: query });

        const found = await client.orm.public.User.with(
          (everyone) => matching && everyone.where(matching),
        )
          .orderBy((row) => row.id.asc())
          .limit(limit)
          .all();

        return usersWithPlans({ client, users: found });
      });

      return { data: { users }, rows: users.length };
    },
    schema: staffSearchUsersSchema,
  });
}
