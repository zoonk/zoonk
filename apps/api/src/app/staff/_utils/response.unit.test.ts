import { withApiErrorBoundary } from "@/lib/api-handler";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { describe, expect, it } from "vitest";
import { staffResponse } from "./response";

describe(staffResponse, () => {
  it("answers a staff read that failed as an internal error, reported once with its error", async () => {
    const sent = recordFailureReports();
    const failure = new Error("Database unavailable");

    const read = withApiErrorBoundary("/staff/records/count", async (_request: Request) =>
      staffResponse({ error: failure, status: "error" }),
    );

    const response = await read(new Request("http://localhost/staff/records/count"));

    expect(response.status).toBe(500);

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "GET /staff/records/count 500",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });
});
