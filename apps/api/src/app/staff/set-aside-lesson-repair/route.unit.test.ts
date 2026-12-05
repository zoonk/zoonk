import { lessonContentWorkflow } from "@/workflows/lessons/lesson-content-workflow";
import { repairSetAsideLesson } from "@zoonk/core/staff/repair-set-aside-lesson";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { POST as repair } from "./route";

vi.mock("@zoonk/core/staff/repair-set-aside-lesson", () => ({ repairSetAsideLesson: vi.fn() }));
vi.mock("@/workflows/lessons/lesson-content-workflow", () => ({ lessonContentWorkflow: vi.fn() }));

const LESSON_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";
const FOUND = { heldBackDrafts: [], setAsideAt: new Date("2026-11-30T16:14:10.757Z") };

function call(apply: boolean) {
  return repair(
    new Request("http://localhost/staff/set-aside-lesson-repair", {
      body: JSON.stringify({ apply, lessonId: LESSON_ID }),
      headers: { "content-type": "application/json" },
      method: "POST",
    }),
  );
}

describe("POST /staff/set-aside-lesson-repair", () => {
  beforeEach(() => {
    vi.mocked(repairSetAsideLesson).mockResolvedValue({ ...FOUND, status: "preview" });
  });

  it("starts the lesson's writing run only once the repair is applied", async () => {
    await expect(call(false)).resolves.toMatchObject({ status: 200 });
    expect(start).not.toHaveBeenCalled();

    vi.mocked(repairSetAsideLesson).mockResolvedValue({ ...FOUND, status: "applied" });

    await expect(call(true)).resolves.toMatchObject({ status: 200 });
    expect(repairSetAsideLesson).toHaveBeenLastCalledWith({ apply: true, lessonId: LESSON_ID });

    expect(start).toHaveBeenCalledExactlyOnceWith(
      lessonContentWorkflow,
      [{ lessonId: LESSON_ID }],
      { experimental_hook: { token: `lesson-content:${LESSON_ID}` } },
    );
  });

  it.each([
    [{ status: "unauthorized" as const }, 401],
    [{ status: "missingScope" as const }, 403],
    [{ status: "forbidden" as const }, 403],
    [{ status: "notFound" as const }, 404],
  ])("answers %o with HTTP %i and starts nothing", async (result, status) => {
    vi.mocked(repairSetAsideLesson).mockResolvedValue(result);

    await expect(call(true)).resolves.toMatchObject({ status });
    expect(start).not.toHaveBeenCalled();
  });
});
