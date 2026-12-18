import { prisma } from "@zoonk/db";
import { stepVariantFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { listFieldChallengeTargets } from "./field-challenge-targets";

describe(listFieldChallengeTargets, () => {
  it("lists each lesson's challenge in order, until its version for the field exists", async () => {
    const [first, second] = await Promise.all([
      playableLessonFixture({ steps: ["explanation", "challenge"] }),
      playableLessonFixture({ steps: ["challenge"] }),
    ]);

    await stepVariantFixture({
      content: {},
      key: "nursing",
      kind: "field",
      stepId: second.steps[0]?.id ?? "",
    });

    const targets = await listFieldChallengeTargets({
      field: "nursing",
      lessonIds: [first.lesson.id, second.lesson.id],
    });

    expect(targets).toStrictEqual([
      { field: "nursing", ownerId: null, stepId: first.steps[1]?.id },
    ]);
  });

  it("skips a challenge whose reservations ran out", async () => {
    const { lesson, steps } = await playableLessonFixture({ steps: ["challenge"] });

    await prisma.stepVariantGeneration.create({
      data: {
        claimedRunIds: Array.from({ length: 8 }, (_, index) => `run-${index}`),
        key: "nursing",
        kind: "field",
        stepId: steps[0]?.id ?? "",
      },
    });

    await expect(
      listFieldChallengeTargets({ field: "nursing", lessonIds: [lesson.id] }),
    ).resolves.toStrictEqual([]);
  });
});
