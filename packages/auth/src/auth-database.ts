import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { db, tables } from "@zoonk/db";
import { type BetterAuthOptions, type DBAdapter, type Where } from "better-auth";

const officialAdapter = drizzleAdapter(db, {
  provider: "pg",
  schema: {
    account: tables.accounts,
    deviceCode: tables.deviceCodes,
    invitation: tables.invitations,
    member: tables.members,
    oauthAccessToken: tables.oauthAccessTokens,
    oauthClient: tables.oauthClients,
    oauthClientAssertion: tables.oauthClientAssertions,
    oauthClientResource: tables.oauthClientResources,
    oauthConsent: tables.oauthConsents,
    oauthRefreshToken: tables.oauthRefreshTokens,
    oauthResource: tables.oauthResources,
    organization: tables.organizations,
    passkey: tables.passkeys,
    rateLimit: tables.rateLimits,
    session: tables.sessions,
    subscription: tables.subscriptions,
    user: tables.users,
    verification: tables.verifications,
  },
});

/**
 * Store subscriptions share Better Auth's subscriptions table, and its Stripe plugin finds a
 * learner's subscription by owner and status alone: a store row that still says active would
 * become the row a website checkout writes into. Its queries see only Stripe's rows, by a column
 * `stripePlugin` adds to what Better Auth knows of the table.
 */
function onlyStripe<Query extends { model: string; where?: Where[] }>(query: Query): Query {
  return query.model === "subscription"
    ? { ...query, where: [...(query.where ?? []), { field: "provider", value: "stripe" }] }
    : query;
}

/**
 * Revoking a refresh token deletes only the access tokens issued with it, so one issued before a
 * rotation would keep working after the CLI logs out or an admin revokes the login. A rotation drops
 * the replaced token's access tokens, which the CLI no longer uses. They go first, so a rotation that
 * fails costs the CLI only a refresh.
 */
async function dropReplacedAccessTokens(
  adapter: DBAdapter,
  { model, values, where }: { model: string; values?: Record<string, unknown>; where: Where[] },
) {
  if (model !== "oauthRefreshToken" || !values?.rotatedAt) {
    return;
  }

  const token = await adapter.findOne<{ id: string }>({ model, where });

  if (token) {
    await adapter.deleteMany({
      model: "oauthAccessToken",
      where: [{ field: "refreshId", value: token.id }],
    });
  }
}

/** Better Auth's own Drizzle adapter, plus the two rules above. */
export function authDatabase(options: BetterAuthOptions): DBAdapter {
  const adapter = officialAdapter(options);

  return {
    ...adapter,
    consumeOne: (query) => adapter.consumeOne(onlyStripe(query)),
    count: (query) => adapter.count(onlyStripe(query)),
    delete: (query) => adapter.delete(onlyStripe(query)),
    deleteMany: (query) => adapter.deleteMany(onlyStripe(query)),
    findMany: (query) => adapter.findMany(onlyStripe(query)),
    findOne: (query) => adapter.findOne(onlyStripe(query)),
    async incrementOne(query) {
      await dropReplacedAccessTokens(adapter, { ...query, values: query.set });
      return adapter.incrementOne(onlyStripe(query));
    },
    async update(query) {
      await dropReplacedAccessTokens(adapter, { ...query, values: query.update });
      return adapter.update(onlyStripe(query));
    },
    updateMany: (query) => adapter.updateMany(onlyStripe(query)),
  };
}
