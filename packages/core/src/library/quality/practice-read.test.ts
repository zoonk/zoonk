import { readPracticeScreens } from "@zoonk/ai/tasks/quality/read-practice-screens";
import { writtenPracticeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { writtenTemperatureLesson } from "./_test-utils/written-lessons";
import { readLessonPractice } from "./practice-read";

const { template, ...plants } = writtenPracticeFixtures.plants;
const screen = { content: JSON.stringify(plants), kind: "activity" as const, template };
const lesson = { ...writtenTemperatureLesson(), screens: [screen] };

type Verdicts = Awaited<ReturnType<typeof readPracticeScreens>>["data"]["screens"];

function mockReader(screens: Verdicts) {
  vi.mocked(readPracticeScreens).mockResolvedValueOnce({
    data: { screens },
    provenance: {},
  } as never);
}

/** The plants to water are the second and the third: A waters, B waits. */
const RIGHT = ["B", "A", "A", "B"].map((letter, index) => ({
  missing: null,
  picked: [letter],
  screen: index + 1,
}));

describe(readLessonPractice, () => {
  it("sends the fixer each screen its reader couldn't answer alone, and no clear one", async () => {
    mockReader(RIGHT);

    await expect(
      readLessonPractice({ context: { language: "en" }, lesson }),
    ).resolves.toStrictEqual([]);

    mockReader(
      RIGHT.map((verdict) => {
        if (verdict.screen === 1) {
          return { ...verdict, picked: ["A"] };
        }

        return verdict.screen === 3 ? { ...verdict, missing: "Which ivy?" } : verdict;
      }),
    );

    await expect(
      readLessonPractice({ context: { language: "en" }, lesson }),
    ).resolves.toStrictEqual([
      expect.objectContaining({ problem: expect.stringContaining("fern"), screen: 0 }),
      expect.objectContaining({ problem: expect.stringContaining("Which ivy?"), screen: 0 }),
    ]);
  });
});
