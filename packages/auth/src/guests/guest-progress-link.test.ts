import { type TransactionClient, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { waitForBlocked } from "./_test-utils/blocked-sessions";
import { createLearner } from "./_test-utils/learner-data";
import {
  mergeDailyProgress,
  mergeLearningProfile,
  mergeUserProgress,
} from "./_utils/merge-progress";
import { linkGuestAccount } from "./link-guest-account";

const DAY = new Date("2026-09-01T00:00:00Z");
const LATER = new Date("2026-09-02T00:00:00Z");
const TABLES = ["daily_progress", "user_progress", "user_learning_profiles"] as const;
type Table = (typeof TABLES)[number];

async function seed({ table, userId, value }: { table: Table; userId: string; value: number }) {
  switch (table) {
    case "daily_progress":
      return db
        .insert(tables.dailyProgress)
        .values({
          brainPowerEarned: value,
          correctAnswers: value,
          date: DAY,
          dayOfWeek: 2,
          energyAtEnd: value,
          incorrectAnswers: value,
          lessonsCompleted: value,
          timeSpentSeconds: value,
          userId,
        })
        .returning()
        .then(foundRow);
    case "user_progress":
      return db
        .insert(tables.userProgress)
        .values({
          currentEnergy: value,
          lastActiveAt: value > 5 ? LATER : DAY,
          totalBrainPower: BigInt(value),
          userId,
        })
        .onConflictDoUpdate({
          set: {
            currentEnergy: value,
            lastActiveAt: value > 5 ? LATER : DAY,
            totalBrainPower: BigInt(value),
          },
          target: tables.userProgress.userId,
        })
        .returning()
        .then(foundRow);
    case "user_learning_profiles": {
      const goal = foundRow(
        await db
          .insert(tables.goals)
          .values({
            displayName: "Chemistry",
            kind: "learn",
            language: "en",
            prompt: "Learn chemistry",
            subjectIsDiscipline: true,
            title: "Chemistry",
            userId,
          })
          .returning(),
      );

      return db
        .insert(tables.userLearningProfiles)
        .values({
          activeGoalId: goal.id,
          buddyGlasses: value > 5 ? "round" : "star",
          buddyKind: "zu",
          buddyName: `Buddy ${value}`,
          createdAt: DAY,
          memoryEnabled: value > 5,
          shareUsageData: value > 5,
          soundsEnabled: value > 5,
          updatedAt: DAY,
          userId,
        })
        .returning()
        .then(foundRow);
    }
    default:
      throw new Error("Unknown progress table");
  }
}

function read({ table, userId }: { table: Table; userId: string }) {
  switch (table) {
    case "daily_progress":
      return db.query.dailyProgress.findMany({ where: { userId } });
    case "user_progress":
      return db.query.userProgress.findMany({ where: { userId } });
    case "user_learning_profiles":
      return db.query.userLearningProfiles.findMany({ where: { userId } });
    default:
      throw new Error("Unknown progress table");
  }
}

function merge({
  guestUserId,
  table,
  transaction,
  userId,
}: {
  guestUserId: string;
  table: Table;
  transaction: TransactionClient;
  userId: string;
}) {
  const context = { guestUserId, transaction, userId };

  switch (table) {
    case "daily_progress":
      return mergeDailyProgress(context);
    case "user_progress":
      return mergeUserProgress(context);
    case "user_learning_profiles":
      return mergeLearningProfile(context);
    default:
      throw new Error("Unknown progress table");
  }
}

async function holdRows({ table, userIds }: { table: Table; userIds: string[] }) {
  const ready = Promise.withResolvers<number>();
  const release = Promise.withResolvers<null>();

  const held = db.transaction(
    async (transaction) => {
      await transaction.execute(
        sql`SELECT id FROM ${sql.identifier(table)} WHERE user_id = ANY(${sql.param(userIds)}::uuid[]) FOR UPDATE`,
      );

      const [backend] = (
        await transaction.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)
      ).rows;

      ready.resolve(backend!.pid);
      await release.promise;
    },
    { timeoutMs: 12_000 },
  );

  const blocker = await ready.promise;
  return { blocker, held, release };
}

async function removeAccountRows({ table, userId }: { table: Table; userId: string }) {
  switch (table) {
    case "daily_progress":
      return db.delete(tables.dailyProgress).where(eq(tables.dailyProgress.userId, userId));
    case "user_progress":
      return db.delete(tables.userProgress).where(eq(tables.userProgress.userId, userId));
    case "user_learning_profiles":
      return db
        .delete(tables.userLearningProfiles)
        .where(eq(tables.userLearningProfiles.userId, userId));
    default:
      throw new Error("Unknown progress table");
  }
}

