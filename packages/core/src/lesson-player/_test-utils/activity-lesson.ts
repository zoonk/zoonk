import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";

/** A lesson with one screen of each kind of activity. */
export function activityLessonFixture(
  templates: readonly (keyof typeof activityContentFixtures)[],
) {
  return playableLessonFixture({
    steps: templates.map((template) => ({
      content: activityContentFixtures[template],
      kind: "activity" as const,
    })),
  });
}
