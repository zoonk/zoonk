import { explanationResponseSchema } from "@/lib/openapi/schemas/onboarding";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../../../../packages/core/src/_test-utils/mock-session";
import { GET as getExplanation } from "./route";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

// Vitest has no next-intl request. Include the selected locale in each label.
vi.mock("next-intl/server", () => ({
  getExtracted:
    async ({ locale }: { locale: string }) =>
    (message: string) =>
      `${locale} ${message}`,
}));

describe("GET /v1/goals/[goalId]/explanation", () => {
  it("includes the lesson's own suggestions as soon as a quick explanation can play", async () => {
    const [user, { lesson }] = await Promise.all([
      userFixture(),
      playableLessonFixture({ lesson: { language: "pt" }, steps: ["explanation", "check"] }),
    ]);

    mockSession(user.id);
    const goal = await goalFixture({ kind: "explain", userId: user.id });
    const plan = await planFixture({ goalId: goal.id });

    async function read() {
      const response = await getExplanation(
        new Request(`http://localhost/v1/goals/${goal.id}/explanation`),
        { params: Promise.resolve({ goalId: goal.id }) },
      );

      return explanationResponseSchema.parse(await response.json());
    }

    await expect(read()).resolves.toMatchObject({ lesson: null });

    await planItemFixture({
      kind: "lesson",
      lessonId: lesson.id,
      planId: plan.id,
      titleSnapshot: "Clouds",
    });

    const ready = await read();

    expect(ready.lesson?.tutorSuggestions).toStrictEqual([
      { id: "simpler", label: "pt Explain it more simply" },
      { id: "example", label: "pt Give me another example" },
      { id: "deeper", label: "pt Explain in more detail" },
      { id: "comparison", label: "pt Give me a comparison" },
    ]);
  });
});
