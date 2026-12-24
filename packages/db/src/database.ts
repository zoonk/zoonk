import { databaseUrl } from "#database-url";
import { type SqlMiddleware } from "@prisma/orm-postgres/family-runtime";
import { attachDatabasePool } from "@vercel/functions";
import { columnTypesForClient } from "./column-types/column-types";
import { type Contract } from "./generated/contract/contract";
import contractJson from "./generated/contract/contract.json" with { type: "json" };
import enumNames from "./generated/contract/enum-names.json" with { type: "json" };
import { outsidePrerender } from "./outside-prerender";
import { createDatabasePool } from "./pool";
import { contractFromJson, postgres } from "./shared-prisma";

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

function openPool() {
  const pool = createDatabasePool(databaseUrl());
  attachDatabasePool(pool);
  return pool;
}

function createClient() {
  const client = postgres({
    contract: contractFromJson<Contract>(contractJson),
    extensions: [columnTypesForClient(enumNames)],
    middleware: [waitForRequest],
    pg: openPool(),
    // Two trips before a new server's first query, to log a warning. A release checks the schema itself, and stops.
    verifyContractSignature: false,
  });

  const transaction: typeof client.transaction = async (run, options) => {
    await outsidePrerender();
    return client.transaction(run, options);
  };

  return { ...client, transaction };
}

declare global {
  var zoonkPrisma: ReturnType<typeof createClient> | undefined;
}

/**
 * A server holds several copies of this file, and development reloads it. They all use the first one's
 * client, so a server has one pool of connections and reads the contract once.
 */
globalThis.zoonkPrisma ??= createClient();

export const prisma = globalThis.zoonkPrisma;

/** What a query needs, so a function runs the same in a transaction or on its own. */
export type Transaction = Pick<
  typeof prisma,
  "execute" | "orm" | "query" | "raw" | "sql" | "transaction"
>;
