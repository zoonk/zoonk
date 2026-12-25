import { randomUUID } from "node:crypto";
import { db, foundRow, sql, tables } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { describe, expect, it } from "vitest";
import { holdTransaction, waitForBlocked } from "./_test-utils/blocked-sessions";
import { createGoal, createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

async function readMarks({ goalIds }: { goalIds: string[] }) {
  const plans = await db.query.plans.findMany({
    columns: { goalId: true, inputVersion: true },
    orderBy: { goalId: "asc" },
    where: { goalId: { in: [...goalIds] } },
  });

  return { plans };
}

async function createLearnersWithPlans() {
  const [accountId, guestId] = await Promise.all([
    createLearner({ isAnonymous: false }),
    createLearner({ isAnonymous: true }),
  ]);

  const goals = await Promise.all([createGoal(accountId), createGoal(guestId)]);

  await Promise.all(
    goals.map((goal) =>
      db.insert(tables.plans).values({ goalId: goal.id }).returning().then(foundRow),
    ),
  );

  return { accountId, goalIds: goals.map((goal) => goal.id), guestId };
}

function createMindMap({
  identityKey = randomUUID(),
  ownerId,
  visibility,
}: {
  identityKey?: string;
  ownerId: string | null;
  visibility: "private" | "public";
}) {
  return db
    .insert(tables.mindMaps)
    .values({
      identityKey,
      language: "en",
      normalizedTitle: "cells",
      ownerId,
      scope: "",
      title: "Cells",
      visibility,
    })
    .returning()
    .then(foundRow);
}

function mapRequest({
  clientKey,
  mindMapId,
  userId,
}: {
  clientKey: string;
  mindMapId: string;
  userId: string;
}) {
  return {
    clientKey,
    inputHash: clientKey,
    language: "en",
    mindMapId,
    status: "linked" as const,
    userId,
  };
}

describe(linkGuestAccount, () => {
  it("transfers a guest's writing admission without changing its date or prompt exposure", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const receipt = foundRow(
      await db
        .insert(tables.writingAdmissions)
        .values({
          extra: true,
          id: randomUUID(),
          itemIds: [randomUUID()],
          localDate: new Date("2026-11-20"),
          userId: guestId,
        })
        .returning(),
    );

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      db.query.writingAdmissions.findFirst({ where: { id: receipt.id } }),
    ).resolves.toStrictEqual({ ...receipt, userId: accountId });
  });

  it("keeps a guest's open test-out when they sign in", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const goal = await createGoal(guestId);

    const sitting = foundRow(
      await db
        .insert(tables.testOuts)
        .values({ chapterId: randomUUID(), goalId: goal.id, userId: guestId })
        .returning(),
    );

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(db.query.testOuts.findFirst({ where: { id: sitting.id } })).resolves.toStrictEqual(
      { ...sitting, userId: accountId },
    );
  });

  it("marks the account's and the guest's plans changed", async () => {
    const { accountId, goalIds, guestId } = await createLearnersWithPlans();
    const before = await readMarks({ goalIds });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(readMarks({ goalIds })).resolves.toStrictEqual({
      plans: before.plans.map((plan) => ({ ...plan, inputVersion: plan.inputVersion + 1 })),
    });
  });

  it("moves a guest's private course, its skills and pictures included, so deleting the guest keeps them", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const id = randomUUID();
    const privateRow = { ownerId: guestId, visibility: "private" as const };
    const provenance = { model: "test-model", promptVersion: "test", runId: `test-run-${id}` };

    const [skill, picture] = await Promise.all([
      db
        .insert(tables.skills)
        .values({
          ...privateRow,
          ...provenance,
          description: "A private idea in one sentence",
          identityKey: `private:${guestId}:skill:${id}`,
          language: "en",
          name: `Private skill ${id}`,
          normalizedName: `private skill ${id}`,
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.mediaAssets)
        .values({
          ...privateRow,
          ...provenance,
          kind: "image",
          reuseKey: `private:${guestId}:image:${id}`,
          url: `https://store.private.blob.vercel-storage.com/images/${guestId}/step-${id}.webp`,
        })
        .returning()
        .then(foundRow),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(db.query.users.findFirst({ where: { id: guestId } })).resolves.toBeUndefined();

    await expect(
      db.query.skills.findFirst({ columns: { ownerId: true }, where: { id: skill.id } }),
    ).resolves.toStrictEqual({ ownerId: accountId });

    await expect(
      db.query.mediaAssets.findFirst({ columns: { ownerId: true }, where: { id: picture.id } }),
    ).resolves.toStrictEqual({ ownerId: accountId });
  });

  it("changes nothing when another sign-in already moved the guest", async () => {
    const { accountId, goalIds, guestId } = await createLearnersWithPlans();
    const link = { account: { id: accountId }, guestUserId: guestId };
    await linkGuestAccount(link);
    const linked = await readMarks({ goalIds });

    await linkGuestAccount(link);

    await expect(readMarks({ goalIds })).resolves.toStrictEqual(linked);
  });

  it("moves a guest's mind maps, map requests and their owed runs, keeping the account's save of the same map", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const [privateMap, publicMap] = await Promise.all([
      createMindMap({ ownerId: guestId, visibility: "private" }),
      createMindMap({ ownerId: null, visibility: "public" }),
    ]);

    const saved = `saved:${publicMap.id}`;

    await db
      .insert(tables.learnerMindMaps)
      .values([
        mapRequest({ clientKey: "guest-request", mindMapId: privateMap.id, userId: guestId }),
        mapRequest({ clientKey: saved, mindMapId: publicMap.id, userId: guestId }),
        mapRequest({ clientKey: saved, mindMapId: publicMap.id, userId: accountId }),
      ]);

    const reading = foundRow(
      await db
        .insert(tables.learnerMindMaps)
        .values({ clientKey: "reading", inputHash: "reading", language: "en", userId: guestId })
        .returning(),
    );

    const owedRun = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { learnerMapId: reading.id },
          key: reading.id,
          kind: "makeMindMap",
          userId: guestId,
        })
        .returning(),
    );

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      db.query.mindMaps.findFirst({ where: { id: privateMap.id } }).then(foundRow),
    ).resolves.toMatchObject({ ownerId: accountId });

    await expect(
      db.query.followUps.findFirst({ where: { id: owedRun.id } }).then(foundRow),
    ).resolves.toMatchObject({ userId: accountId });

    const rows = await db.query.learnerMindMaps.findMany({
      columns: { clientKey: true, mindMapId: true, userId: true },
      orderBy: { clientKey: "asc" },
      where: { userId: { in: [accountId, guestId] } },
    });

    expect(rows).toStrictEqual([
      { clientKey: "guest-request", mindMapId: privateMap.id, userId: accountId },
      { clientKey: "reading", mindMapId: null, userId: accountId },
      { clientKey: saved, mindMapId: publicMap.id, userId: accountId },
    ]);
  });

  it("moves a guest's private keys into the account's, so the account's same request finds the guest's map", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const [guestMap, guestDuplicate, accountMap] = await Promise.all([
      createMindMap({
        identityKey: scopeIdentityKey({ key: "request:only-guest", ownerId: guestId }),
        ownerId: guestId,
        visibility: "private",
      }),
      createMindMap({
        identityKey: scopeIdentityKey({ key: "request:both", ownerId: guestId }),
        ownerId: guestId,
        visibility: "private",
      }),
      createMindMap({
        identityKey: scopeIdentityKey({ key: "request:both", ownerId: accountId }),
        ownerId: accountId,
        visibility: "private",
      }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    const maps = await db.query.mindMaps.findMany({
      columns: { id: true, identityKey: true, ownerId: true },
      where: { id: { in: [guestMap.id, guestDuplicate.id, accountMap.id] } },
    });

    expect(maps).toHaveLength(3);

    expect(maps).toStrictEqual(
      expect.arrayContaining([
        {
          id: guestMap.id,
          identityKey: scopeIdentityKey({ key: "request:only-guest", ownerId: accountId }),
          ownerId: accountId,
        },
        { id: accountMap.id, identityKey: accountMap.identityKey, ownerId: accountId },
      ]),
    );
  });

  it("marks the account before it takes any lock of its own rows", async () => {
    const { accountId, guestId } = await createLearnersWithPlans();

    const writing = await holdTransaction((transaction) =>
      transaction
        .execute<{ id: string }>(sql`SELECT id FROM users WHERE id = ${accountId}::uuid FOR UPDATE`)
        .then(({ rows }) => rows),
    );

    const linking = linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    try {
      await waitForBlocked({ blocker: writing.blocker, count: 1 });

      const [advisory, guestRows] = await Promise.all([
        db
          .execute<{ pid: number }>(sql`
          SELECT lock.pid FROM pg_locks AS lock
          WHERE lock.locktype = 'advisory' AND ${writing.blocker}::int = ANY(pg_blocking_pids(lock.pid))
        `)
          .then(({ rows }) => rows),
        db.transaction((transaction) =>
          transaction
            .execute<{ id: string }>(sql`
            SELECT id FROM users WHERE id = ${guestId}::uuid FOR UPDATE SKIP LOCKED
          `)
            .then(({ rows }) => rows),
        ),
      ]);

      expect({ advisory, guestRows: guestRows.length }).toStrictEqual({
        advisory: [],
        guestRows: 1,
      });
    } finally {
      writing.release();
    }

    await writing.held;
    await linking;

    await expect(db.query.users.findFirst({ where: { id: guestId } })).resolves.toBeUndefined();
  });

  it("marks a plan another link moved into the account while this one waited", async () => {
    const [accountId, ...guestIds] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLearner({ isAnonymous: true }),
    ]);

    const goals = await Promise.all(guestIds.map((guestId) => createGoal(guestId)));
    const goalIds = goals.map((goal) => goal.id);

    await Promise.all(
      goalIds.map((goalId) =>
        db.insert(tables.plans).values({ goalId }).returning().then(foundRow),
      ),
    );

    const before = await readMarks({ goalIds });

    const writing = await holdTransaction((transaction) =>
      transaction
        .execute<{ id: string }>(sql`SELECT id FROM users WHERE id = ${accountId}::uuid FOR UPDATE`)
        .then(({ rows }) => rows),
    );

    const linking = Promise.all(
      guestIds.map((guestUserId) => linkGuestAccount({ account: { id: accountId }, guestUserId })),
    );

    try {
      await waitForBlocked({ blocker: writing.blocker, count: 2 });
    } finally {
      writing.release();
    }

    await writing.held;
    await linking;
    const after = await readMarks({ goalIds });

    expect(
      after.plans
        .map((plan, index) => plan.inputVersion - (before.plans[index]?.inputVersion ?? 0))
        .toSorted((first, second) => first - second),
    ).toStrictEqual([1, 2]);
  });
});
