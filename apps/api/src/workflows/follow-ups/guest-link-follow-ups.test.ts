import { randomUUID } from "node:crypto";
import { auth } from "@zoonk/auth";
import { registerServerSinks } from "@zoonk/core/server-sinks";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { after } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getStartMock } from "../_test-utils/start-mock";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { chapterMindMapWorkflow } from "../mind-maps/chapter-mind-map-workflow";
import { getMindMapRequestToken } from "../mind-maps/map-tokens";
import { mindMapRequestWorkflow } from "../mind-maps/mind-map-request-workflow";
import { followUpsWorkflow, getFollowUpsToken } from "./follow-ups-workflow";
import { registerFollowUpRuns } from "./register-follow-up-runs";

vi.mock("@zoonk/auth", async () => {
  const { createRequire } = await import("node:module");
  /** Better Auth belongs to the auth workspace; don't add it to API just for this harness. */
  const authRequire = createRequire(
    new URL("../../../../../packages/auth/package.json", import.meta.url),
  );

  const { betterAuth } = await import(authRequire.resolve("better-auth/minimal"));

  const { baseAuthConfig, baseAuthPlugins } =
    await import("../../../../../packages/auth/src/server");

  const { guestPlugin } = await import("../../../../../packages/auth/src/plugins/guest");

  return {
    auth: betterAuth({
      ...baseAuthConfig,
      emailAndPassword: {
        enabled: true,
        password: { hash: async (password: string) => password, verify: async () => true },
      },
      plugins: [...baseAuthPlugins, guestPlugin()],
      rateLimit: { enabled: false },
      secret: "guest-link-api-test-secret-with-enough-entropy",
    }),
  };
});

function toCookieHeaders(responseHeaders: Headers) {
  const cookie = responseHeaders
    .getSetCookie()
    .map((setCookie) => setCookie.split(";")[0])
    .join("; ");

  return new Headers({ cookie });
}

/** A queued map request, a finished chapter's map and a second take, none of whose runs started. */
async function oweGuestWork(guestId: string) {
  const [request, chapter, lesson, goal, skill, original] = await Promise.all([
    db
      .insert(tables.learnerMindMaps)
      .values({ clientKey: randomUUID(), inputHash: randomUUID(), language: "en", userId: guestId })
      .returning()
      .then(foundRow),
    libraryChapterFixture({ title: "Cells" }),
    libraryLessonFixture({ contentStatus: "completed" }),
    goalFixture({ userId: guestId }),
    skillFixture(),
    libraryLessonFixture({
      contentStatus: "completed",
      summary: { ideas: [{ text: "The denominator names the size of each equal part." }] },
    }),
  ]);

  const plan = await planFixture({ goalId: goal.id });

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    planItemFixture({
      chapterId: chapter.id,
      lessonId: lesson.id,
      planId: plan.id,
      position: 0,
      status: "done",
    }),
    lessonSkillFixture({ lessonId: original.id, skillId: skill.id }),
    libraryStepFixture({ lessonId: original.id, skillId: skill.id }),
    db.insert(tables.followUps).values([
      {
        input: { learnerMapId: request.id },
        key: request.id,
        kind: "makeMindMap",
        userId: guestId,
      },
      {
        input: { chapterId: chapter.id, goalId: goal.id },
        key: chapter.id,
        kind: "makeChapterMindMap",
        userId: guestId,
      },
      {
        input: { skillId: skill.id, userId: guestId },
        key: skill.id,
        kind: "writeSecondTake",
        userId: guestId,
      },
    ]),
  ]);

  return { chapterId: chapter.id, goalId: goal.id, requestId: request.id, skill };
}

describe("a guest's owed work when they sign up", () => {
  beforeAll(() => {
    registerServerSinks();
    registerFollowUpRuns();
  });

  afterAll(() => {
    globalThis.zoonkOwedWorkStarter = undefined;
    globalThis.zoonkFollowUpStarter = undefined;
  });

  it("starts the account's map request, chapter map and lesson without another write", async () => {
    const guest = await auth.api.signInAnonymous({ returnHeaders: true });
    const owed = await oweGuestWork(guest.response.user.id);

    const { user } = await auth.api.signUpEmail({
      body: {
        email: `guest-link-${randomUUID()}@zoonk.test`,
        name: "Guest",
        password: "password-1",
      },
      headers: toCookieHeaders(guest.headers),
    });

    await Promise.all(vi.mocked(after).mock.calls.map(([task]) => (task as () => unknown)()));

    expect(getStartMock()).toHaveBeenCalledWith(followUpsWorkflow, [{ userId: user.id }], {
      hook: { token: getFollowUpsToken(user.id) },
    });

    getStartMock().mockClear();
    await followUpsWorkflow({ userId: user.id });

    const secondTake = foundRow(
      await db.query.lessons.findFirst({
        where: { identityKey: `retake:${owed.skill.id}`, language: owed.skill.language },
      }),
    );

    expect(getStartMock()).toHaveBeenCalledWith(
      mindMapRequestWorkflow,
      [{ learnerMapId: owed.requestId }],
      { hook: { token: getMindMapRequestToken(owed.requestId) } },
    );

    expect(getStartMock()).toHaveBeenCalledWith(
      chapterMindMapWorkflow,
      [expect.objectContaining({ analytics: expect.objectContaining({ distinctId: user.id }) })],
      { hook: { token: `mind-map:${owed.chapterId}` } },
    );

    expect(getStartMock()).toHaveBeenCalledWith(
      lessonContentWorkflow,
      [expect.objectContaining({ lessonId: secondTake.id })],
      expect.anything(),
    );

    await expect(
      db.query.learnerMindMaps.findFirst({ where: { id: owed.requestId } }).then(foundRow),
    ).resolves.toMatchObject({ userId: user.id });

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });
});
