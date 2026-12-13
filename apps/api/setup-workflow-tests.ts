import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setupWorkflowTests, teardownWorkflowTests } from "@workflow/vitest";
import { afterAll, vi } from "vitest";

// Steps run outside a request: Next.js' request-bound helpers have nothing to act on here.
vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  io: async () => null,
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  after: vi.fn(),
}));

const dataDir = await mkdtemp(join(tmpdir(), "zoonk-workflow-test-"));

async function closeWorld() {
  try {
    await teardownWorkflowTests();
  } finally {
    await rm(dataDir, { force: true, recursive: true });
  }
}

try {
  await setupWorkflowTests({ cwd: import.meta.dirname, dataDir });
} catch (error) {
  await closeWorld();
  throw error;
}

// The local workflow queue can spend 10 seconds draining a delivery before we remove the data directory.
const CLOSE_WORLD_TIMEOUT_MS = 15_000;

afterAll(closeWorld, CLOSE_WORLD_TIMEOUT_MS);
