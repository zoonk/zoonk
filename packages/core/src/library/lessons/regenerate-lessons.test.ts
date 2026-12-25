import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { passkeyFixture } from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { mockAdminSession, mockSession } from "../../_test-utils/mock-session";
import { withApproval } from "../../_test-utils/staff-approval";
import { pullLessonsForRegeneration } from "./regenerate-lessons";

async function writtenLessonFixture({
  model,
  promptVersion,
}: {
  model: string;
  promptVersion: string;
}) {
  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    specStatus: "completed",
  });

  await libraryStepFixture({ lessonId: lesson.id, model, position: 0, promptVersion });

  return lesson;
}

describe(pullLessonsForRegeneration, () => {
  it("pulls the published lessons a prompt version wrote and leaves the others, a staged fix's included", async () => {
    const admin = await userFixture({ role: "admin" });
    const promptVersion = `test-${randomUUID()}`;
    const model = `test/model-${randomUUID()}`;

    const [matching, otherPrompt, unpublished] = await Promise.all([
      writtenLessonFixture({ model, promptVersion }),
      writtenLessonFixture({ model, promptVersion: `other-${randomUUID()}` }),
      libraryLessonFixture({ contentStatus: "pending", specStatus: "completed" }),
    ]);

    await Promise.all([
      libraryStepFixture({ lessonId: unpublished.id, model, position: 0, promptVersion }),
      libraryStepFixture({
        lessonId: otherPrompt.id,
        model,
        position: 0,
        promptVersion,
        staged: true,
        version: 2,
      }),
    ]);

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    await expect(pullLessonsForRegeneration({ promptVersion })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    await expect(
      db.query.lessons.findFirst({ where: { id: matching.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });

    await expect(
      withApproval(key, (approval) => pullLessonsForRegeneration({ approval, promptVersion })),
    ).resolves.toStrictEqual({ lessonIds: [matching.id], status: "pulled" });

    const lessons = await db.query.lessons.findMany({
      columns: { contentStatus: true, id: true },
      where: { id: { in: [matching.id, otherPrompt.id, unpublished.id] } },
    });

    expect(
      Object.fromEntries(lessons.map((lesson) => [lesson.id, lesson.contentStatus])),
    ).toStrictEqual({
      [matching.id]: "failed",
      [otherPrompt.id]: "completed",
      [unpublished.id]: "pending",
    });
  });

  it("matches a model across prompt versions, but not explanations written without a spec", async () => {
    const admin = await userFixture({ role: "admin" });
    const model = `test/model-${randomUUID()}`;

    const [first, second] = await Promise.all([
      writtenLessonFixture({ model, promptVersion: "a" }),
      writtenLessonFixture({ model, promptVersion: "b" }),
    ]);

    const explanation = await libraryLessonFixture({ contentStatus: "completed" });
    await libraryStepFixture({ lessonId: explanation.id, model, position: 0 });

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    const result = await withApproval(key, (approval) =>
      pullLessonsForRegeneration({ approval, model }),
    );

    expect(result.status).toBe("pulled");

    expect(result.status === "pulled" && result.lessonIds.toSorted()).toStrictEqual(
      [first.id, second.id].toSorted(),
    );

    await expect(
      db.query.lessons.findFirst({ where: { id: explanation.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("requires staff, a filter and a passkey approval of that filter", async () => {
    const [admin, learner] = await Promise.all([userFixture({ role: "admin" }), userFixture()]);

    mockSession(null);

    await expect(pullLessonsForRegeneration({ model: "any" })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    mockSession(learner.id);

    await expect(pullLessonsForRegeneration({ model: "any" })).resolves.toStrictEqual({
      status: "forbidden",
    });

    mockAdminSession(admin.id);

    await expect(pullLessonsForRegeneration({})).resolves.toStrictEqual({ status: "invalid" });
  });
});
