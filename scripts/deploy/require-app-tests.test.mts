import { afterEach, describe, expect, it, vi } from "vitest";

type Job = [name: string, conclusion: string | null];

const passed: Job[] = [
  ["ios", "success"],
  ["ios-tests / build", "success"],
  ["ios-tests / test (oldest iOS)", "success"],
  ["ios-tests / test (newest iOS)", "success"],
];

/** Newest run first, as GitHub lists them. */
function submitAfter(runs: Job[][]) {
  vi.resetModules();
  vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
  vi.stubEnv("GITHUB_REF_NAME", "v2.18.0");
  vi.stubEnv("GITHUB_SHA", "abc");
  vi.stubEnv("GH_TOKEN", "test-github-token");
  vi.spyOn(process.stdout, "write").mockReturnValue(true);

  vi.stubGlobal("fetch", (url: URL) => {
    const run = /runs\/(?<id>\d+)\/jobs/u.exec(url.pathname)?.groups?.id;

    return Promise.resolve(
      Response.json(
        run === undefined
          ? { workflow_runs: runs.map((_, id) => ({ id })) }
          : { jobs: runs[Number(run)]?.map(([name, conclusion]) => ({ conclusion, name })) },
      ),
    );
  });

  return import("./require-app-tests.mts");
}

describe("an iPhone app's submission", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("goes on once its tests passed, past a later run that had nothing to build", async () => {
    await expect(submitAfter([[["ios-tests", "skipped"]], passed])).resolves.toBeDefined();
  });

  it.each<[string, Job[][], RegExp]>([
    ["never ran", [[["android", "success"]]], /never ran/u],
    ["are waiting for the app to build", [passed.slice(0, 2)], /still running/u],
    [
      "are running",
      [[...passed.slice(0, 3), ["ios-tests / test (newest iOS)", null]]],
      /still running/u,
    ],
    [
      "failed after passing once",
      [[...passed.slice(0, 3), ["ios-tests / test (newest iOS)", "failure"]], passed],
      /failed/u,
    ],
  ])("is refused when its tests %s", async (_, runs, reason) => {
    await expect(submitAfter(runs)).rejects.toThrow(reason);
  });
});
