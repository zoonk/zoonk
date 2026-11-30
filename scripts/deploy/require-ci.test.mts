import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const directory = await mkdtemp(join(tmpdir(), "zoonk-require-ci-test-"));
const envFile = join(directory, "env");

type Run = { conclusion: string | null; event: string; status: string };

function listRuns(runs: Run[]) {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      Response.json({
        workflow_runs: runs.map((run, index) => ({ ...run, head_branch: "main", id: index })),
      }),
    ),
  );
}

describe("Release CI requirement", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
    vi.stubEnv("GITHUB_ENV", envFile);
    vi.stubEnv("GH_TOKEN", "test-github-token");
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    await writeFile(envFile, "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await rm(directory, { recursive: true });
  });

  it("starts at once when main passed the commit, while the tag's own run is still deciding", async () => {
    listRuns([
      { conclusion: null, event: "push", status: "in_progress" },
      { conclusion: "success", event: "push", status: "completed" },
    ]);

    await expect(import("./require-ci.mts")).resolves.toBeDefined();
  });

  it("stops when a newer run of the commit failed after an older one passed", async () => {
    listRuns([
      { conclusion: "failure", event: "workflow_dispatch", status: "completed" },
      { conclusion: "success", event: "push", status: "completed" },
    ]);

    await expect(import("./require-ci.mts")).rejects.toThrow("failed CI (run 0)");
  });

  it("ignores runs a pull request started", async () => {
    listRuns([
      { conclusion: "failure", event: "pull_request", status: "completed" },
      { conclusion: "success", event: "push", status: "completed" },
    ]);

    await expect(import("./require-ci.mts")).resolves.toBeDefined();
  });
});
