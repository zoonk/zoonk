import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { teardownWorkflowTests as closeWorld, setupWorkflowTests } from "@workflow/vitest";
import { afterAll, beforeAll, inject, vi } from "vitest";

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

const dataDir = await mkdtemp(join(inject("workflowTestRoot"), "world-"));

try {
  await setupWorkflowTests({ cwd: import.meta.dirname, dataDir });
} catch (error) {
  await closeWorld();
  throw error;
}

// Otherwise a file's first test pays for this load out of its own limit, which a loaded machine can
// spend whole. In a hook, the file's own mocks are already in place, so the steps still get them.
const LOAD_WORKFLOWS_TIMEOUT_MS = 120_000;

beforeAll(async () => {
  await import(
    /* @vite-ignore */ pathToFileURL(join(import.meta.dirname, ".workflow-vitest/combined.mjs"))
      .href
  );
}, LOAD_WORKFLOWS_TIMEOUT_MS);

// The local workflow queue can spend 10 seconds draining a delivery before we remove the data directory.
const CLOSE_WORLD_TIMEOUT_MS = 15_000;

afterAll(closeWorld, CLOSE_WORLD_TIMEOUT_MS);
