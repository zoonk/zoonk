import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { getStudyBlock } from "../../sessions/get-study-block";
import { signedInCourseGoal } from "../../view-models/_test-utils/course-goal";
import { getChapterView } from "../../view-models/chapter/get-chapter-view";
import { placementItemBank } from "../_test-utils/placement-tap-items";
import { takeTestOut } from "../_test-utils/test-out";

async function setup() {
  freezeClock();
  vi.setSystemTime(new Date("2026-10-13T04:00:00Z"));
  const [fixture, library] = await Promise.all([signedInCourseGoal(), aiOrganizationFixture()]);

  await db
    .update(tables.courses)
    .set({ organizationId: library.id })
    .where(eq(tables.courses.id, fixture.course.id));

  await db
    .update(tables.goals)
    .set({ timezone: "America/Sao_Paulo" })
    .where(eq(tables.goals.id, fixture.goal.id));

  const chapterId = fixture.chapters[0]?.id ?? "";

  const session = await studySessionFixture({
    goalId: fixture.goal.id,
    localDate: getDateInTimeZone({ date: new Date(), timeZone: "America/Sao_Paulo" }),
    userId: fixture.user.id,
  });

  const block = await studySessionBlockFixture({
    kind: "learn",
    lessonId: fixture.lessons[0]?.id,
    payload: { chapterId },
    sessionId: session.id,
  });

  return { ...fixture, blockId: block.id, chapterId, session };
}

async function readOffers(fixture: Awaited<ReturnType<typeof setup>>) {
  const [chapter, detail] = await Promise.all([
    getChapterView({ chapterId: fixture.chapterId, goalId: fixture.goal.id }),
    getStudyBlock({ blockId: fixture.blockId, sessionId: fixture.session.id }),
  ]);

  return {
    chapter: chapter.status === "ready" ? chapter.chapter.testOut : null,
    detailBlock: detail.status === "ready" ? detail.detail.block : null,
  };
}

describe("test-out offers after a failed test", () => {
  it("removes every offer when the plan has nothing the chapter's test can skip", async () => {
    const fixture = await setup();

    await db
      .update(tables.planItems)
      .set({ status: "testedOut" })
      .where(
        matching.planItems({
          chapterId: fixture.chapterId,
          planId: foundRow(fixture.items).planId,
        }),
      );

    await expect(readOffers(fixture)).resolves.toMatchObject({
      chapter: { available: false },
      detailBlock: { canTestOut: false },
    });
  });

  it("recognizes studying a chapter's lesson when the plan schedules its whole chapter", async () => {
    const fixture = await setup();

    await db
      .update(tables.planItems)
      .set({ kind: "chapter", lessonId: null })
      .where(eq(tables.planItems.id, foundRow(fixture.items[0]).id));

    await learningEventFixture({
      contentIds: { chapterId: fixture.chapterId, testOutPassed: "false" },
      correctAnswers: 1,
      goalId: fixture.goal.id,
      incorrectAnswers: 7,
      kind: "questions",
      lessonKind: "testOut",
      userId: fixture.user.id,
    });

    vi.setSystemTime(new Date("2026-10-13T04:01:00Z"));

    await learningEventFixture({
      contentIds: { lessonId: fixture.lessons[0]?.id },
      userId: fixture.user.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: true } });
  });

  it("allows studying a full lesson again, while a capsule review does not unlock the offer", async () => {
    const fixture = await setup();

    await learningEventFixture({
      contentIds: { chapterId: fixture.chapterId, testOutPassed: "false" },
      correctAnswers: 1,
      goalId: fixture.goal.id,
      incorrectAnswers: 7,
      kind: "questions",
      lessonKind: "testOut",
      userId: fixture.user.id,
    });

    vi.setSystemTime(new Date("2026-10-13T04:01:00Z"));

    await learningEventFixture({
      contentIds: { lessonId: fixture.lessons[0]?.id },
      kind: "review",
      lessonKind: "capsule",
      userId: fixture.user.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: false } });

    vi.setSystemTime(new Date("2026-10-13T04:02:00Z"));

    await learningEventFixture({
      contentIds: { lessonId: fixture.lessons[0]?.id },
      kind: "review",
      userId: fixture.user.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: true } });
  });

  it("waits for a lesson in that chapter, then offers it again", async () => {
    const fixture = await setup();

    await learningEventFixture({
      contentIds: { chapterId: fixture.chapterId, testOutPassed: "false" },
      correctAnswers: 1,
      endedAt: new Date(),
      goalId: fixture.goal.id,
      incorrectAnswers: 7,
      kind: "questions",
      lessonKind: "testOut",
      userId: fixture.user.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({
      chapter: { available: false },
      detailBlock: { canTestOut: false },
    });

    vi.setSystemTime(new Date("2026-10-13T04:01:00Z"));

    await learningEventFixture({
      contentIds: { lessonId: fixture.lessons[2]?.id },
      userId: fixture.user.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: false } });

    vi.setSystemTime(new Date("2026-10-13T04:02:00Z"));

    await learningEventFixture({
      contentIds: { lessonId: fixture.lessons[0]?.id },
      userId: fixture.user.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: true } });
  });

  it("uses learner-local midnight", async () => {
    const fixture = await setup();

    await learningEventFixture({
      contentIds: { chapterId: fixture.chapterId, testOutPassed: "false" },
      correctAnswers: 0,
      endedAt: new Date("2026-10-13T02:30:00Z"),
      goalId: fixture.goal.id,
      incorrectAnswers: 4,
      kind: "questions",
      lessonKind: "testOut",
      userId: fixture.user.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: true } });
  });

  it("keeps offering a test stopped before it could prove anything", async () => {
    const fixture = await setup();
    await placementItemBank(fixture.skills.map((skill) => skill.id));

    await expect(
      takeTestOut({
        answered: 1,
        goalId: fixture.goal.id,
        scope: { chapterId: fixture.chapterId },
      }),
    ).resolves.toMatchObject({
      finished: { testOut: { result: { answered: 1, correct: 1, passed: false } } },
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({
      chapter: { available: true },
      detailBlock: { canTestOut: true },
    });
  });

  it("waits for the next day after a test that confirmed none of the chapter", async () => {
    const fixture = await setup();
    await placementItemBank(fixture.skills.map((skill) => skill.id));

    await expect(
      takeTestOut({
        answer: () => ({ dontKnow: true }),
        goalId: fixture.goal.id,
        scope: { chapterId: fixture.chapterId },
      }),
    ).resolves.toMatchObject({ finished: { testOut: { result: { passed: false } } } });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: false } });

    vi.setSystemTime(new Date("2026-10-14T03:00:00Z"));

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: true } });
  });

  it("ignores another learner's failed test of the same chapter", async () => {
    const fixture = await setup();
    const other = await userFixture();

    await learningEventFixture({
      contentIds: { chapterId: fixture.chapterId, testOutPassed: "false" },
      correctAnswers: 0,
      goalId: fixture.goal.id,
      incorrectAnswers: 4,
      kind: "questions",
      lessonKind: "testOut",
      userId: other.id,
    });

    await expect(readOffers(fixture)).resolves.toMatchObject({ chapter: { available: true } });
  });
});
