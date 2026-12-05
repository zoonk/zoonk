import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { API_URL } from "@zoonk/utils/url";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { listOwed } from "../_test-utils/follow-ups";
import { FOLLOW_UP_SECRET_HEADER, type FollowUp } from "./follow-up-contract";
import { endFollowUp, listFollowUps, listLearnersWithOldFollowUps } from "./follow-up-rows";
import { registerFollowUpStarter } from "./follow-up-starter";
import { oweFollowUps } from "./owe-follow-ups";

const LESSON_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";

function writeLesson(lessonId = LESSON_ID): FollowUp {
  return { input: { lessonId }, kind: "writeLesson" };
}

function prepareGoal(lessonsAskedAt: number | null): FollowUp {
  return { input: { goalId: LESSON_ID, lessonsAskedAt }, kind: "prepareGoalLessons" };
}

describe(oweFollowUps, () => {
  it("skips a terminal failure until a new ask rearms that row once", async () => {
    const user = await userFixture();
    const goalId = crypto.randomUUID();

    const row = await prisma.followUp.create({
      data: {
        failedAt: new Date(),
        input: { goalId },
        key: goalId,
        kind: "rebuildGoalCurriculum",
        requestedAt: new Date(0),
        userId: user.id,
      },
    });

    await expect(listFollowUps(user.id)).resolves.toStrictEqual([]);
    await expect(listLearnersWithOldFollowUps()).resolves.not.toContain(user.id);

    await oweFollowUps({
      followUps: [{ input: { goalId }, kind: "rebuildGoalCurriculum" }],
      userId: user.id,
    });

    await expect(
      prisma.followUp.findUniqueOrThrow({ where: { id: row.id } }),
    ).resolves.toMatchObject({ failedAt: null, revision: 1 });

    await expect(listFollowUps(user.id)).resolves.toHaveLength(1);
  });

  it("reads beyond started rows and still sees a new revision of one", async () => {
    const user = await userFixture();

    await prisma.followUp.createMany({
      data: Array.from({ length: 51 }, () => {
        const goalId = crypto.randomUUID();

        return {
          input: { goalId },
          key: goalId,
          kind: "rebuildGoalCurriculum" as const,
          userId: user.id,
        };
      }),
    });

    const first = await listFollowUps(user.id);
    const started = first.map(({ id, revision }) => ({ id, revision }));

    await expect(listFollowUps(user.id, started)).resolves.toHaveLength(1);

    await prisma.followUp.update({
      data: { revision: { increment: 1 } },
      where: { id: first[0]!.id },
    });

    await expect(listFollowUps(user.id, started)).resolves.toHaveLength(2);
  });

  it("stores a day refresh with its database label and reads its runtime kind", async () => {
    const user = await userFixture();

    await oweFollowUps({
      followUps: [{ input: { sessionId: LESSON_ID, timeZone: "UTC" }, kind: "refreshStudyDay" }],
      userId: user.id,
    });

    const rows = await prisma.$queryRaw<{ kind: string }[]>`
      SELECT kind::text FROM follow_ups WHERE user_id = ${user.id}::uuid
    `;

    expect(rows).toStrictEqual([{ kind: "refresh_study_day" }]);
    await expect(listFollowUps(user.id)).resolves.toMatchObject([{ kind: "refreshStudyDay" }]);
  });

  it("asks again for work still owed instead of owing it twice", async () => {
    const user = await userFixture();

    await oweFollowUps({ followUps: [prepareGoal(1)], userId: user.id });
    const [first] = await listFollowUps(user.id);

    await oweFollowUps({ followUps: [prepareGoal(2)], userId: user.id });
    const owed = await listFollowUps(user.id);

    expect(owed).toMatchObject([{ id: first?.id, input: { lessonsAskedAt: 2 }, revision: 1 }]);
  });

  it("owes nothing when the write's transaction rolls back", async () => {
    const user = await userFixture();

    await expect(
      prisma.$transaction(async (tx) => {
        await oweFollowUps({ db: tx, followUps: [writeLesson()], userId: user.id });
        throw new Error("The write failed");
      }),
    ).rejects.toThrow("The write failed");

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("asks the API to run the learner's work, with the shared secret", async () => {
    const user = await userFixture();
    const flush = runDeferredWork();
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 202 }));

    vi.stubEnv("APP_FOLLOW_UP_SECRET", "test-secret");
    vi.stubGlobal("fetch", fetch);

    await oweFollowUps({ followUps: [writeLesson()], userId: user.id });
    await flush();

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${API_URL}/internal/follow-ups`,
      expect.objectContaining({
        body: JSON.stringify({ userId: user.id }),
        headers: expect.objectContaining({ [FOLLOW_UP_SECRET_HEADER]: "test-secret" }),
        method: "POST",
      }),
    );
  });

  it("keeps the rows for the daily sweep when the API can't be asked", async () => {
    const user = await userFixture();
    const flush = runDeferredWork();

    vi.stubEnv("APP_FOLLOW_UP_SECRET", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("API down")));

    await oweFollowUps({ followUps: [writeLesson()], userId: user.id });
    await flush();

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it("starts the learner's work itself in an app that registered a starter, without a request", async () => {
    const user = await userFixture();
    const flush = runDeferredWork();
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 202 }));
    const starter = vi.fn(async (_userId: string) => null);

    vi.stubGlobal("fetch", fetch);
    registerFollowUpStarter(starter);

    onTestFinished(() => {
      globalThis.zoonkFollowUpStarter = undefined;
    });

    await oweFollowUps({ followUps: [writeLesson()], userId: user.id });
    await flush();

    expect(starter).toHaveBeenCalledExactlyOnceWith(user.id);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe(endFollowUp, () => {
  it("keeps a row asked for again after it was listed, even in the same millisecond, and ends its newer ask", async () => {
    const user = await userFixture();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-30T12:00:00Z"));

    await oweFollowUps({ followUps: [writeLesson()], userId: user.id });
    const [listed] = await listFollowUps(user.id);

    await oweFollowUps({ followUps: [writeLesson()], userId: user.id });
    await endFollowUp({ id: listed?.id ?? "", revision: listed?.revision ?? 0 });

    const [again] = await listFollowUps(user.id);
    vi.useRealTimers();

    expect(again).toMatchObject({ id: listed?.id, revision: 1 });

    await endFollowUp({ id: again?.id ?? "", revision: again?.revision ?? 0 });

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });
});

describe(listFollowUps, () => {
  it("reads only the learner's work, oldest first, and drops a row whose input no longer reads", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const second = "019c9bd7-bf11-73cb-9cc8-fe371298190c";

    vi.useFakeTimers({ toFake: ["Date"] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    vi.setSystemTime(new Date("2026-10-30T12:00:00Z"));
    await oweFollowUps({ followUps: [writeLesson()], userId: user.id });
    vi.setSystemTime(new Date("2026-10-30T12:01:00Z"));
    await oweFollowUps({ followUps: [writeLesson(second)], userId: user.id });
    await oweFollowUps({ followUps: [writeLesson()], userId: other.id });

    await prisma.followUp.create({
      data: { input: { lesson: "?" }, key: "broken", kind: "writeLesson", userId: user.id },
    });

    const owed = await listFollowUps(user.id);

    expect(owed.map((row) => row.key)).toStrictEqual([LESSON_ID, second]);
    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(2);
  });
});

describe(listLearnersWithOldFollowUps, () => {
  it("lists learners whose work no run took within 15 minutes", async () => {
    const [waiting, recent] = await Promise.all([userFixture(), userFixture()]);

    await Promise.all([
      oweFollowUps({ followUps: [writeLesson()], userId: waiting.id }),
      oweFollowUps({ followUps: [writeLesson()], userId: recent.id }),
    ]);

    await prisma.followUp.updateMany({
      data: { requestedAt: new Date(Date.now() - 20 * 60_000) },
      where: { userId: waiting.id },
    });

    const learners = await listLearnersWithOldFollowUps();

    expect(learners).toContain(waiting.id);
    expect(learners).not.toContain(recent.id);
  });
});
