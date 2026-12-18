import { challengeCaseFixture } from "@zoonk/testing/fixtures/challenge-contents";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { stepVariantFixture } from "@zoonk/testing/fixtures/library-steps";
import { describe, expect, it } from "vitest";
import {
  setupPlayableLesson,
  stepOfKind,
} from "../../lesson-player/_test-utils/playable-lesson-setup";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";

async function setupLearner(field: string | null) {
  const setup = await setupPlayableLesson({ steps: ["explanation", "challenge"] });

  const goal = await goalFixture({
    details: field ? { field, purpose: "work", role: "Nurse" } : {},
    userId: setup.user.id,
  });

  const plan = await planFixture({ goalId: goal.id });
  await planItemFixture({ lessonId: setup.lesson.id, planId: plan.id });

  return setup;
}

function contentOf(steps: PlayableLibraryStep[], kind: string): unknown {
  const step = stepOfKind(steps, kind);
  return "content" in step ? step.content : null;
}

async function readServed(lessonId: string) {
  const result = await getPlayableLibraryLesson({ lessonId });
  return result?.status === "ready" ? result.lesson.steps : [];
}

describe("personal versions of shared lessons", () => {
  it("serves the chapter challenge set in the learner's field, and the shared one to others", async () => {
    const { lesson, steps } = await setupLearner("nursing");
    const challenge = stepOfKind(steps, "challenge");

    const nursingCase = {
      ...challengeCaseFixture(),
      title: "Is the ward's infection rate really up?",
    };

    await stepVariantFixture({
      content: nursingCase,
      key: "nursing",
      kind: "field",
      stepId: challenge.id,
    });

    const served = await readServed(lesson.id);

    expect(contentOf(served, "challenge")).toMatchObject({ title: nursingCase.title });

    expect(contentOf(served, "explanation")).toStrictEqual(
      stepOfKind(steps, "explanation").content,
    );
  });
});
