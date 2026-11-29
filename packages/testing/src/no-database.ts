import { expect, vi } from "vitest";

function noDatabase(): never {
  throw new Error(
    `${expect.getState().testPath ?? "This test"} reached the database, which unit tests don't have. Rename it from *.unit.test.ts to *.test.ts so it runs on the test database.`,
  );
}

/** For `*.unit.test.ts` setup files: Prisma fails at its first use instead of waiting on a database that was never made. */
export function forbidDatabase(): void {
  vi.doMock("@zoonk/db", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    prisma: new Proxy(
      {},
      { get: (_target, property) => (typeof property === "string" ? noDatabase() : undefined) },
    ),
  }));
}
