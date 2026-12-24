// oxlint-disable-next-line import/no-unassigned-import -- It has to run before Prisma loads.
import "./interpret-schemas";
import { databaseUrl } from "#database-url";
import { type SqlMiddleware } from "@prisma/orm-postgres/family-runtime";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import { attachDatabasePool } from "@vercel/functions";
import { columnTypesForClient } from "./column-types/column-types";
import { type Contract } from "./generated/contract/contract";
import contractJson from "./generated/contract/contract.json" with { type: "json" };
import enumNames from "./generated/contract/enum-names.json" with { type: "json" };
import { outsidePrerender } from "./outside-prerender";
import { createDatabasePool } from "./pool";

/** Every query of the model API is one activity, which this holds back before Prisma makes its id. */
const waitForRequest: SqlMiddleware = {
  familyId: "sql",
  intercept: {
    onActivity: async (): Promise<undefined> => {
      await outsidePrerender();
    },
  },
  name: "wait-for-request",
};

declare global {
  var zoonkDatabasePool: ReturnType<typeof createDatabasePool> | undefined;
}

function openPool() {
  const pool = createDatabasePool(databaseUrl());
  attachDatabasePool(pool);
  return pool;
}

/** Development reloads this file on each change, so its copies take one pool instead of a new one each. */
function getPool() {
  if (process.env.NODE_ENV === "production") {
    return openPool();
  }

  globalThis.zoonkDatabasePool ??= openPool();
  return globalThis.zoonkDatabasePool;
}

function createClient() {
  const client = postgres({
    contract: contractFromJson<Contract>(contractJson),
    extensions: [columnTypesForClient(enumNames)],
    middleware: [waitForRequest],
    pg: getPool(),
  });

  const transaction: typeof client.transaction = async (run, options) => {
    await outsidePrerender();
    return client.transaction(run, options);
  };

  return { ...client, transaction };
}

/**
 * Each copy of this file has its own client: a Next.js server holds more than one copy, and Prisma
 * refuses a filter or parameter that another copy of its code made.
 */
export const prisma = createClient();

/** What a query needs, so a function runs the same in a transaction or on its own. */
export type Transaction = Pick<
  typeof prisma,
  "execute" | "orm" | "query" | "raw" | "sql" | "transaction"
>;
