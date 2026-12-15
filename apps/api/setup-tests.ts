// `attachDatabasePool` copies pg's `connect` when `@zoonk/db` loads, so the counter patches pg first,
// or a query waiting for a connection counts toward whoever released it.
import "@zoonk/testing/statement-counter";
import { allowOneConnectionPerTransaction } from "@zoonk/testing/one-connection-per-transaction";
import { skipAfterTimeout } from "@zoonk/testing/skip-after-timeout";
import { installTestClock } from "@zoonk/testing/test-clock";
import { afterAll, beforeAll, beforeEach, vi } from "vitest";
import { boundaries, resetBoundaries } from "./mocks/boundaries";
import { resetWorkflowMockState } from "./mocks/workflow";
import { resetWorkflowApiMock } from "./mocks/workflow-api";
import { resetWorkflowRuntimeMock } from "./mocks/workflow-runtime";
import { type earlyChapterWorkflow as earlyWorkflow } from "./src/workflows/courses/steps/save-early-chapter";

vi.mock("server-only");

vi.mock("./src/workflows/courses/steps/save-early-chapter", async (original) => {
  const { earlyChapterWorkflow } = await original<{ earlyChapterWorkflow: typeof earlyWorkflow }>();
  return { earlyChapterWorkflow, saveEarlyChapter: earlyChapterWorkflow };
});

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  // Outside a request, Next.js' `io()` resolves at once, as it does here.
  io: async () => null,
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}));

// Tests run outside a request, where Next.js' `after` throws.
vi.mock("next/server", async (importOriginal) => {
  const testBoundaries = await import("./mocks/boundaries");
  return { ...(await importOriginal<object>()), ...testBoundaries.nextServer };
});

Object.entries(boundaries).forEach(([path, mocks]) => {
  vi.doMock(path, async (importOriginal) => ({ ...(await importOriginal<object>()), ...mocks }));
});

skipAfterTimeout();
allowOneConnectionPerTransaction();
installTestClock();

// Test files share workers: each starts as a fresh one would, and leaves no fake clock, stubbed
// global or spy behind for the next.
beforeAll(() => {
  resetBoundaries();
});

beforeEach(() => {
  vi.clearAllMocks();
  resetWorkflowMockState();
  resetWorkflowApiMock();
  resetWorkflowRuntimeMock();
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
