import { randomUUID } from "node:crypto";
import { countRows, executeSql, prisma, queryRows, sql } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it, vi } from "vitest";
import {
  createExistingAccount,
  signInAsGuest,
  signInWithPassword,
} from "../../../../auth/src/guests/_test-utils/guest-auth";
import { linkGuestAccount } from "../../../../auth/src/guests/link-guest-account";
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

const PROVENANCE = {
  generatedAt: new Date("2026-09-01T00:00:00Z"),
  model: "test",
  promptVersion: "test",
  runId: "test",
};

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

async function holdCourseHome(homeId: string) {
  const release = Promise.withResolvers<null>();
  const ready = Promise.withResolvers<number>();

  const held = prisma.transaction(
    async (transaction) => {
      await lockCourseHome({ homeId, transaction });

      const [session] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        transaction,
      );

      ready.resolve(session?.pid ?? 0);
      await release.promise;
    },
    { timeout: 12_000 },
  );

  const pid = await ready.promise;
  return { held, pid, release: () => release.resolve(null) };
}

async function waitForBlocked({ count = 1, pid }: { count?: number; pid: number }) {
  return vi.waitFor(
    async () => {
      const waiting = await queryRows(
        sql`
        SELECT pid FROM pg_stat_activity
        WHERE datname = current_database() AND ${pid} = ANY(pg_blocking_pids(pid))
      `,
        { pid: "pg/int4@1" },
      );

      const [first] = waiting;

      if (!first || waiting.length < count) {
        throw new Error(`Expected ${count} writer(s) blocked by database session ${pid}.`);
      }

      return first.pid;
    },
    { interval: 10, timeout: 4000 },
  );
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

    const existingCourse = await prisma.orm.public.Course.create({
      ...PRIVATE_COURSE,
      userId: guest.guestId,
    });

    const goal = await prisma.orm.public.Goal.create(goalData(guest.guestId));
    const { held, pid, release } = await holdCourseHome(account.userId);

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    const writing = (async () => {
      try {
        await waitForBlocked({ pid });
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

    await expect(prisma.orm.public.User.where({ id: guest.guestId }).first()).resolves.toBeNull();

    await expect(prisma.orm.public.Course.where({ id: course.id }).first()).resolves.toMatchObject({
      userId: account.userId,
    });

    await expect(
      prisma.orm.public.Course.where({ id: existingCourse.id }).first(),
    ).resolves.toMatchObject({ userId: account.userId });

    await expect(
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ primaryCourseId: course.id, userId: account.userId });
  });

  it("includes a course committed by an in-flight writer before linking acquires the guest row", async () => {
    const { account, guest } = await createLinkOwners();
    const release = Promise.withResolvers<null>();
    const ready = Promise.withResolvers<number>();

    const writing = prisma.transaction(
      async (transaction) => {
        await lockCourseHome({ homeId: guest.guestId, transaction });

        const course = await transaction.orm.public.Course.create({
          ...PRIVATE_COURSE,
          userId: guest.guestId,
        });

        const goal = await transaction.orm.public.Goal.create({
          ...goalData(guest.guestId),
          primaryCourseId: course.id,
        });

        const [session] = await queryRows(
          sql`SELECT pg_backend_pid() AS pid`,
          { pid: "pg/int4@1" },
          transaction,
        );

        ready.resolve(session?.pid ?? 0);
        await release.promise;
        return { course, goal };
      },
      { timeout: 12_000 },
    );

    const pid = await ready.promise;

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    try {
      await waitForBlocked({ pid });
    } finally {
      release.resolve(null);
    }

    const [saved, linked] = await Promise.all([writing, linking]);

    expect(linked).toMatchObject([{ status: "fulfilled" }]);

    await expect(
      prisma.orm.public.Course.where({ id: saved.course.id }).firstOrThrow(),
    ).resolves.toMatchObject({ userId: account.userId });

    await expect(
      prisma.orm.public.Goal.where({ id: saved.goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ primaryCourseId: saved.course.id, userId: account.userId });
  });

  it("safely refuses a late private chapter while holding a guest with no courses through deletion", async () => {
    const { account, guest } = await createLinkOwners();
    const release = Promise.withResolvers<null>();
    const ready = Promise.withResolvers<number>();
    const identityKey = scopeIdentityKey({ key: randomUUID(), ownerId: guest.guestId });

    const held = prisma.transaction(
      async (transaction) => {
        await queryRows(
          sql`
          SELECT id FROM user_progress WHERE user_id = ${account.userId}::uuid FOR UPDATE
        `,
          {},
          transaction,
        );

        const [session] = await queryRows(
          sql`SELECT pg_backend_pid() AS pid`,
          { pid: "pg/int4@1" },
          transaction,
        );

        ready.resolve(session?.pid ?? 0);
        await release.promise;
      },
      { timeout: 12_000 },
    );

    const pid = await ready.promise;

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    const writing = (async () => {
      try {
        const linkPid = await waitForBlocked({ pid });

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

        await waitForBlocked({ count: 2, pid: linkPid });
        release.resolve(null);
        await held;
        return await result;
      } finally {
        release.resolve(null);
        await held;
      }
    })();

    const [linked, written] = await Promise.all([linking, writing]);

    expect(linked).toMatchObject([{ status: "fulfilled" }]);

    expect(written).toMatchObject([
      { reason: { sqlState: "23503" }, status: "rejected" },
      { reason: { sqlState: "23503" }, status: "rejected" },
    ]);

    await expect(prisma.orm.public.User.where({ id: guest.guestId }).first()).resolves.toBeNull();
    await expect(countRows(prisma.orm.public.Chapter.where({ identityKey }))).resolves.toBe(0);
    await expect(createPrivateCourse(guest.guestId)).rejects.toMatchObject({ sqlState: "23503" });
  });

  it("allows simultaneous and repeated links of one guest without deleting an account", async () => {
    const { account, guest } = await createLinkOwners();

    const course = await prisma.orm.public.Course.create({
      ...PRIVATE_COURSE,
      userId: guest.guestId,
    });

    const links = await Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    expect(links).toMatchObject([{ status: "fulfilled" }, { status: "fulfilled" }]);

    await linkGuestAccount({ account: { id: account.userId }, guestUserId: guest.guestId });
    await linkGuestAccount({ account: { id: account.userId }, guestUserId: account.userId });

    await expect(
      prisma.orm.public.User.where({ id: account.userId }).first(),
    ).resolves.not.toBeNull();

    await expect(prisma.orm.public.User.where({ id: guest.guestId }).first()).resolves.toBeNull();

    await expect(prisma.orm.public.Course.where({ id: course.id }).first()).resolves.toMatchObject({
      userId: account.userId,
    });
  });

  it("retries the rolled-back transfer when a competing writer reverses the guest progress and FK lock order", async () => {
    const { account, guest } = await createLinkOwners();
    const ready = Promise.withResolvers<number>();
    const write = Promise.withResolvers<null>();

    const writing = prisma.transaction(
      async (transaction) => {
        await executeSql(sql`SET LOCAL deadlock_timeout = '5s'`, transaction);

        /** Deliberately invert the settlement lock order to exercise the linker's retry. */
        await queryRows(
          sql`
          SELECT id FROM user_progress WHERE user_id = ${guest.guestId}::uuid FOR UPDATE
        `,
          {},
          transaction,
        );

        const progress = await transaction.orm.public.UserProgress.where({
          userId: guest.guestId,
        }).firstOrThrow();

        const completionDate = getDateInTimeZone({ date: new Date(), timeZone: "UTC" });

        const [session] = await queryRows(
          sql`SELECT pg_backend_pid() AS pid`,
          { pid: "pg/int4@1" },
          transaction,
        );

        ready.resolve(session?.pid ?? 0);
        await write.promise;

        await transaction.orm.public.DailyProgress.create({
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
      { timeout: 12_000 },
    );

    const written = Promise.allSettled([writing]);
    const pid = await ready.promise;

    const linking = Promise.allSettled([
      signInWithPassword({ email: account.email, headers: guest.headers }),
    ]);

    try {
      await waitForBlocked({ pid });
    } finally {
      write.resolve(null);
    }

    const results = await Promise.all([linking, written]);

    expect(results).toMatchObject([[{ status: "fulfilled" }], [{ status: "fulfilled" }]]);

    await expect(prisma.orm.public.User.where({ id: guest.guestId }).first()).resolves.toBeNull();

    await expect(
      prisma.orm.public.DailyProgress.where({ userId: account.userId }).all(),
    ).resolves.toMatchObject([
      { brainPowerEarned: 7, correctAnswers: 1, lessonsCompleted: 1, timeSpentSeconds: 21 },
    ]);

    await expect(
      countRows(prisma.orm.public.DailyProgress.where({ userId: guest.guestId })),
    ).resolves.toBe(0);
  });
});
