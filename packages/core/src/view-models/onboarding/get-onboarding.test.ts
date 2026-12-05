import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { warmUpFixture } from "@zoonk/testing/fixtures/warm-ups";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { holdBackLessonDraft } from "../../library/generation/hold-back-lesson";
import { getOnboarding } from "./get-onboarding";

async function readFirstLesson(goalId: string) {
  const result = await getOnboarding({ goalId });
  return result.status === "ready" ? result.onboarding.firstLesson : undefined;
}

describe(getOnboarding, () => {
  it.each([null, 45])(
    "suggests shorter days while preserving a course's chosen time: %s",
    async (dailyMinutes) => {
      const user = await userFixture();
      await learningProfileFixture({ learningNeeds: ["shorterDays"], userId: user.id });

      const goal = await goalFixture({
        details: dailyMinutes === null ? {} : { courseStart: { dailyMinutes } },
        userId: user.id,
      });

      mockSession(user.id);

      await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
        onboarding: {
          recommendedMinutes: dailyMinutes ?? 10,
          startsOnRecommended: dailyMinutes === null,
        },
      });
    },
  );

  it.each([true, false])(
    "decides the opening time for a dated exam with shorter days: %s",
    async (shorterDays) => {
      const user = await userFixture();

      await learningProfileFixture({
        learningNeeds: shorterDays ? ["shorterDays"] : [],
        userId: user.id,
      });

      const goal = await goalFixture({
        kind: "exam",
        targetDate: new Date("2060-01-01T00:00:00Z"),
        userId: user.id,
      });

      mockSession(user.id);

      await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
        onboarding: { recommendedMinutes: shorterDays ? 10 : 60, startsOnRecommended: shorterDays },
      });
    },
  );

  it("never offers a booked exam a notice's day: only the day the learner booked is theirs", async () => {
    const user = await userFixture();
    const citation = { passage: "Test dates", sourceId: "notice" };

    const blueprint = await examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [{ citation, date: "2099-11-08", kind: "exam", label: "Test day", startTime: null }],
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: 2099,
      },
    });

    const goal = await goalFixture({
      details: { answered: [], examDay: "booked", examName: blueprint.name },
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    mockSession(user.id);

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { bookedExam: true, examDays: null, goal: { targetDate: null } },
    });
  });

  it("reads onboarding display without writing", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ details: { answered: [] }, userId: user.id });
    mockSession(user.id);
    const counts = await countDatabaseStatements(() => getOnboarding({ goalId: goal.id }));

    expect(counts.writes).toBe(0);
    expect(counts.result.status).toBe("ready");
  });

  it("reports the goal's first lesson as writing until its run completes it", async () => {
    const user = await userFixture();

    const [writing, ready, setAside] = await Promise.all([
      libraryLessonFixture({ contentStatus: "running", title: "Why birds sing at dawn" }),
      libraryLessonFixture({ contentStatus: "completed" }),
      libraryLessonFixture({ contentStatus: "failed", setAsideAt: new Date() }),
    ]);

    const [none, ...goals] = await Promise.all(
      [null, writing.id, ready.id, setAside.id].map((openingLessonId) =>
        goalFixture({ details: { answered: [] }, openingLessonId, userId: user.id }),
      ),
    );

    mockSession(user.id);

    await expect(readFirstLesson(none?.id ?? "")).resolves.toBeNull();

    await expect(Promise.all(goals.map((goal) => readFirstLesson(goal.id)))).resolves.toStrictEqual(
      [
        { id: writing.id, status: "writing", title: "Why birds sing at dawn" },
        { id: ready.id, status: "ready", title: ready.title },
        { id: setAside.id, status: "stopped", title: setAside.title },
      ],
    );
  });

  it.each([
    ["pending", "writing"],
    ["running", "writing"],
    ["failed", "stopped"],
    ["completed", "ready"],
  ] as const)(
    "reads persisted %s lesson state without inspecting its run",
    async (contentStatus, expected) => {
      const user = await userFixture();
      const lesson = await libraryLessonFixture({ contentStatus });
      const goal = await goalFixture({ openingLessonId: lesson.id, userId: user.id });
      mockSession(user.id);

      await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: expected });
    },
  );

  it("keeps a held-back lesson writing between redrafts, but stops a set-aside lesson", async () => {
    const user = await userFixture();

    const lesson = await libraryLessonFixture({
      contentRunId: "redrafting",
      contentStatus: "running",
    });

    const goal = await goalFixture({ openingLessonId: lesson.id, userId: user.id });
    mockSession(user.id);

    await holdBackLessonDraft({
      lessonId: lesson.id,
      model: "test/fixture",
      problems: [],
      workflowRunId: "redrafting",
    });

    await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: "writing" });

    const setAside = await libraryLessonFixture({
      contentStatus: "failed",
      setAsideAt: new Date(),
    });

    const stopped = await goalFixture({ openingLessonId: setAside.id, userId: user.id });

    await expect(readFirstLesson(stopped.id)).resolves.toMatchObject({ status: "stopped" });
  });

  it("reports the goal's first lesson as done once this learner finished it, not a capsule of it", async () => {
    const [learner, other, lesson] = await Promise.all([
      userFixture(),
      userFixture(),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    const goal = await goalFixture({
      details: { answered: [] },
      openingLessonId: lesson.id,
      userId: learner.id,
    });

    await Promise.all([
      learningEventFixture({ contentIds: { lessonId: lesson.id }, userId: other.id }),
      learningEventFixture({
        contentIds: { lessonId: lesson.id },
        kind: "review",
        lessonKind: "capsule",
        userId: learner.id,
      }),
    ]);

    mockSession(learner.id);

    await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: "ready" });

    await learningEventFixture({ contentIds: { lessonId: lesson.id }, userId: learner.id });

    await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: "done" });
  });

  it("reports the goal's deck as on its way once claimed, ready once saved, and none once failed", async () => {
    const [user, writing, ready, failed] = await Promise.all([
      userFixture(),
      warmUpFixture({ cards: undefined, status: "writing" }),
      warmUpFixture(),
      warmUpFixture({ status: "failed" }),
    ]);

    const goals = await Promise.all(
      [writing.id, ready.id, failed.id, null].map((warmUpId) =>
        goalFixture({ details: { answered: [] }, userId: user.id, warmUpId }),
      ),
    );

    mockSession(user.id);

    const reads = await Promise.all(goals.map((goal) => getOnboarding({ goalId: goal.id })));

    expect(
      reads.map((read) => (read.status === "ready" ? read.onboarding.warmUp : "unread")),
    ).toStrictEqual([
      { id: writing.id, status: "writing" },
      { id: ready.id, status: "ready" },
      null,
      null,
    ]);
  });
});
