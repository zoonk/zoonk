import { randomUUID } from "node:crypto";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import {
  holdTransaction,
  waitForBlocked,
} from "../../../../auth/src/guests/_test-utils/blocked-sessions";
import {
  createExistingAccount,
  signInAsGuest,
  signInWithPassword,
} from "../../../../auth/src/guests/_test-utils/guest-auth";
import { linkGuestAccount } from "../../../../auth/src/guests/link-guest-account";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { createLibraryChapter } from "../chapters/create-library-chapter";
import { findOrCreateGoalCourse } from "./find-or-create-goal-course";
import { setGoalPrimaryCourse } from "./goal-primary-course";

const PRIVATE_COURSE = {
  language: "en",
  normalizedTitle: "existing private",
  slug: "existing-private",
  title: "Existing private",
  visibility: "private" as const,
};

const PROVENANCE = generatedProvenance({ generatedAt: new Date("2026-09-01T00:00:00Z") });

async function createPrivateCourse(ownerId: string) {
  return findOrCreateGoalCourse({
    format: "personalized",
    provenance: PROVENANCE,
    scope: { language: "en", ownerId, targetLanguage: null },
    title: "Late internal approval process",
  });
}

async function createLinkOwners() {
  const [account, guest] = await Promise.all([
    createExistingAccount({ createdAt: PROVENANCE.generatedAt }),
    signInAsGuest(),
  ]);

  return { account, guest };
}

function goalData(userId: string) {
  return {
    displayName: "Approvals",
    kind: "learn" as const,
    language: "en",
    prompt: "Learn internal approvals",
    subjectIsDiscipline: false,
    title: "Approvals",
    userId,
  };
}

