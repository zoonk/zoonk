import { weeklyRecapResponseSchema } from "@/lib/openapi/schemas/milestones";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockAccountSession } from "../../../../../../../packages/core/src/_test-utils/mock-session";
import { GET as getRecap } from "./route";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

describe("GET /v1/me/weekly-recap", () => {
  it("serializes the week's studied days as the learner's local dates", async () => {
    const user = await userFixture();
    mockAccountSession({ user });

    await dailyProgressFixtureMany([
      {
        date: new Date("2026-10-12T00:00:00Z"),
        lessonsCompleted: 1,
        timeSpentSeconds: 60,
        userId: user.id,
      },
    ]);

    const response = await getRecap(
      new Request("http://localhost/v1/me/weekly-recap?weekStart=2026-10-12"),
    );

    expect(response.status).toBe(200);

    const body = weeklyRecapResponseSchema.parse(await response.json());

    expect(body.days).toHaveLength(7);
    expect(body.days[0]).toMatchObject({ date: "2026-10-12", minutes: 1, studied: true });
    expect(body.days.slice(1).some((day) => day.studied)).toBe(false);
    expect(body.week.daysStudied).toStrictEqual(["2026-10-12"]);
  });
});
