import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { releaseSetAsideLesson } from "./redraft-set-aside-lesson";

const HELD_BACK = [
  {
    heldBackAt: "2026-11-30T16:11:34.160Z",
    model: "openai/gpt-6.1-terra",
    problems: [{ problem: "The respelling teaches an open o.", screen: 1 }],
    runId: "wrun_test",
  },
];

function setAsideLesson(attrs: Parameters<typeof libraryLessonFixture>[0] = {}) {
  return libraryLessonFixture({
    contentRunId: "wrun_test",
    contentStatus: "failed",
    heldBackDrafts: HELD_BACK,
    setAsideAt: new Date("2026-11-30T16:14:10.757Z"),
    ...attrs,
  });
}

function readLesson(lessonId: string) {
  return prisma.lesson.findUniqueOrThrow({
    select: { contentRunId: true, contentStatus: true, heldBackDrafts: true, setAsideAt: true },
    where: { id: lessonId },
  });
}

describe(releaseSetAsideLesson, () => {
  it("asks the staff passkey to approve this lesson first, and refuses a learner", async () => {
    const [learner, lesson] = await Promise.all([userFixture(), setAsideLesson()]);

    mockSession(learner.id);

    await expect(releaseSetAsideLesson({ lessonId: lesson.id })).resolves.toStrictEqual({
      status: "forbidden",
    });

    await signInStaffWithPasskey();

    await expect(releaseSetAsideLesson({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    await expect(readLesson(lesson.id)).resolves.toMatchObject({
      contentStatus: "failed",
      heldBackDrafts: HELD_BACK,
    });
  });

  it("clears the set-aside drafts, marks the plans reading the lesson, and can be sent again until a run starts", async () => {
    const [learner, other, skill, lesson] = await Promise.all([
      userFixture(),
      userFixture(),
      skillFixture(),
      setAsideLesson(),
    ]);

    const [goal, otherGoal] = await Promise.all([
      goalFixture({ userId: learner.id }),
      goalFixture({ userId: other.id }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    ]);

    const [dependent, unrelated] = await Promise.all([
      planFixture({ goalId: goal.id, sourceSkillIds: [skill.id] }),
      planFixture({ goalId: otherGoal.id, sourceSkillIds: [] }),
    ]);

    const { key } = await signInStaffWithPasskey();

    const release = () =>
      withApproval(key, (approval) => releaseSetAsideLesson({ approval, lessonId: lesson.id }));

    await expect(release()).resolves.toStrictEqual({ status: "released" });

    await expect(readLesson(lesson.id)).resolves.toStrictEqual({
      contentRunId: null,
      contentStatus: "pending",
      heldBackDrafts: [],
      setAsideAt: null,
    });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: dependent.id } }),
    ).resolves.toMatchObject({ sourceVersion: dependent.sourceVersion + 1 });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: unrelated.id } }),
    ).resolves.toMatchObject({ sourceVersion: unrelated.sourceVersion });

    const marked = await prisma.plan.findUniqueOrThrow({ where: { id: dependent.id } });

    await expect(release()).resolves.toStrictEqual({ status: "released" });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: dependent.id } }),
    ).resolves.toMatchObject({ sourceVersion: marked.sourceVersion });

    await prisma.lesson.update({
      data: { contentRunId: randomUUID(), contentStatus: "running" },
      where: { id: lesson.id },
    });

    await expect(release()).resolves.toStrictEqual({ status: "notFound" });
  });

  it("leaves a learner's own lesson and a published one alone", async () => {
    const owner = await userFixture();

    const lessons = await Promise.all([
      setAsideLesson({ ownerId: owner.id, visibility: "private" }),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    const { key } = await signInStaffWithPasskey();

    const results = await Promise.all(
      lessons.map((lesson) =>
        withApproval(key, (approval) => releaseSetAsideLesson({ approval, lessonId: lesson.id })),
      ),
    );

    expect(results).toStrictEqual([{ status: "notFound" }, { status: "notFound" }]);
  });
});
