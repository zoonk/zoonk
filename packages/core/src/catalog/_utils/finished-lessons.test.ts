import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getCatalogCourseProgress } from "../progress";
import { listFinishedLessonIds, loadViewerFinishedLessons } from "./finished-lessons";

describe("bounded catalog completion ledger", () => {
  it("returns only the requested course's completions despite unrelated lifetime history", async () => {
    const [learner, other, catalog, unrelated] = await Promise.all([
      userFixture(),
      userFixture(),
      catalogCourseFixture({ lessonCounts: [3] }),
      catalogCourseFixture({ lessonCounts: [20] }),
    ]);

    const [first, replay, unfinished] = catalog.lessons.flat();
    const lessonIds = catalog.lessons.flat().map((lesson) => lesson.id);

    const seed = await learningEventFixture({
      contentIds: { lessonId: first!.id },
      userId: learner.id,
    });

    const { id: _id, place: _place, ...event } = seed;

    await db.insert(tables.learningEvents).values([
      ...unrelated.lessons
        .flat()
        .map((lesson) => ({ ...event, contentIds: { lessonId: lesson.id } })),
      ...Array.from({ length: 1000 }, () => ({ ...event, contentIds: { lessonId: randomUUID() } })),
      { ...event, contentIds: { lessonId: replay!.id }, kind: "review" },
      { ...event, contentIds: { lessonId: replay!.id }, kind: "review" },
      { ...event, contentIds: { lessonId: unfinished!.id }, endedAt: null },
      { ...event, contentIds: { lessonId: unfinished!.id }, kind: "questions" },
      // One review question on what the lesson teaches.
      { ...event, contentIds: { lessonId: unfinished!.id }, kind: "review", lessonKind: "capsule" },
      { ...event, contentIds: { lessonId: unfinished!.id }, userId: other.id },
    ]);

    mockSession(learner.id);

    const lifetime = await listFinishedLessonIds({ userId: learner.id });

    expect(lifetime.size).toBe(1022);

    const counts = await countDatabaseStatements(() => loadViewerFinishedLessons(lessonIds));

    expect(counts.writes).toBe(0);

    expect(counts.result).toStrictEqual({
      finishedLessonIds: new Set([...lifetime].filter((id) => lessonIds.includes(id))),
      signedIn: true,
    });

    expect(counts.result.finishedLessonIds.size).toBe(2);

    await expect(getCatalogCourseProgress({ courseId: catalog.course.id })).resolves.toStrictEqual({
      chapters: [{ chapterId: catalog.chapters[0]!.id, completedLessons: 2, totalLessons: 3 }],
    });
  });

  it("keeps completion after content deletion, including a replay with extra snapshot ids", async () => {
    const [learner, catalog] = await Promise.all([
      userFixture(),
      catalogCourseFixture({ lessonCounts: [1] }),
    ]);

    const lessonId = catalog.lessons.flat()[0]!.id;

    await learningEventFixture({
      contentIds: { chapterId: catalog.chapters[0]!.id, lessonId },
      kind: "review",
      userId: learner.id,
    });

    await db.delete(tables.lessons).where(eq(tables.lessons.id, lessonId));
    mockSession(learner.id);

    await expect(loadViewerFinishedLessons([lessonId, lessonId])).resolves.toStrictEqual({
      finishedLessonIds: new Set([lessonId]),
      signedIn: true,
    });
  });
});
