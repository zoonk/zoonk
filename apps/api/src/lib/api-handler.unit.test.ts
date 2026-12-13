import { PlanConflictError } from "@zoonk/core/plans/plan-conflict";
import { assertTargetDates } from "@zoonk/core/plans/target-date-range";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { unstable_rethrow } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { errors } from "./api-errors";
import { withApiErrorBoundary } from "./api-handler";
import { languageError } from "./language-errors";
import { readBody, readPathParams } from "./request-input";

vi.mock("next/navigation", () => ({ unstable_rethrow: vi.fn() }));

function post(body: string) {
  return new Request("http://localhost/v1/goals/1", { body, method: "POST" });
}

describe(withApiErrorBoundary, () => {
  beforeEach(() => {
    vi.mocked(unstable_rethrow).mockReset();
  });

  it("reports what a route threw once, under its route pattern, and answers the standard internal error", async () => {
    const sent = recordFailureReports();
    const goalId = crypto.randomUUID();
    const failure = new Error("Database unavailable");

    const wrappedHandler = withApiErrorBoundary(
      "/v1/goals/[goalId]/plan-changes",
      async (_request: Request, _context: { params: Promise<{ goalId: string }> }) => {
        throw failure;
      },
    );

    const response = await wrappedHandler(
      new Request(`http://localhost/v1/goals/${goalId}/plan-changes`, { method: "POST" }),
      { params: Promise.resolve({ goalId }) },
    );

    expect(unstable_rethrow).toHaveBeenCalledExactlyOnceWith(failure);

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "POST /v1/goals/[goalId]/plan-changes",
        operation: "API request failed",
        tags: undefined,
      },
    ]);

    expect(response.status).toBe(500);

    await expect(response.json()).resolves.toStrictEqual({
      error: { code: "INTERNAL_ERROR", message: "Internal server error" },
    });
  });

  it("reports a 5xx a route answers once, under its pattern and status, with no ids in the key", async () => {
    const sent = recordFailureReports();
    const lessonId = crypto.randomUUID();
    const runId = "wrun_01KCB6T4Q9XG1V3Y5ZB7N8M2PD";

    const starts = withApiErrorBoundary(
      "/v1/library/lessons/[lessonId]/starts",
      async (_request: Request, _context: { params: Promise<{ lessonId: string }> }) =>
        errors.internal(),
    );

    const events = withApiErrorBoundary(
      "/v1/generations/[generationId]/events",
      async (_request: Request, _context: { params: Promise<{ generationId: string }> }) =>
        errors.serviceUnavailable(),
    );

    const [started, streamed] = await Promise.all([
      starts(
        new Request(`http://localhost/v1/library/lessons/${lessonId}/starts`, { method: "POST" }),
        { params: Promise.resolve({ lessonId }) },
      ),
      events(new Request(`http://localhost/v1/generations/${runId}/events?startIndex=3`), {
        params: Promise.resolve({ generationId: runId }),
      }),
    ]);

    expect([started.status, streamed.status]).toStrictEqual([500, 503]);

    expect(sent).toStrictEqual([
      {
        error: undefined,
        key: "POST /v1/library/lessons/[lessonId]/starts 500",
        operation: "API request answered with a server error",
        tags: undefined,
      },
      {
        error: undefined,
        key: "GET /v1/generations/[generationId]/events 503",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });

  it("keys a failure by the route's pattern, however the request spelled its path", async () => {
    const sent = recordFailureReports();

    const availability = withApiErrorBoundary(
      "/v1/usernames/[username]/availability",
      async (_request: Request, _context: { params: Promise<{ username: string }> }) => {
        throw new Error("Database unavailable");
      },
    );

    await Promise.all(
      ["reviewer", "%72eviewer"].map((spelled) =>
        availability(new Request(`http://localhost/v1/usernames/${spelled}/availability`), {
          params: Promise.resolve({ username: "reviewer" }),
        }),
      ),
    );

    expect(sent.map((report) => report.key)).toStrictEqual([
      "GET /v1/usernames/[username]/availability",
      "GET /v1/usernames/[username]/availability",
    ]);
  });

  it("reports nothing for a deliberate 503 or an ordinary refusal", async () => {
    const sent = recordFailureReports();

    const wrappedHandler = withApiErrorBoundary("/v1/goals/[goalId]", async (request: Request) =>
      request.method === "POST" ? languageError("callsPaused") : errors.notFound(),
    );

    const [paused, missing] = await Promise.all([
      wrappedHandler(new Request("http://localhost/v1/mocks/1/speaking", { method: "POST" })),
      wrappedHandler(new Request("http://localhost/v1/goals/1")),
    ]);

    expect([paused.status, missing.status]).toStrictEqual([503, 404]);
    expect(sent).toStrictEqual([]);
  });

  it("rethrows Next.js control-flow errors before reporting or serializing them", async () => {
    const sent = recordFailureReports();
    const interruption = new Error("Prerender interrupted");

    vi.mocked(unstable_rethrow).mockImplementation(() => {
      throw interruption;
    });

    const wrappedHandler = withApiErrorBoundary("/v1/goals/[goalId]", async () => {
      throw interruption;
    });

    await expect(wrappedHandler()).rejects.toBe(interruption);
    expect(sent).toStrictEqual([]);
  });

  it("answers a target date past what a plan reaches as the request's: 422 for a change, 400 for a query", async () => {
    const wrappedHandler = withApiErrorBoundary("/v1/goals/[goalId]", async (_request: Request) => {
      assertTargetDates({
        targets: [{ path: ["targetDate"], targetDate: "2036-10-12" }],
        today: "2026-10-14",
      });

      return Response.json({});
    });

    const [change, query] = await Promise.all([
      wrappedHandler(new Request("http://localhost/v1/goals/1", { method: "PATCH" })),
      wrappedHandler(new Request("http://localhost/v1/courses/1/estimate?targetDate=2036-10-12")),
    ]);

    expect([change.status, query.status]).toStrictEqual([422, 400]);

    await expect(change.json()).resolves.toMatchObject({
      error: {
        code: "TARGET_DATE_OUT_OF_RANGE",
        details: [{ bound: "latest", limit: "2036-10-11", path: ["targetDate"] }],
      },
    });

    await expect(query.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR", details: [{ path: ["targetDate"] }] },
    });
  });

  it("answers a path or body its schema refuses as the request's validation error, without a report", async () => {
    const sent = recordFailureReports();

    const wrappedHandler = withApiErrorBoundary(
      "/v1/goals/[goalId]",
      async (request: Request, context: { params: Promise<unknown> }) => {
        await readPathParams(context, z.object({ goalId: uuidSchema() }));
        await readBody(request, z.object({ minutes: z.number() }));
        return Response.json({});
      },
    );

    const [path, json, body] = await Promise.all([
      wrappedHandler(post("{}"), { params: Promise.resolve({ goalId: "1" }) }),
      wrappedHandler(post("{"), { params: Promise.resolve({ goalId: crypto.randomUUID() }) }),
      wrappedHandler(post("{}"), { params: Promise.resolve({ goalId: crypto.randomUUID() }) }),
    ]);

    await expect(path.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR", details: [{ path: ["goalId"] }] },
    });

    await expect(json.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR", details: [{ message: "Invalid JSON body" }] },
    });

    await expect(body.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR", details: [{ path: ["minutes"] }] },
    });

    expect(sent).toStrictEqual([]);
  });

  it("answers a plan write other writes kept winning as a 409 to send again, not a server error", async () => {
    const sent = recordFailureReports();

    const wrappedHandler = withApiErrorBoundary("/v1/goals/[goalId]", async () => {
      throw new PlanConflictError();
    });

    const response = await wrappedHandler();

    expect(response.status).toBe(409);

    await expect(response.json()).resolves.toMatchObject({
      error: { code: "PLAN_CHANGE_CONFLICT" },
    });

    expect(sent).toStrictEqual([]);
  });

  it("keeps any other ZodError a server error", async () => {
    const wrappedHandler = withApiErrorBoundary("/v1/goals/[goalId]", async () => {
      z.object({ phases: z.array(z.string()) }).parse({ phases: "stored wrong" });
      return Response.json({});
    });

    const response = await wrappedHandler();

    expect(response.status).toBe(500);
  });
});