function expectedCombined(table: Table) {
  switch (table) {
    case "daily_progress":
      return {
        brainPowerEarned: 10,
        correctAnswers: 10,
        energyAtEnd: 7,
        incorrectAnswers: 10,
        lessonsCompleted: 10,
        timeSpentSeconds: 10,
      };
    case "user_progress":
      return { currentEnergy: 7, lastActiveAt: LATER, totalBrainPower: 10n };
    case "user_learning_profiles":
      return {};
    default:
      throw new Error("Unknown progress table");
  }
}

async function assertCombined({ table, userId }: { table: Table; userId: string }) {
  await expect(read({ table, userId })).resolves.toMatchObject([expectedCombined(table)]);
}

describe("guest progress linking", () => {
  it.each(TABLES)("merges concurrent first %s rows atomically", async (table) => {
    const [accountId, firstId, secondId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLearner({ isAnonymous: true }),
    ]);

    await removeAccountRows({ table, userId: accountId });
    const guestIds = [firstId, secondId];

    await Promise.all([
      seed({ table, userId: firstId, value: 3 }),
      seed({ table, userId: secondId, value: 7 }),
    ]);

    const lock = await holdRows({ table, userIds: guestIds });

    const transfers = Promise.allSettled(
      guestIds.map((guestUserId) =>
        db.transaction((transaction) =>
          merge({ guestUserId, table, transaction, userId: accountId }),
        ),
      ),
    );

    try {
      await waitForBlocked({ blocker: lock.blocker, count: 2 });
    } finally {
      lock.release.resolve(null);
      await lock.held;
    }

    await expect(transfers).resolves.toMatchObject([
      { status: "fulfilled" },
      { status: "fulfilled" },
    ]);

    await assertCombined({ table, userId: accountId });

    await expect(
      Promise.all(guestIds.map((userId) => read({ table, userId }))),
    ).resolves.toStrictEqual([[], []]);
  });

  it.each(TABLES)(
    "merges a %s account row inserted while the guest transfer is waiting",
    async (table) => {
      const [accountId, guestId] = await Promise.all([
        createLearner({ isAnonymous: false }),
        createLearner({ isAnonymous: true }),
      ]);

      await removeAccountRows({ table, userId: accountId });
      const guestRow = await seed({ table, userId: guestId, value: 3 });
      const lock = await holdRows({ table, userIds: [guestId] });

      const transfer = Promise.allSettled([
        db.transaction((transaction) =>
          merge({ guestUserId: guestId, table, transaction, userId: accountId }),
        ),
      ]);

      try {
        await waitForBlocked({ blocker: lock.blocker, count: 1 });
        await seed({ table, userId: accountId, value: 7 });
      } finally {
        lock.release.resolve(null);
        await lock.held;
      }

      await expect(transfer).resolves.toMatchObject([{ status: "fulfilled" }]);

      await assertCombined({ table, userId: accountId });

      await expect(read({ table, userId: guestId })).resolves.toStrictEqual([]);

      const rows = await read({ table, userId: accountId });

      expect(rows[0]?.id).not.toBe(guestRow.id);
    },
  );

  it.each(["daily_progress", "user_progress"] as const)(
    "keeps %s maxima written after the merge reads",
    async (table) => {
      const [accountId, guestId] = await Promise.all([
        createLearner({ isAnonymous: false }),
        createLearner({ isAnonymous: true }),
      ]);

      await Promise.all([
        seed({ table, userId: accountId, value: 3 }),
        seed({ table, userId: guestId, value: 7 }),
      ]);

      const ready = Promise.withResolvers<number>();
      const write = Promise.withResolvers<null>();

      const held = db.transaction(async (transaction) => {
        await transaction.execute(
          sql`SELECT id FROM ${sql.identifier(table)} WHERE user_id = ${accountId}::uuid FOR UPDATE`,
        );

        const [backend] = (
          await transaction.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)
        ).rows;

        ready.resolve(backend!.pid);
        await write.promise;

        if (table === "daily_progress") {
          await transaction
            .update(tables.dailyProgress)
            .set({ energyAtEnd: 99 })
            .where(eq(tables.dailyProgress.userId, accountId));
        } else {
          await transaction
            .update(tables.userProgress)
            .set({ currentEnergy: 99, lastActiveAt: new Date("2026-09-03T00:00:00Z") })
            .where(eq(tables.userProgress.userId, accountId));
        }
      });

      const blocker = await ready.promise;

      const transfer = db.transaction((transaction) =>
        merge({ guestUserId: guestId, table, transaction, userId: accountId }),
      );

      try {
        await waitForBlocked({ blocker, count: 1 });
      } finally {
        write.resolve(null);
        await held;
      }

      await transfer;

      const energy =
        table === "daily_progress"
          ? foundRow(await db.query.dailyProgress.findFirst({ where: { userId: accountId } }))
          : foundRow(await db.query.userProgress.findFirst({ where: { userId: accountId } }));

      const expected =
        table === "daily_progress"
          ? { energyAtEnd: 99 }
          : {
              currentEnergy: 99,
              lastActiveAt: new Date("2026-09-03T00:00:00Z"),
              totalBrainPower: 10n,
            };

      expect(energy).toMatchObject(expected);
    },
  );

  it.each([
    { active: false, picked: false },
    { active: true, picked: true },
  ])(
    "keeps account settings and buddy (picked: $picked, guest goal: $active)",
    async ({ active, picked }) => {
      const [accountId, guestId] = await Promise.all([
        createLearner({ isAnonymous: false }),
        createLearner({ isAnonymous: true }),
      ]);

      const table = "user_learning_profiles";

      const [accountRow, guestRow] = await Promise.all([
        seed({ table, userId: accountId, value: 7 }),
        seed({ table, userId: guestId, value: 3 }),
      ]);

      if (!active) {
        await db
          .update(tables.userLearningProfiles)
          .set({ activeGoalId: null })
          .where(eq(tables.userLearningProfiles.userId, guestId));
      }

      if (!picked) {
        await db
          .update(tables.userLearningProfiles)
          .set({ buddyKind: null })
          .where(eq(tables.userLearningProfiles.userId, accountId));
      }

      await db.transaction((transaction) =>
        mergeLearningProfile({ guestUserId: guestId, transaction, userId: accountId }),
      );

      const profile = foundRow(
        await db.query.userLearningProfiles.findFirst({ where: { userId: accountId } }),
      );

      const guestGoalId = "activeGoalId" in guestRow ? guestRow.activeGoalId : null;
      const accountGoalId = "activeGoalId" in accountRow ? accountRow.activeGoalId : null;

      expect(profile).toMatchObject({
        ...accountRow,
        activeGoalId: active ? guestGoalId : accountGoalId,
        buddyGlasses: picked ? "round" : "star",
        buddyKind: "zu",
        buddyName: picked ? "Buddy 7" : "Buddy 3",
        updatedAt: expect.any(Date),
      });

      expect(profile.updatedAt.getTime()).toBeGreaterThan(DAY.getTime());
    },
  );

  it("takes the guest's usage data choice when the account has none", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const table = "user_learning_profiles";

    await Promise.all([
      seed({ table, userId: accountId, value: 7 }),
      seed({ table, userId: guestId, value: 3 }),
    ]);

    await db
      .update(tables.userLearningProfiles)
      .set({ shareUsageData: null })
      .where(eq(tables.userLearningProfiles.userId, accountId));

    await db.transaction((transaction) =>
      mergeLearningProfile({ guestUserId: guestId, transaction, userId: accountId }),
    );

    await expect(
      db.query.userLearningProfiles.findFirst({ where: { userId: accountId } }),
    ).resolves.toMatchObject({ shareUsageData: false });
  });

  it.each(TABLES)("preserves the guest's entire unique %s snapshot", async (table) => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    await removeAccountRows({ table, userId: accountId });
    const row = await seed({ table, userId: guestId, value: 3 });

    await db.transaction((transaction) =>
      merge({ guestUserId: guestId, table, transaction, userId: accountId }),
    );

    await expect(read({ table, userId: accountId })).resolves.toStrictEqual([
      { ...row, userId: accountId },
    ]);

    await expect(read({ table, userId: guestId })).resolves.toStrictEqual([]);
  });

  it("links two full guest sessions with additive progress and account settings", async () => {
    const [accountId, firstId, secondId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLearner({ isAnonymous: true }),
    ]);

    await seed({ table: "user_progress", userId: accountId, value: 0 });

    await Promise.all(
      TABLES.flatMap((table) => [
        seed({ table, userId: firstId, value: 3 }),
        seed({ table, userId: secondId, value: 7 }),
      ]),
    );

    const lock = await holdRows({ table: "daily_progress", userIds: [firstId, secondId] });

    const links = Promise.allSettled(
      [firstId, secondId].map((guestUserId) =>
        linkGuestAccount({ account: { id: accountId }, guestUserId }),
      ),
    );

    try {
      await waitForBlocked({ blocker: lock.blocker, count: 2 });
    } finally {
      lock.release.resolve(null);
      await lock.held;
    }

    await expect(links).resolves.toMatchObject([{ status: "fulfilled" }, { status: "fulfilled" }]);

    await Promise.all(TABLES.map((table) => assertCombined({ table, userId: accountId })));

    await expect(
      db.$count(tables.users, matching.users({ id: { in: [firstId, secondId] } })),
    ).resolves.toBe(0);
  });
});
