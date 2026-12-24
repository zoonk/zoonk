// `attachDatabasePool` copies pg's `connect` when `@zoonk/db` loads, so the counter patches pg first,
// or a query waiting for a connection counts toward whoever released it.
import "@zoonk/testing/statement-counter";
import { allowOneConnectionPerTransaction } from "@zoonk/testing/one-connection-per-transaction";
import { skipAfterTimeout } from "@zoonk/testing/skip-after-timeout";
import { afterAll, beforeEach, vi } from "vitest";
import { boundaries, resetBoundaries } from "./src/_test-utils/test-boundaries";

// Shared workers keep their pools between files; label connections before the first one opens.
process.env.PGAPPNAME = `zoonk-core-test:${process.pid}:${process.env.VITEST_POOL_ID ?? "main"}`;

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () =>
  import("./src/_test-utils/test-boundaries").then((testBoundaries) => testBoundaries.nextCache),
);

vi.mock("next/server", () =>
  import("./src/_test-utils/test-boundaries").then((testBoundaries) => testBoundaries.nextServer),
);

vi.mock("next/headers", () =>
  import("./src/_test-utils/test-boundaries").then((testBoundaries) => testBoundaries.nextHeaders),
);

vi.mock("./src/users/get-session", () =>
  import("./src/_test-utils/test-boundaries").then((testBoundaries) => testBoundaries.session),
);

vi.mock("./src/progress/get-request-date-context", () =>
  import("./src/_test-utils/test-boundaries").then((testBoundaries) => testBoundaries.dateContext),
);

vi.mock("./src/analytics/server", () =>
  import("./src/_test-utils/test-boundaries").then((testBoundaries) => testBoundaries.analytics),
);

// The permission and leak tests run every capability, the ones a file keeps to itself too.
vi.mock("./src/teams/access/define-teams-capability", async (importOriginal) => {
  const { recordDefines } = await import("./src/teams/_test-utils/record-capabilities");
  return recordDefines(await importOriginal());
});

Object.entries(boundaries).forEach(([path, mocks]) => {
  vi.doMock(path, async (importOriginal) => ({ ...(await importOriginal<object>()), ...mocks }));
});

skipAfterTimeout();
allowOneConnectionPerTransaction();

// A test's mocks and spies end with it, so each test starts from the boundaries' defaults.
beforeEach(async () => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  await resetBoundaries();
});

// Test files share workers, so restore their globals between files.
afterAll(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
