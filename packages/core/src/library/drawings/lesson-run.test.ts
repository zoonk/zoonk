import { randomUUID } from "node:crypto";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { temperatureSpec } from "../quality/_test-utils/written-lessons";
import { loadLessonRun } from "./lesson-run";

const BRIEF = {
  facts: ["Water swells as it freezes."],
  goal: "See why",
  learner: "Anyone",
  made: "drawing",
  practice: { does: "Freezes it", tool: null },
} as const;

async function briefedLesson({
  organizationId = null,
  ownerId = null,
}: { organizationId?: string | null; ownerId?: string | null } = {}) {
  const workflowRunId = randomUUID();

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    organizationId,
    ownerId,
    spec: { ...temperatureSpec(), brief: BRIEF, screens: [] },
    visibility: ownerId || organizationId ? "private" : "public",
  });

  return { lessonId: lesson.id, workflowRunId };
}

describe(loadLessonRun, () => {
  it("keeps a lesson from a learner's own pages out of what everyone shares", async () => {
    const owner = await userFixture();

    const [mine, shared, pages, goal] = await Promise.all([
      briefedLesson({ ownerId: owner.id }),
      briefedLesson(),
      sourceFixture({
        extractedText: "Ice floats because it takes more room.",
        kind: "upload",
        ownerId: owner.id,
        visibility: "private",
      }),
      goalFixture({ userId: owner.id }),
    ]);

    const plan = await planFixture({ goalId: goal.id });

    await Promise.all([
      planItemFixture({ lessonId: mine.lessonId, planId: plan.id, position: 0 }),
      planItemFixture({ lessonId: shared.lessonId, planId: plan.id, position: 1 }),
      learnerSourceFixture({ goalId: goal.id, sourceId: pages.id, userId: owner.id }),
    ]);

    await expect(loadLessonRun(mine)).resolves.toMatchObject({
      brief: { ownPictures: false },
      libraryInput: false,
      material: expect.stringContaining("Ice floats"),
    });

    const everyones = await loadLessonRun(shared);

    expect(everyones).toMatchObject({ brief: { ownPictures: true }, libraryInput: true });
    expect(everyones).not.toHaveProperty("material");
  });

  it("keeps a company's lesson for its people out of what everyone shares", async () => {
    const company = await organizationFixture();
    const lesson = await briefedLesson({ organizationId: company.id });

    await expect(loadLessonRun(lesson)).resolves.toMatchObject({
      brief: { ownPictures: false },
      libraryInput: false,
    });
  });
});
