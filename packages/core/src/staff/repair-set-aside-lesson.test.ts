import { randomUUID } from "node:crypto";
import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { repairSetAsideLesson } from "./repair-set-aside-lesson";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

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

describe(repairSetAsideLesson, () => {
  it("previews with a staff read login, applies only with the repair scope, and refuses a learner", async () => {
    const lesson = await setAsideLesson();
    const repair = (apply: boolean) => repairSetAsideLesson({ apply, lessonId: lesson.id });

    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(repair(false)).resolves.toMatchObject({
      heldBackDrafts: HELD_BACK,
      status: "preview",
    });

    await expect(repair(true)).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli({ role: "user" });
    await expect(repair(false)).resolves.toStrictEqual({ status: "forbidden" });

    vi.mocked(headers).mockResolvedValue(new Headers());
    await expect(repair(true)).resolves.toStrictEqual({ status: "unauthorized" });

    await expect(readLesson(lesson.id)).resolves.toMatchObject({
      contentStatus: "failed",
      heldBackDrafts: HELD_BACK,
      setAsideAt: lesson.setAsideAt,
    });
  });

  it("clears the set-aside drafts once so the lesson is written again, and marks the plans reading it", async () => {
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

    await signInCli();

    await expect(repairSetAsideLesson({ apply: true, lessonId: lesson.id })).resolves.toMatchObject(
      { heldBackDrafts: HELD_BACK, status: "applied" },
    );

    await expect(repairSetAsideLesson({ apply: true, lessonId: lesson.id })).resolves.toStrictEqual(
      { status: "notFound" },
    );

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
  });

  it("leaves a learner's own lesson, a published one and a held-back one still being redrafted alone", async () => {
    const owner = await userFixture();

    const lessons = await Promise.all([
      setAsideLesson({ ownerId: owner.id, visibility: "private" }),
      libraryLessonFixture({ contentStatus: "completed" }),
      libraryLessonFixture({
        contentRunId: randomUUID(),
        contentStatus: "pending",
        heldBackDrafts: HELD_BACK,
      }),
    ]);

    await signInCli();

    const results = await Promise.all(
      lessons.map((lesson) => repairSetAsideLesson({ apply: true, lessonId: lesson.id })),
    );

    expect(results).toStrictEqual([
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);
  });
});
