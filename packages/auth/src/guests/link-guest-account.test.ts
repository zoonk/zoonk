import { randomUUID } from "node:crypto";
import { prisma, queryRows, sql } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { describe, expect, it } from "vitest";
import { holdTransaction, waitForBlocked } from "./_test-utils/blocked-sessions";
import { createGoal, createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

async function readMarks({ goalIds }: { goalIds: string[] }) {
  const plans = await prisma.orm.public.Plan.where((row) => row.goalId.in(goalIds))
    .orderBy((row) => row.goalId.asc())
    .select("goalId", "inputVersion")
    .all();

  return { plans };
}

async function createLearnersWithPlans() {
  const [accountId, guestId] = await Promise.all([
    createLearner({ isAnonymous: false }),
    createLearner({ isAnonymous: true }),
  ]);

  const goals = await Promise.all([createGoal(accountId), createGoal(guestId)]);
  await Promise.all(goals.map((goal) => prisma.orm.public.Plan.create({ goalId: goal.id })));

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
  return prisma.orm.public.MindMap.create({
    identityKey,
    language: "en",
    normalizedTitle: "cells",
    ownerId,
    scope: "",
    title: "Cells",
    visibility,
  });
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

    const receipt = await prisma.orm.public.WritingAdmission.create({
      extra: true,
      id: randomUUID(),
      itemIds: [randomUUID()],
      localDate: new Date("2026-11-20"),
      userId: guestId,
    });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      prisma.orm.public.WritingAdmission.where({ id: receipt.id }).first(),
    ).resolves.toStrictEqual({ ...receipt, userId: accountId });
  });

  it("keeps a guest's open test-out when they sign in", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const goal = await createGoal(guestId);

    const sitting = await prisma.orm.public.TestOut.create({
      chapterId: randomUUID(),
      goalId: goal.id,
      userId: guestId,
    });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      prisma.orm.public.TestOut.where({ id: sitting.id }).first(),
    ).resolves.toStrictEqual({ ...sitting, userId: accountId });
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
      prisma.orm.public.Skill.create({
        ...privateRow,
        ...provenance,
        description: "A private idea in one sentence",
        identityKey: `private:${guestId}:skill:${id}`,
        language: "en",
        name: `Private skill ${id}`,
        normalizedName: `private skill ${id}`,
      }),
      prisma.orm.public.MediaAsset.create({
        ...privateRow,
        ...provenance,
        kind: "image",
        reuseKey: `private:${guestId}:image:${id}`,
        url: `https://store.private.blob.vercel-storage.com/images/${guestId}/step-${id}.webp`,
      }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(prisma.orm.public.User.where({ id: guestId }).first()).resolves.toBeNull();

    await expect(
      prisma.orm.public.Skill.where({ id: skill.id }).select("ownerId").first(),
    ).resolves.toStrictEqual({ ownerId: accountId });

    await expect(
      prisma.orm.public.MediaAsset.where({ id: picture.id }).select("ownerId").first(),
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

    await prisma.orm.public.LearnerMindMap.createAndCount([
      mapRequest({ clientKey: "guest-request", mindMapId: privateMap.id, userId: guestId }),
      mapRequest({ clientKey: saved, mindMapId: publicMap.id, userId: guestId }),
      mapRequest({ clientKey: saved, mindMapId: publicMap.id, userId: accountId }),
    ]);

    const reading = await prisma.orm.public.LearnerMindMap.create({
      clientKey: "reading",
      inputHash: "reading",
      language: "en",
      userId: guestId,
    });

    const owedRun = await prisma.orm.public.FollowUp.create({
      input: { learnerMapId: reading.id },
      key: reading.id,
      kind: "makeMindMap",
      userId: guestId,
    });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      prisma.orm.public.MindMap.where({ id: privateMap.id }).firstOrThrow(),
    ).resolves.toMatchObject({ ownerId: accountId });

    await expect(
      prisma.orm.public.FollowUp.where({ id: owedRun.id }).firstOrThrow(),
    ).resolves.toMatchObject({ userId: accountId });

    const rows = await prisma.orm.public.LearnerMindMap.where((row) =>
      row.userId.in([accountId, guestId]),
    )
      .orderBy((row) => row.clientKey.asc())
      .select("clientKey", "mindMapId", "userId")
      .all();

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

    const maps = await prisma.orm.public.MindMap.where((row) =>
      row.id.in([guestMap.id, guestDuplicate.id, accountMap.id]),
    )
      .select("id", "identityKey", "ownerId")
      .all();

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
      queryRows(
        sql`SELECT id FROM users WHERE id = ${accountId}::uuid FOR UPDATE`,
        {},
        transaction,
      ),
    );

    const linking = linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    try {
      await waitForBlocked({ blocker: writing.blocker, count: 1 });

      const [advisory, guestRows] = await Promise.all([
        queryRows(
          sql`
          SELECT lock.pid FROM pg_locks AS lock
          WHERE lock.locktype = 'advisory' AND ${writing.blocker}::int = ANY(pg_blocking_pids(lock.pid))
        `,
          { pid: "pg/int4@1" },
        ),
        prisma.transaction((transaction) =>
          queryRows(
            sql`
            SELECT id FROM users WHERE id = ${guestId}::uuid FOR UPDATE SKIP LOCKED
          `,
            { id: "pg/text@1" },
            transaction,
          ),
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

    await expect(prisma.orm.public.User.where({ id: guestId }).first()).resolves.toBeNull();
  });

  it("marks a plan another link moved into the account while this one waited", async () => {
    const [accountId, ...guestIds] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLearner({ isAnonymous: true }),
    ]);

    const goals = await Promise.all(guestIds.map((guestId) => createGoal(guestId)));
    const goalIds = goals.map((goal) => goal.id);
    await Promise.all(goalIds.map((goalId) => prisma.orm.public.Plan.create({ goalId })));
    const before = await readMarks({ goalIds });

    const writing = await holdTransaction((transaction) =>
      queryRows(
        sql`SELECT id FROM users WHERE id = ${accountId}::uuid FOR UPDATE`,
        {},
        transaction,
      ),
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
