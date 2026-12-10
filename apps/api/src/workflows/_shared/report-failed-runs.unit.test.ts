import { flush } from "@sentry/nextjs";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type RunFailedHookParams, registerLifecycleHooks } from "workflow/api";
import { registerFailedRunReports } from "./report-failed-runs";

vi.mock("@sentry/nextjs", () => ({ flush: vi.fn() }));

const WORKFLOW_NAME = "workflow//./src/workflows/research/research-workflow//researchWorkflow";

function failedRun(cause: unknown): RunFailedHookParams {
  const error = Object.assign(new Error("Workflow run failed"), { cause, errorCode: "USER_ERROR" });

  return {
    error: error as RunFailedHookParams["error"],
    run: { runId: "wrun_failed" } as RunFailedHookParams["run"],
    workflowName: WORKFLOW_NAME,
  };
}

function revived(name: string, message: string): Error {
  return Object.assign(new Error(message), { name });
}

function registerReports() {
  registerFailedRunReports();

  const onRunFailed = vi.mocked(registerLifecycleHooks).mock.lastCall?.[0].onRunFailed;

  if (!onRunFailed) {
    throw new Error("Nothing was registered for failed runs.");
  }

  return onRunFailed;
}

describe(registerFailedRunReports, () => {
  beforeEach(() => {
    vi.mocked(flush).mockResolvedValue(true);
  });

  it("reports the error that ended a run under its workflow, with the run to search by, before the handler returns", async () => {
    const sent = recordFailureReports();
    const cause = new Error('Step "extractBlueprintStep" failed after 3 retries: Gateway timeout');

    await registerReports()(failedRun(cause));

    expect(sent).toStrictEqual([
      {
        error: cause,
        key: "researchWorkflow",
        operation: "Workflow run failed",
        tags: { "workflow.error_code": "USER_ERROR", "workflow.run_id": "wrun_failed" },
      },
    ]);

    expect(flush).toHaveBeenCalledOnce();
  });

  it("reports the run's own failure when nothing was thrown in it, such as a replay that timed out", async () => {
    const sent = recordFailureReports();
    const params = failedRun(null);

    await registerReports()(params);

    expect(sent).toMatchObject([{ error: params.error }]);
  });

  it("reports a run that failed after telling its readers so: the learner got nothing", async () => {
    const sent = recordFailureReports();
    const cause = revived("StreamedRunFailureError", "Another writer never finished the questions");

    await registerReports()(failedRun(cause));

    expect(sent).toMatchObject([{ error: cause, key: "researchWorkflow" }]);
  });

  it("doesn't report a run that ended as failed for an expected reason", async () => {
    const sent = recordFailureReports();

    await registerReports()(
      failedRun(revived("ExpectedRunFailureError", "The question's goal no longer exists")),
    );

    expect(sent).toStrictEqual([]);
  });

  it("reports each failed run once, however many times the app registers the reports", () => {
    const unregister = vi.fn();
    vi.mocked(registerLifecycleHooks).mockReturnValue(unregister);

    registerFailedRunReports();
    registerFailedRunReports();

    expect(registerLifecycleHooks).toHaveBeenCalledTimes(2);
    expect(unregister).toHaveBeenCalledOnce();
  });
});
