import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickInPlacement } from "../_test-utils/shown-choice";
import { findCourseWeightsLookup, recordCourseWeights } from "../goals/course-weights-research";
import { lowGuessTapItems } from "../learner/_test-utils/placement-tap-items";
import { takeTestOut } from "../learner/_test-utils/test-out";
import { holdBackLessonDraft } from "../library/generation/hold-back-lesson";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import * as refresh from "./refresh-goal-path";

const NOW = new Date("2020-09-28T12:00:00Z");

async function setup(examBlueprintId?: string) {
  const [user, library] = await Promise.all([
    userFixture(),
    planLibraryFixture({
      skills: [
        { area: "Math", lessons: 6 },
        { area: "Science", lessons: 6 },
      ],
    }),
  ]);

  const { goal } = await unplannedGoalFixture({
    details: {
      answered: ["purpose", "target", "level", "targetDate", "buddy", "placement", "schedule"],
      institution: "Test university",
      placementDeclined: true,
      targetCourse: "Medicine",
    },
    examBlueprintId,
    kind: examBlueprintId ? "exam" : "learn",
    settings: { startDate: "2020-09-28" },
    targetDate: new Date("2020-10-08"),
    timezone: "UTC",
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);
  const read = () => prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();
  return { goal, library, read, user };
}

describe("saved input writers", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("saves course-weight reconciliation before research returns", async () => {
    const citation = { passage: "Weights", sourceId: "notice" };

    const blueprint = await examBlueprintFixture({
      structure: {
        formats: [],
        mock: null,
        rules: [],
        subjects: ["Math", "Science"].map((name) => ({
          citation,
          group: null,
          name,
          questions: 10,
          shortName: null,
          topics: [],
          weight: null,
        })),
      },
    });

    const { goal, read } = await setup(blueprint.id);
    const before = await read();
    const lookup = await findCourseWeightsLookup({ goalId: goal.id, year: 2020 });

    expect(lookup).not.toBeNull();

    await recordCourseWeights({
      finding: {
        edition: "2020",
        source: { title: "Weights", url: "https://example.com/weights" },
        status: "found",
        weights: [5, 1],
      },
      goalId: goal.id,
      lookup: lookup!,
      provenance: { model: "test/fixture", promptVersion: "test", runId: randomUUID() },
    });

    const saved = await read();

    expect(saved.inputVersion).toBeGreaterThan(before.inputVersion);
  });

  it("refreshes once at the end of a failed standalone test-out", async () => {
    const { goal, library, read } = await setup();

    await Promise.all(
      library.skills.flatMap((skill) => [
        itemFixture({ content: choiceItemContent(), skillId: skill.id }),
        lowGuessTapItems(skill.id),
      ]),
    );

    const before = await read();

    const { finished } = await takeTestOut({
      answer: (question, index) => pickInPlacement({ itemId: question.itemId, right: index === 0 }),
      answered: 2,
      durationMs: 10_000,
      goalId: goal.id,
      scope: { chapterId: library.chapters[0]!.id },
    });

    expect(finished).toMatchObject({ status: "ready", testOut: { result: { passed: false } } });

    const saved = await read();

    expect(saved.inputVersion).toBeGreaterThan(before.inputVersion);
  });

  it("retries a saved hold-back whose plan refresh failed", async () => {
    const { library, user } = await setup();
    const lesson = library.lessons[0]!;
    const workflowRunId = randomUUID();

    await found(
      prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({
        contentRunId: workflowRunId,
        contentStatus: "running",
        ownerId: user.id,
      }),
    );

    const renew = vi
      .spyOn(refresh, "refreshGoalPath")
      .mockRejectedValueOnce(new Error("Refresh interrupted"));

    const input = {
      lessonId: lesson.id,
      model: "test/fixture",
      problems: [{ problem: "Wrong answer", screen: 0 }],
      workflowRunId,
    };

    await expect(holdBackLessonDraft(input)).rejects.toThrow("Refresh interrupted");

    await expect(
      prisma.orm.public.Lesson.where({ id: lesson.id }).firstOrThrow(),
    ).resolves.toMatchObject({ setAsideAt: expect.any(Date) });

    await expect(holdBackLessonDraft(input)).resolves.toStrictEqual({ setAside: true });
    expect(renew).toHaveBeenCalledTimes(2);
  });

  it("records a held-back lesson's loss as a plan change", async () => {
    const { library, read, user } = await setup();
    const lesson = library.lessons[0]!;
    const runId = randomUUID();

    await found(
      prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({
        contentRunId: runId,
        contentStatus: "running",
        ownerId: user.id,
      }),
    );

    const before = await read();

    await expect(
      holdBackLessonDraft({
        lessonId: lesson.id,
        model: "test/fixture",
        problems: [{ problem: "Wrong answer", screen: 0 }],
        workflowRunId: runId,
      }),
    ).resolves.toStrictEqual({ setAside: true });

    const saved = await read();

    expect(saved.inputVersion).toBeGreaterThan(before.inputVersion);

    const changes = await prisma.orm.public.PlanChange.where({ planId: saved.id }).all();

    expect(changes).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          payload: expect.objectContaining({
            pathEffect: expect.objectContaining({ lessonsRemoved: 1 }),
          }),
        }),
      ]),
    );

    await expect(
      prisma.orm.public.PlanItem.where({
        lessonId: lesson.id,
        planId: saved.id,
        status: "todo",
      }).first(),
    ).resolves.toBeNull();
  });
});
