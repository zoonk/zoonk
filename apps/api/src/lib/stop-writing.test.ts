import { describe, expect, it, vi } from "vitest";
import { startLessonWriting } from "./lesson-writing";
import { stopWritingSchema } from "./openapi/schemas/goal-next";
import { respondWithStopWriting } from "./stop-writing";

vi.mock("./lesson-writing", () => ({ startLessonWriting: vi.fn() }));

const LESSON_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";
const GOAL_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190c";

describe(respondWithStopWriting, () => {
  it("returns the generation run for an unwritten lesson", async () => {
    vi.mocked(startLessonWriting).mockResolvedValue({
      generationId: "lesson-run",
      status: "generating",
    });

    const response = await respondWithStopWriting({ kind: "lesson", lessonId: LESSON_ID });

    expect(response.status).toBe(202);

    expect(stopWritingSchema.parse(await response.json())).toStrictEqual({
      generationId: "lesson-run",
      kind: "lesson",
      status: "preparing",
    });
  });

  it("returns a mock wait without a generation run", async () => {
    const response = await respondWithStopWriting({ goalId: GOAL_ID, kind: "mock", paper: "main" });

    expect(response.status).toBe(202);

    expect(stopWritingSchema.parse(await response.json())).toStrictEqual({
      generationId: null,
      kind: "mock",
      status: "preparing",
    });
  });
});
