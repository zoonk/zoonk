import { readFile } from "node:fs/promises";
import { runLearnerProgram } from "@zoonk/core/library/activities/programs/run-learner-program";
import { type FailureReport, registerFailureReporter } from "@zoonk/utils/logger";
import { after } from "next/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { POST as postCodeRun } from "./route";
import type * as NextServer from "next/server";

vi.mock("@zoonk/core/library/activities/programs/run-learner-program", () => ({
  runLearnerProgram: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof NextServer>()),
  after: vi.fn(),
}));

const requestId = "afff9e26-a25b-4dba-adb3-18673729ab25";

const result = {
  error: null,
  errorOutput: "",
  output: "hello\n",
  runId: "ec8eedd5-7adf-48aa-b686-ed38e40340b5",
  stop: "done",
} as const;

function request(input: { code?: string; language?: string } = {}) {
  return new Request("https://api.example.test/v1/code-runs", {
    body: JSON.stringify({ code: "hello", language: "java", requestId, ...input }),
    method: "POST",
  });
}

describe("POST /v1/code-runs", () => {
  it("returns the same SSE frames the players decode", async () => {
    vi.mocked(runLearnerProgram).mockResolvedValueOnce({
      run: (phase) => {
        phase("starting");
        phase("compiling");
        phase("running");
        return Promise.resolve(result);
      },
      status: "start",
    });

    const response = await postCodeRun(request());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    const fixture = await readFile(
      new URL(
        "../../../../../../packages/core/src/library/activities/programs/code-run-events.json",
        import.meta.url,
      ),
      "utf8",
    );

    const expected: unknown = JSON.parse(fixture);

    await expect(response.text()).resolves.toBe(expected);
  });

  it("keeps the run going after the learner's connection drops", async () => {
    const { promise: running, resolve } = Promise.withResolvers<typeof result>();
    vi.mocked(runLearnerProgram).mockResolvedValueOnce({ run: () => running, status: "start" });

    const response = await postCodeRun(request());
    await response.body?.cancel();
    resolve(result);

    expect(after).toHaveBeenCalledOnce();
    await expect(vi.mocked(after).mock.calls[0]?.[0]).resolves.toBe(result);
  });

  it("reports a run that fails after the response once, from the task that outlives it", async () => {
    const sent: FailureReport[] = [];
    const failure = new Error("Sandbox unavailable");

    vi.stubEnv("NODE_ENV", "production");
    const logged = vi.spyOn(console, "error").mockImplementation(() => null);
    registerFailureReporter((report) => sent.push(report));

    onTestFinished(() => {
      globalThis.zoonkFailureReporter = undefined;
      vi.unstubAllEnvs();
      logged.mockRestore();
    });

    vi.mocked(runLearnerProgram).mockResolvedValueOnce({
      run: () => Promise.reject(failure),
      status: "start",
    });

    const response = await postCodeRun(request());

    await expect(response.text()).rejects.toBe(failure);

    await vi.mocked(after).mock.lastCall?.[0];

    expect(sent).toStrictEqual([
      { error: failure, key: undefined, operation: "Learner program run failed", tags: undefined },
    ]);
  });

  it("streams a replay as a sole result frame", async () => {
    vi.mocked(runLearnerProgram).mockResolvedValueOnce({ result, status: "replay" });
    const response = await postCodeRun(request());

    await expect(response.text()).resolves.toBe(
      `event: result\ndata: ${JSON.stringify(result)}\n\n`,
    );
  });

  it.each([
    { code: "UNAUTHORIZED", decision: { status: "unauthorized" }, status: 401 },
    { code: "ALREADY_RUNNING", decision: { status: "alreadyRunning" }, status: 409 },
    { code: "SIGN_UP_REQUIRED", decision: { status: "signUpRequired" }, status: 403 },
    { code: "SLOW_DOWN", decision: { retryAfterSeconds: 5, status: "slowDown" }, status: 429 },
  ] as const)(
    "returns $status with $code before opening a stream",
    async ({ code, decision, status }) => {
      vi.mocked(runLearnerProgram).mockResolvedValueOnce(decision);
      const response = await postCodeRun(request());

      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toMatchObject({ error: { code } });
    },
  );

  it.each([
    ["free", "codeRun", 429],
    ["guest", "codeRun", 403],
  ] as const)("returns the %s learner's %s limit with %i", async (tier, resource, status) => {
    const limit = { limit: 300, period: "day", resource, tier } as const;
    vi.mocked(runLearnerProgram).mockResolvedValueOnce({ limit, status: "limitReached" });
    const response = await postCodeRun(request());

    expect(response.status).toBe(status);

    await expect(response.json()).resolves.toMatchObject({
      error: { code: "USAGE_LIMIT_REACHED", details: { limit } },
    });
  });

  it.each(["javascript"])("refuses %s before admission", async (language) => {
    const response = await postCodeRun(request({ language }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    expect(runLearnerProgram).not.toHaveBeenCalled();
  });

  it("refuses a program over the size limit with its own code", async () => {
    const response = await postCodeRun(request({ code: "é".repeat(32_769) }));

    expect(response.status).toBe(400);

    await expect(response.json()).resolves.toMatchObject({
      error: { code: "CODE_TOO_LONG", details: { maxBytes: 65_536 } },
    });

    expect(runLearnerProgram).not.toHaveBeenCalled();
  });
});
