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

function createClient() {
  const pool = createDatabasePool(databaseUrl());
  attachDatabasePool(pool);

  const client = postgres({
    contract: contractFromJson<Contract>(contractJson),
    extensions: [columnTypesForClient(enumNames)],
    middleware: [waitForRequest],
    pg: pool,
  });

  const transaction: typeof client.transaction = async (run, options) => {
    await outsidePrerender();
    return client.transaction(run, options);
  };

  return { ...client, transaction };
}

declare global {
  /** Not `prisma`: a file that forgot to import it would compile and fail when it runs. */
  var zoonkPrismaClient: ReturnType<typeof createClient> | undefined;
}

/** Next bundles this file more than once into a server, and each client holds the whole contract. */
globalThis.zoonkPrismaClient ??= createClient();
export const prisma = globalThis.zoonkPrismaClient;

/** What a query needs, so a function runs the same in a transaction or on its own. */
export type Transaction = Pick<
  typeof prisma,
  "execute" | "orm" | "query" | "raw" | "sql" | "transaction"
>;
