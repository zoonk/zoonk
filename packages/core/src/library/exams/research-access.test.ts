import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import {
  approvalFor,
  signInStaffWithPasskey,
  withApproval,
} from "../../_test-utils/staff-approval";
import { approveFreshnessCommand } from "./freshness-access";
import { getResearchAccess } from "./research-access";

async function privateSourceFixture(ownerId: string) {
  const contentHash = `hash-${randomUUID()}`;

  const source = await sourceFixture({
    contentHash,
    identityKey: `private:${ownerId}:upload:${contentHash}`,
    kind: "upload",
    ownerId,
    url: null,
    visibility: "private",
  });

  await learnerSourceFixture({ sourceId: source.id, userId: ownerId });

  return source;
}

describe(getResearchAccess, () => {
  it("lets a learner research their own goal with their uploads", async () => {
    const user = await userFixture();

    const [goal, upload, other] = await Promise.all([
      goalFixture({ kind: "exam", userId: user.id }),
      privateSourceFixture(user.id),
      privateSourceFixture(user.id),
    ]);

    mockSession(user.id);

    await expect(
      getResearchAccess({ goalId: goal.id, sourceIds: [upload.id, other.id, upload.id] }),
    ).resolves.toStrictEqual({
      goalId: goal.id,
      researchRunId: null,
      sourceIds: [upload.id, other.id],
      status: "ready",
    });
  });

  it("starts no first run for a goal whose preparation never researches it", async () => {
    const [user, course] = await Promise.all([userFixture(), courseFixture()]);

    const goals = await Promise.all([
      goalFixture({ kind: "explain", userId: user.id }),
      goalFixture({
        details: { courseStart: { chapterId: null } },
        kind: "learn",
        primaryCourseId: course.id,
        userId: user.id,
      }),
    ]);

    mockSession(user.id);

    await expect(
      Promise.all(goals.map((goal) => getResearchAccess({ goalId: goal.id }))),
    ).resolves.toStrictEqual([{ status: "notFound" }, { status: "notFound" }]);
  });

  it("refuses another learner's goal or upload, and Library sources nobody uploaded", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);

    const [ownGoal, otherGoal, otherUpload, shared] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: other.id }),
      privateSourceFixture(other.id),
      sourceFixture(),
    ]);

    await expect(getResearchAccess({ goalId: ownGoal.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    mockSession(user.id);

    await expect(getResearchAccess({ goalId: otherGoal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      getResearchAccess({ goalId: ownGoal.id, sourceIds: [otherUpload.id] }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      getResearchAccess({ goalId: ownGoal.id, sourceIds: [shared.id] }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe(approveFreshnessCommand, () => {
  it("lets only staff who approve it with their passkey check an exam now", async () => {
    const learner = await userFixture();
    const blueprint = await examBlueprintFixture();
    const target = { examBlueprintId: blueprint.id, kind: "exam" as const };
    const checkNow = { command: "checkNow" as const, target };

    await expect(approveFreshnessCommand(checkNow)).resolves.toStrictEqual({
      status: "unauthorized",
    });

    mockSession(learner.id);

    await expect(approveFreshnessCommand(checkNow)).resolves.toStrictEqual({ status: "forbidden" });

    const { key } = await signInStaffWithPasskey();

    await expect(approveFreshnessCommand(checkNow)).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    const approved = (command: Parameters<typeof approveFreshnessCommand>[0]) =>
      withApproval(key, (approval) => approveFreshnessCommand({ ...command, approval }));

    await expect(approved(checkNow)).resolves.toStrictEqual({ status: "ready" });

    await expect(
      approved({ command: "checkNow", target: { kind: "source", sourceId: randomUUID() } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await db.delete(tables.examBlueprints).where(eq(tables.examBlueprints.id, blueprint.id));

    await expect(approved(checkNow)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("refuses a signature for one command on another", async () => {
    const blueprint = await examBlueprintFixture();
    const target = { examBlueprintId: blueprint.id, kind: "exam" as const };
    const { key } = await signInStaffWithPasskey();

    const stop = await approvalFor(key, (approval) =>
      approveFreshnessCommand({ approval, command: "stop", target }),
    );

    await expect(
      approveFreshnessCommand({ approval: stop, command: "readAgain", target }),
    ).resolves.toStrictEqual({ status: "approvalRefused" });
  });
});
