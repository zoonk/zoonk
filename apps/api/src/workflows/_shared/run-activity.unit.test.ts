import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { getWorld } from "workflow/runtime";
import { mockLastRunEvent, resetWorkflowRuntimeMock } from "../../../mocks/workflow-runtime";
import { isRunActive, readClientRunStatus, settleRunActivity } from "./run-activity";

function fakeRun(status: string, cancel = vi.fn(() => Promise.resolve())) {
  vi.mocked(getRun).mockReturnValue({
    cancel,
    exists: Promise.resolve(true),
    status: Promise.resolve(status),
  } as unknown as ReturnType<typeof getRun>);

  return cancel;
}

function serverStartedAgo(ms: number) {
  vi.spyOn(process, "uptime").mockReturnValue(ms / 1000);
}

describe("run activity", () => {
  beforeEach(() => {
    fakeRun("running");

    mockLastRunEvent("run-1", {
      createdAt: new Date(Date.now() - 5 * MS_PER_MINUTE),
      eventType: "step_started",
    });
  });

  afterEach(() => {
    resetWorkflowRuntimeMock();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(["pending", "running"])(
    "observes a %s run with recent progress as alive",
    async (status) => {
      fakeRun(status);

      await expect(settleRunActivity("run-1")).resolves.toBe("alive");
    },
  );

  it.each(["completed"])("observes a %s run as ended", async (status) => {
    fakeRun(status);

    await expect(settleRunActivity("run-1")).resolves.toBe("ended");
  });

  it("observes a confirmed missing run as ended", async () => {
    vi.mocked(getRun).mockReset();

    await expect(settleRunActivity("run-1")).resolves.toBe("ended");
  });

  it("observes a lookup error as unknown, a warning its caller recovers from rather than a report", async () => {
    const sent = recordFailureReports();
    const warning = vi.spyOn(console, "warn");

    vi.mocked(getRun).mockImplementationOnce(() => {
      throw new Error("Workflow storage unavailable");
    });

    await expect(settleRunActivity("run-1")).resolves.toBe("unknown");
    expect(sent).toStrictEqual([]);
    expect(warning).toHaveBeenCalledOnce();
  });

  it("observes a run as unknown when its events cannot be read", async () => {
    vi.mocked(getWorld).mockRejectedValueOnce(new Error("Workflow events unavailable"));

    await expect(settleRunActivity("run-1")).resolves.toBe("unknown");
  });

  it("passes on the error to a caller that reads the run's state itself", async () => {
    const error = new Error("Workflow storage unavailable");

    vi.mocked(getRun).mockImplementationOnce(() => {
      throw error;
    });

    await expect(isRunActive("run-1")).rejects.toBe(error);
  });

  it("cancels a run quiet for more than 30 minutes before observing it as ended", async () => {
    const cancel = fakeRun("running");

    mockLastRunEvent("run-1", {
      createdAt: new Date(Date.now() - 31 * MS_PER_MINUTE),
      eventType: "step_started",
    });

    await expect(settleRunActivity("run-1")).resolves.toBe("ended");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("observes a stalled run it couldn't cancel as unknown", async () => {
    fakeRun(
      "running",
      vi.fn(() => Promise.reject(new Error("Workflow storage unavailable"))),
    );

    mockLastRunEvent("run-1", {
      createdAt: new Date(Date.now() - 31 * MS_PER_MINUTE),
      eventType: "step_started",
    });

    await expect(settleRunActivity("run-1")).resolves.toBe("unknown");
  });

  it("allows the scheduled resume time before counting quiet time", async () => {
    mockLastRunEvent("run-1", {
      createdAt: new Date(Date.now() - 31 * MS_PER_MINUTE),
      eventData: { resumeAt: new Date(Date.now() + MS_PER_MINUTE) },
      eventType: "wait_created",
    });

    await expect(settleRunActivity("run-1")).resolves.toBe("alive");
  });

  it("allows a step's scheduled retry before counting quiet time", async () => {
    mockLastRunEvent("run-1", {
      createdAt: new Date(Date.now() - 31 * MS_PER_MINUTE),
      eventData: { retryAfter: new Date(Date.now() + 14 * MS_PER_MINUTE) },
      eventType: "step_retrying",
    });

    await expect(readClientRunStatus("run-1")).resolves.toBe("running");
  });

  it("waits the whole stall time outside a dev server", async () => {
    vi.stubEnv("NODE_ENV", "production");
    serverStartedAgo(MS_PER_MINUTE);

    await expect(isRunActive("run-1")).resolves.toBe(true);
    await expect(readClientRunStatus("run-1")).resolves.toBe("running");
  });
});