describe("guest linking during private curriculum persistence", () => {
  it("preserves a private course committed while linking waits for the destination home", async () => {
    const { account, guest } = await createLinkOwners();

    const existingCourse = foundRow(
      await db
        .insert(tables.courses)
        .values({ ...PRIVATE_COURSE, userId: guest.guestId })
        .returning(),
    );

    const goal = foundRow(
      await db.insert(tables.goals).values(goalData(guest.guestId)).returning(),
    );

    const { blocker, held, release } = await holdTransaction((transaction) =>
      lockCourseHome({ homeId: account.userId, transaction }),
    );

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    const writing = (async () => {
      try {
        await waitForBlocked({ blocker, count: 1 });
        const { course } = await createPrivateCourse(guest.guestId);
        await setGoalPrimaryCourse({ courseId: course.id, goalId: goal.id });
        return course;
      } finally {
        release();
        await held;
      }
    })();

    const [course, linked] = await Promise.all([writing, linking]);

    expect(linked).toMatchObject([{ status: "fulfilled" }]);

    await expect(
      db.query.users.findFirst({ where: { id: guest.guestId } }),
    ).resolves.toBeUndefined();

    await expect(db.query.courses.findFirst({ where: { id: course.id } })).resolves.toMatchObject({
      userId: account.userId,
    });

    await expect(
      db.query.courses.findFirst({ where: { id: existingCourse.id } }),
    ).resolves.toMatchObject({ userId: account.userId });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ primaryCourseId: course.id, userId: account.userId });
  });

  it("includes a course committed by an in-flight writer before linking acquires the guest row", async () => {
    const { account, guest } = await createLinkOwners();

    const {
      blocker,
      held: writing,
      release,
    } = await holdTransaction(async (transaction) => {
      await lockCourseHome({ homeId: guest.guestId, transaction });

      const course = foundRow(
        await transaction
          .insert(tables.courses)
          .values({ ...PRIVATE_COURSE, userId: guest.guestId })
          .returning(),
      );

      const goal = foundRow(
        await transaction
          .insert(tables.goals)
          .values({ ...goalData(guest.guestId), primaryCourseId: course.id })
          .returning(),
      );

      return { course, goal };
    });

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    try {
      await waitForBlocked({ blocker, count: 1 });
    } finally {
      release();
    }

    const [saved, linked] = await Promise.all([writing, linking]);

    expect(linked).toMatchObject([{ status: "fulfilled" }]);

    await expect(
      db.query.courses.findFirst({ where: { id: saved.course.id } }).then(foundRow),
    ).resolves.toMatchObject({ userId: account.userId });

    await expect(
      db.query.goals.findFirst({ where: { id: saved.goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ primaryCourseId: saved.course.id, userId: account.userId });
  });

  it("safely refuses a late private chapter while holding a guest with no courses through deletion", async () => {
    const { account, guest } = await createLinkOwners();
    const identityKey = scopeIdentityKey({ key: randomUUID(), ownerId: guest.guestId });

    const { blocker, held, release } = await holdTransaction(async (transaction) => {
      await transaction.execute(sql`
        SELECT id FROM user_progress WHERE user_id = ${account.userId}::uuid FOR UPDATE
      `);
    });

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    const writing = (async () => {
      try {
        await waitForBlocked({ blocker, count: 1 });

        const result = Promise.allSettled([
          createLibraryChapter({
            description: "A private workflow chapter",
            homeCourseId: null,
            identityKey,
            language: "en",
            level: "beginner",
            objectives: ["Follow internal approvals"],
            ownerId: guest.guestId,
            provenance: PROVENANCE,
            targetLanguage: null,
            title: "Internal approvals",
          }),
          createPrivateCourse(guest.guestId),
        ]);

        await waitForBlocked({ blocker, count: 3 });
        release();
        await held;
        return await result;
      } finally {
        release();
        await held;
      }
    })();

    const [linked, written] = await Promise.all([linking, writing]);

    expect(linked).toMatchObject([{ status: "fulfilled" }]);

    expect(written).toMatchObject([
      { reason: { cause: { code: "23503" } }, status: "rejected" },
      { reason: { cause: { code: "23503" } }, status: "rejected" },
    ]);

    await expect(
      db.query.users.findFirst({ where: { id: guest.guestId } }),
    ).resolves.toBeUndefined();

    await expect(
      db.$count(tables.chapters, eq(tables.chapters.identityKey, identityKey)),
    ).resolves.toBe(0);

    await expect(createPrivateCourse(guest.guestId)).rejects.toMatchObject({
      cause: { code: "23503" },
    });
  });

  it("allows simultaneous and repeated links of one guest without deleting an account", async () => {
    const { account, guest } = await createLinkOwners();

    const course = foundRow(
      await db
        .insert(tables.courses)
        .values({ ...PRIVATE_COURSE, userId: guest.guestId })
        .returning(),
    );

    const links = await Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    expect(links).toMatchObject([{ status: "fulfilled" }, { status: "fulfilled" }]);

    await linkGuestAccount({ account: { id: account.userId }, guestUserId: guest.guestId });
    await linkGuestAccount({ account: { id: account.userId }, guestUserId: account.userId });

    await expect(
      db.query.users.findFirst({ where: { id: account.userId } }),
    ).resolves.toBeDefined();

    await expect(
      db.query.users.findFirst({ where: { id: guest.guestId } }),
    ).resolves.toBeUndefined();

    await expect(db.query.courses.findFirst({ where: { id: course.id } })).resolves.toMatchObject({
      userId: account.userId,
    });
  });

  it("retries the rolled-back transfer when a competing writer reverses the guest progress and FK lock order", async () => {
    const { account, guest } = await createLinkOwners();
    const ready = Promise.withResolvers<number>();
    const write = Promise.withResolvers<null>();

    const writing = db.transaction(
      async (transaction) => {
        await transaction.execute(sql`SET LOCAL deadlock_timeout = '5s'`);

        /** Deliberately invert the settlement lock order to exercise the linker's retry. */
        await transaction.execute(sql`
          SELECT id FROM user_progress WHERE user_id = ${guest.guestId}::uuid FOR UPDATE
        `);

        const progress = foundRow(
          await transaction.query.userProgress.findFirst({ where: { userId: guest.guestId } }),
        );

        const completionDate = getDateInTimeZone({ date: new Date(), timeZone: "UTC" });

        const {
          rows: [session],
        } = await transaction.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`);

        ready.resolve(session?.pid ?? 0);
        await write.promise;

        await transaction
          .insert(tables.dailyProgress)
          .values({
            brainPowerEarned: 7,
            correctAnswers: 1,
            date: completionDate,
            dayOfWeek: completionDate.getUTCDay(),
            energyAtEnd: progress.currentEnergy + 1,
            lessonsCompleted: 1,
            timeSpentSeconds: 21,
            userId: guest.guestId,
          });

        return completionDate;
      },
      { timeoutMs: 12_000 },
    );

    const written = Promise.allSettled([writing]);
    const pid = await ready.promise;

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    try {
      await waitForBlocked({ blocker: pid, count: 1 });
    } finally {
      write.resolve(null);
    }

    const results = await Promise.all([linking, written]);

    expect(results).toMatchObject([[{ status: "fulfilled" }], [{ status: "fulfilled" }]]);

    await expect(
      db.query.users.findFirst({ where: { id: guest.guestId } }),
    ).resolves.toBeUndefined();

    await expect(
      db.query.dailyProgress.findMany({ where: { userId: account.userId } }),
    ).resolves.toMatchObject([
      { brainPowerEarned: 7, correctAnswers: 1, lessonsCompleted: 1, timeSpentSeconds: 21 },
    ]);

    await expect(
      db.$count(tables.dailyProgress, eq(tables.dailyProgress.userId, guest.guestId)),
    ).resolves.toBe(0);
  });
});
