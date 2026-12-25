import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { FollowUpKind } from "@zoonk/db/enums";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerOwedWorkStarter } from "../owed-work";
import { createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

/** Each needs its target checked, so it has a test of its own. */
const CHECKED_KINDS = new Set<FollowUpKind>([
  "askToCancelSecondStorePlus",
  "checkFactSensitivity",
  "endWebPlusBesideStore",
  "makeMindMap",
]);

async function learners() {
  const [userId, guestUserId] = await Promise.all([
    createLearner({ isAnonymous: false }),
    createLearner({ isAnonymous: true }),
  ]);

  return { guestUserId, userId };
}

function owe({
  failedAt = null,
  input = {},
  key = randomUUID(),
  kind,
  userId,
}: {
  failedAt?: Date | null;
  input?: Record<string, string>;
  key?: string;
  kind: FollowUpKind;
  userId: string;
}) {
  return db
    .insert(tables.followUps)
    .values({ failedAt, input, key, kind, userId })
    .returning()
    .then(foundRow);
}

function mapRequest({ clientKey, userId }: { clientKey: string; userId: string }) {
  return db
    .insert(tables.learnerMindMaps)
    .values({ clientKey, inputHash: clientKey, language: "en", userId })
    .returning()
    .then(foundRow);
}

describe("guest follow-up linking", () => {
  afterEach(() => {
    globalThis.zoonkOwedWorkStarter = undefined;
  });

  it("moves every kind of owed work to the account under the same row, asked again", async () => {
    const { guestUserId, userId } = await learners();

    const kinds = Object.values(FollowUpKind).filter((kind) => !CHECKED_KINDS.has(kind));
    const owed = await Promise.all(kinds.map((kind) => owe({ kind, userId: guestUserId })));

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    const moved = await db.query.followUps.findMany({
      columns: { failedAt: true, id: true, kind: true, revision: true },
      orderBy: { id: "asc" },
      where: { userId },
    });

    expect(moved).toStrictEqual(
      owed
        .map(({ id, kind }) => ({ failedAt: null, id, kind, revision: 1 }))
        .toSorted((a, b) => a.id.localeCompare(b.id)),
    );
  });

  it("moves a map request's run with its request, and resolves one merged into the account's own request", async () => {
    const { guestUserId, userId } = await learners();
    const sharedKey = randomUUID();

    const [queued, merged] = await Promise.all([
      mapRequest({ clientKey: randomUUID(), userId: guestUserId }),
      mapRequest({ clientKey: sharedKey, userId: guestUserId }),
      mapRequest({ clientKey: sharedKey, userId }),
    ]);

    const oweRun = (request: { id: string }) =>
      owe({
        input: { learnerMapId: request.id },
        key: request.id,
        kind: "makeMindMap",
        userId: guestUserId,
      });

    const [queuedRun, mergedRun] = await Promise.all([oweRun(queued), oweRun(merged)]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      db.query.followUps.findMany({
        columns: { id: true, userId: true },
        where: { id: { in: [queuedRun.id, mergedRun.id] }, kind: "makeMindMap" },
      }),
    ).resolves.toStrictEqual([{ id: queuedRun.id, userId }]);
  });

  it("resolves a fact's check when the account's answer replaced the fact, and moves a kept fact's", async () => {
    const { guestUserId, userId } = await learners();

    await db
      .insert(tables.profileAnswers)
      .values({
        answeredAt: new Date(),
        outcome: "answered",
        question: "watch",
        userId,
        version: 1,
      });

    const [replaced, kept] = await Promise.all([
      db
        .insert(tables.memoryFacts)
        .values({
          category: "context",
          origin: "said",
          sourceRef: { id: "watch", kind: "profile" },
          statement: "Watches anime",
          userId: guestUserId,
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.memoryFacts)
        .values({
          category: "learning",
          origin: "said",
          statement: "Likes examples",
          userId: guestUserId,
        })
        .returning()
        .then(foundRow),
    ]);

    const oweCheck = (fact: { id: string; statement: string }) =>
      owe({
        input: { factId: fact.id, statement: fact.statement },
        kind: "checkFactSensitivity",
        userId: guestUserId,
      });

    const [replacedCheck, keptCheck] = await Promise.all([oweCheck(replaced), oweCheck(kept)]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      db.query.followUps.findMany({
        columns: { id: true, userId: true },
        where: { id: { in: [replacedCheck.id, keptCheck.id] } },
      }),
    ).resolves.toStrictEqual([{ id: keptCheck.id, userId }]);
  });

  it("leaves the guest's subscription work behind, since their subscriptions don't move", async () => {
    const { guestUserId, userId } = await learners();

    await Promise.all([
      owe({ key: "webPlus", kind: "endWebPlusBesideStore", userId: guestUserId }),
      owe({ kind: "askToCancelSecondStorePlus", userId: guestUserId }),
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, userId))).resolves.toBe(0);
  });

  it("names the account as a second take's learner", async () => {
    const { guestUserId, userId } = await learners();
    const skillId = randomUUID();

    await owe({
      input: { skillId, userId: guestUserId },
      key: skillId,
      kind: "writeSecondTake",
      userId: guestUserId,
    });

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      db.query.followUps.findFirst({ where: { kind: "writeSecondTake", userId } }).then(foundRow),
    ).resolves.toMatchObject({ input: { skillId, userId } });
  });

  it.each(["writeLesson", "settleTestOutPlans"] as const)(
    "starts the account's owed %s once the link commits",
    async (kind) => {
      const { guestUserId, userId } = await learners();

      const starter = vi.fn(async (_userId: string) => {
        await expect(
          db.query.users.findFirst({ where: { id: guestUserId } }),
        ).resolves.toBeUndefined();
      });

      registerOwedWorkStarter(starter);
      await owe({ kind, userId: guestUserId });

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      expect(starter).toHaveBeenCalledExactlyOnceWith(userId);
    },
  );

  it.each(["no", "only failed"] as const)(
    "starts nothing when the guest owed %s work",
    async (owed) => {
      const starter = vi.fn(async () => {});
      registerOwedWorkStarter(starter);

      const { guestUserId, userId } = await learners();

      if (owed === "only failed") {
        await owe({ failedAt: new Date(), kind: "writeLesson", userId: guestUserId });
      }

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      expect(starter).not.toHaveBeenCalled();
    },
  );

  it("starts the new plan the guest's allowance refused, and keeps a broken one failed", async () => {
    const starter = vi.fn(async () => {});
    registerOwedWorkStarter(starter);

    const { guestUserId, userId } = await learners();
    const [refusedGoal, brokenGoal] = [randomUUID(), randomUUID()];

    await Promise.all([
      owe({
        failedAt: new Date(),
        input: { goalId: refusedGoal, refused: "signUpRequired" },
        key: refusedGoal,
        kind: "rebuildGoalCurriculum",
        userId: guestUserId,
      }),
      owe({
        failedAt: new Date(),
        input: { goalId: brokenGoal },
        key: brokenGoal,
        kind: "rebuildGoalCurriculum",
        userId: guestUserId,
      }),
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      db.query.followUps.findMany({
        columns: { failedAt: true, input: true, key: true },
        orderBy: { key: "asc" },
        where: { userId },
      }),
    ).resolves.toStrictEqual(
      [
        { failedAt: null, input: { goalId: refusedGoal }, key: refusedGoal },
        { failedAt: expect.any(Date), input: { goalId: brokenGoal }, key: brokenGoal },
      ].toSorted((a, b) => a.key.localeCompare(b.key)),
    );

    expect(starter).toHaveBeenCalledExactlyOnceWith(userId);
  });
});
