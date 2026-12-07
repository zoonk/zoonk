import { describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { RunExpiredError } from "workflow/errors";
import { GET as getResearch } from "./route";

const RESEARCH_ID = "wrun_research";

/** Past storage retention, Workflow still reports how the run ended but its result is gone. */
function expiredResearch() {
  const returnValue = Promise.reject(new RunExpiredError("Run expired", RESEARCH_ID, "completed"));
  returnValue.catch(() => null);

  vi.mocked(getRun).mockReturnValue({
    exists: Promise.resolve(true),
    returnValue,
    runId: RESEARCH_ID,
    status: Promise.resolve("completed"),
  } as unknown as ReturnType<typeof getRun>);
}

describe("GET /v1/research/{researchId}", () => {
  it("answers a completed research whose result expired with no result", async () => {
    expiredResearch();

    const response = await getResearch(new Request(`http://localhost/v1/research/${RESEARCH_ID}`), {
      params: Promise.resolve({ researchId: RESEARCH_ID }),
    });

    expect(response.status).toBe(200);

    await expect(response.json()).resolves.toStrictEqual({
      id: RESEARCH_ID,
      result: null,
      status: "completed",
    });
  });
});
