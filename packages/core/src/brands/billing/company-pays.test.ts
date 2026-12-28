import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { anonymizeLearnerRecords } from "@zoonk/db/anonymous-records";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { TEST_AI_PRICE } from "@zoonk/testing/fixtures/subscriptions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { taskResult } from "@zoonk/testing/task-result";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import {
  companyLearner,
  companyLesson,
  getBillPeriod,
  listCharges,
  payingCompany,
} from "../../_test-utils/company-learner";
import { useIsolatedBudgetDay } from "../../_test-utils/isolated-budget-day";
import { mockSession } from "../../_test-utils/mock-session";
import { logAiCall } from "../../ai-calls/ai-call-log";
import { saveCallInWrite } from "../../ai-calls/save-call";
import { countActiveGoals } from "../../entitlements/_utils/active-goals-left";
import { readGuestSpentMicros } from "../../entitlements/_utils/guest-spend-budget";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { findActiveGoalLimit } from "../../goals/_utils/goal-status";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { requestLessonGenerationFor } from "../../lookahead/request-lesson-generation";
import { FINISHED_LESSON_MICROS, LESSON_HOLD_MICROS } from "./_utils/bill-amounts";
import { settleFinishedLesson, settleHold } from "./charges";
import { holdCompanyWork } from "./hold-company-work";
import { holdLessonWriting } from "./hold-lesson-writing";
import { placeHolds } from "./holds";

function call({
  costUsd = 0.01,
  holdId,
  ...rest
}: Partial<AiGeneration> & { costUsd?: number | null; holdId?: string | null }): AiGeneration {
  return {
    context: { ...(holdId && { holdId }) },
    provenance: { ...taskResult(null).provenance, costUsd: costUsd ?? undefined },
    task: "lesson-content",
    ...rest,
  };
}

function findStart({ lessonId, userId }: { lessonId: string; userId: string }) {
  return db.query.usageRecords.findFirst({
    where: { kind: "lessonStart", targetId: lessonId, userId },
  });
}

function start({
  goalId,
  lessonId,
  userId,
}: {
  goalId?: string;
  lessonId: string;
  userId: string;
}) {
  return claimUsageFor({ kind: "lessonStart", subject: { goalId }, targetId: lessonId, userId });
}

async function study({
  goalId,
  lessonId,
  userId,
}: {
  goalId: string;
  lessonId: string;
  userId: string;
}) {
  mockSession(userId);
  const started = await startLibraryLesson({ input: { goalId, timeZone: "UTC" }, lessonId });

  if (started.status !== "started") {
    throw new Error(`Expected a started run, got ${started.status}`);
  }

  return () => {
    mockSession(userId);

    return completeLibraryLesson({
      input: { runId: started.run.runId, timeZone: "UTC" },
      lessonId,
    });
  };
}

/** What a call that cost a cent is charged for. */
function chargeOf({ provenance }: ReturnType<typeof call>) {
  return { amountMicros: BigInt(10_000 * TEST_AI_PRICE), sourceKey: provenance.runId };
}

describe("what a company pays for", () => {
  it("pays for its own lesson in its own plan, apart from the learner's allowance", async () => {
    const { organizationId } = await payingCompany();
    const lesson = await companyLesson({ organizationId });
    const { goal, user } = await companyLearner({ lessonIds: [lesson.id], organizationId });
    await usageRecordsFixture({ count: 20, kind: "lessonStart", userId: user.id });

    await expect(
      start({ goalId: goal.id, lessonId: lesson.id, userId: user.id }),
    ).resolves.toMatchObject({ status: "allowed" });

    await expect(findStart({ lessonId: lesson.id, userId: user.id })).resolves.toMatchObject({
      sponsorOrganizationId: organizationId,
    });

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({
      reservedMicros: BigInt(FINISHED_LESSON_MICROS),
      settledMicros: 0n,
    });
  });

  it("never pays for a lesson or goal that isn't its own, or for someone it doesn't know", async () => {
    const [company, other] = await Promise.all([payingCompany(), payingCompany()]);
    const { organizationId } = company;

    const [own, foreign, outside, general] = await Promise.all([
      companyLesson({ organizationId }),
      companyLesson({ organizationId: other.organizationId }),
      companyLesson({ organizationId }),
      companyLesson({ organizationId: null }),
    ]);

    const [learner, stranger, guest] = await Promise.all([
      companyLearner({ lessonIds: [own.id, foreign.id, general.id], organizationId }),
      companyLearner({ consented: false, lessonIds: [own.id], organizationId }),
      companyLearner({ lessonIds: [own.id], organizationId }),
    ]);

    await db
      .update(tables.users)
      .set({ isAnonymous: true })
      .where(eq(tables.users.id, guest.user.id));

    const personal = await goalFixture({ userId: learner.user.id });
    await planFixture({ goalId: personal.id, items: [{ kind: "lesson", lessonId: own.id }] });

    const asks = [
      { goalId: learner.goal.id, lessonId: foreign.id, userId: learner.user.id },
      { goalId: learner.goal.id, lessonId: general.id, userId: learner.user.id },
      { goalId: learner.goal.id, lessonId: outside.id, userId: learner.user.id },
      { goalId: stranger.goal.id, lessonId: own.id, userId: stranger.user.id },
      { goalId: guest.goal.id, lessonId: own.id, userId: guest.user.id },
      { goalId: stranger.goal.id, lessonId: own.id, userId: learner.user.id },
      { goalId: personal.id, lessonId: own.id, userId: learner.user.id },
    ];

    for (const ask of asks) {
      // oxlint-disable-next-line no-await-in-loop -- The last three ask for the same learner's lesson.
      await start(ask);
    }

    await expect(
      db.$count(
        tables.brandHolds,
        matching.brandHolds({ organizationId: { in: [organizationId, other.organizationId] } }),
      ),
    ).resolves.toBe(0);
  });

  it.each([
    {
      change: "Stripe hasn't said yet what the plan pays for AI",
      prepare: (id: string) =>
        db
          .update(tables.subscriptions)
          .set({ aiPriceMicros: null })
          .where(eq(tables.subscriptions.referenceId, id)),
    },
    {
      change: "the plan ended",
      prepare: (id: string) =>
        db
          .update(tables.subscriptions)
          .set({ endedAt: new Date(), status: "canceled" })
          .where(eq(tables.subscriptions.referenceId, id)),
    },
    {
      change: "a renewal failed more than a week ago",
      prepare: (id: string) =>
        db
          .update(tables.subscriptions)
          .set({ periodStart: new Date(Date.now() - 8 * MS_PER_DAY), status: "past_due" })
          .where(eq(tables.subscriptions.referenceId, id)),
    },
  ])("leaves the start to the learner's own plan when $change", async ({ prepare }) => {
    const { organizationId } = await payingCompany();
    const lesson = await companyLesson({ organizationId });
    const { goal, user } = await companyLearner({ lessonIds: [lesson.id], organizationId });
    await prepare(organizationId);

    await start({ goalId: goal.id, lessonId: lesson.id, userId: user.id });

    await expect(findStart({ lessonId: lesson.id, userId: user.id })).resolves.toMatchObject({
      sponsorOrganizationId: null,
    });
  });

  it("writes one lesson once for two people at the same moment, and bills both finishes", async () => {
    const { organizationId } = await payingCompany();
    const lesson = await companyLesson({ organizationId, written: false });

    const people = await Promise.all([
      companyLearner({ lessonIds: [lesson.id], organizationId }),
      companyLearner({ lessonIds: [lesson.id], organizationId }),
    ]);

    await Promise.all(
      people.map(({ user }) =>
        requestLessonGenerationFor({ lessonId: lesson.id, userId: user.id }),
      ),
    );

    const holdIds = await Promise.all(
      people.map(({ goal, user }) =>
        holdLessonWriting({ goalId: goal.id, lessonId: lesson.id, userId: user.id }),
      ),
    );

    expect(new Set(holdIds).size).toBe(1);

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({
      reservedMicros: BigInt(LESSON_HOLD_MICROS),
    });

    await logAiCall(call({ costUsd: 0.2, holdId: holdIds[0] }));
    await settleHold(holdIds[0] ?? "");

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lesson.id));

    for (const { goal, user } of people) {
      // oxlint-disable-next-line no-await-in-loop -- One mocked session at a time.
      const finish = await study({ goalId: goal.id, lessonId: lesson.id, userId: user.id });
      // oxlint-disable-next-line no-await-in-loop -- The second call repeats the first's request.
      await Promise.all([finish(), finish()]);
    }

    const charges = await listCharges(organizationId);

    expect(charges.map(({ amountMicros, kind }) => [kind, amountMicros])).toStrictEqual([
      ["ai", BigInt(200_000 * TEST_AI_PRICE)],
      ["lesson", BigInt(FINISHED_LESSON_MICROS)],
      ["lesson", BigInt(FINISHED_LESSON_MICROS)],
    ]);

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({
      reservedMicros: 0n,
      settledMicros: BigInt(200_000 * TEST_AI_PRICE + 2 * FINISHED_LESSON_MICROS),
    });
  });

  it("bills a finish once per person ever, and never one that person finished before anywhere", async () => {
    const { organizationId } = await payingCompany();

    const [again, before] = await Promise.all([
      companyLesson({ organizationId }),
      companyLesson({ organizationId }),
    ]);

    const { goal, user } = await companyLearner({
      lessonIds: [again.id, before.id],
      organizationId,
    });

    const own = await goalFixture({ timezone: "UTC", userId: user.id });
    await planFixture({ goalId: own.id, items: [{ kind: "lesson", lessonId: before.id }] });

    const runs = [
      { goalId: own.id, lessonId: before.id },
      { goalId: goal.id, lessonId: before.id },
      { goalId: goal.id, lessonId: again.id },
      { goalId: goal.id, lessonId: again.id },
    ];

    for (const run of runs) {
      // oxlint-disable-next-line no-await-in-loop -- Each run follows the one before.
      const finish = await study({ ...run, userId: user.id });

      // oxlint-disable-next-line no-await-in-loop -- Each run follows the one before.
      await expect(finish()).resolves.toMatchObject({ status: "completed" });
    }

    await expect(listCharges(organizationId)).resolves.toMatchObject([
      { kind: "lesson", lessonId: again.id },
    ]);
  });

  it("never pays for a finish in the learner's own plan, nor for the same lesson after it", async () => {
    const { organizationId } = await payingCompany();
    const lesson = await companyLesson({ organizationId });
    const { goal, user } = await companyLearner({ lessonIds: [lesson.id], organizationId });
    const own = await goalFixture({ timezone: "UTC", userId: user.id });
    await planFixture({ goalId: own.id, items: [{ kind: "lesson", lessonId: lesson.id }] });

    const run = { lessonId: lesson.id, userId: user.id };
    const finishForCompany = await study({ ...run, goalId: goal.id });
    const finishOwn = await study({ ...run, goalId: own.id });

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({
      reservedMicros: BigInt(FINISHED_LESSON_MICROS),
    });

    await expect(finishOwn()).resolves.toMatchObject({ status: "completed" });

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });

    await expect(finishForCompany()).resolves.toMatchObject({ status: "completed" });
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
  });

  it("keeps the bill whole and names nobody on it once a learner deletes their account", async () => {
    const { organizationId } = await payingCompany();
    const lesson = await companyLesson({ organizationId });

    const [leaving, staying] = await Promise.all([
      companyLearner({ lessonIds: [lesson.id], organizationId }),
      companyLearner({ lessonIds: [lesson.id], organizationId }),
    ]);

    for (const { goal, user } of [leaving, staying]) {
      // oxlint-disable-next-line no-await-in-loop -- One mocked session at a time.
      const finish = await study({ goalId: goal.id, lessonId: lesson.id, userId: user.id });
      // oxlint-disable-next-line no-await-in-loop -- One mocked session at a time.
      await finish();
    }

    const userId = leaving.user.id;

    const open = await db.transaction((tx) =>
      placeHolds(tx, {
        asks: [{ id: randomUUID(), micros: 50_000, work: "call" }],
        goalId: leaving.goal.id,
        now: new Date(),
        organizationId,
        userId,
      }),
    );

    const before = await getBillPeriod(organizationId);

    await db.transaction((transaction) =>
      anonymizeLearnerRecords({ emails: [], transaction, userIds: [userId] }),
    );

    await expect(getBillPeriod(organizationId)).resolves.toStrictEqual(before);

    const retry = {
      finishedAt: new Date(),
      isFirstEver: true,
      lessonId: lesson.id,
      organizationId,
    };

    await db.transaction((tx) => settleFinishedLesson(tx, { ...retry, userId }));

    await db.transaction((tx) => settleFinishedLesson(tx, { ...retry, userId: staying.user.id }));

    // An answer that was still being written is saved after its learner left.
    await db.delete(tables.users).where(eq(tables.users.id, userId));
    const late = call({ holdId: open.status === "held" ? open.ids[0] : null });

    await logAiCall({
      ...late,
      context: { ...late.context, distinctId: userId, goalId: leaving.goal.id },
    });

    const [charges, holds] = await Promise.all([
      listCharges(organizationId),
      db.query.brandHolds.findMany({ where: { organizationId } }),
    ]);

    expect(charges.map(({ kind }) => kind)).toStrictEqual(["lesson", "lesson", "ai"]);
    expect(charges.every(({ periodId }) => periodId === before.id)).toBe(true);
    expect(holds.filter((hold) => hold.userId === staying.user.id)).toHaveLength(1);

    const bill = inspect([charges, holds], { depth: null, maxArrayLength: null });

    expect(bill).not.toContain(userId);
    expect(bill).not.toContain(leaving.goal.id);
  });

  it("lets only as many new lessons start as the limit still holds", async () => {
    // $49 of plan and room for three finishes at ten cents.
    const { organizationId } = await payingCompany({ limit: 49.35 });
    const lesson = await companyLesson({ organizationId });

    const people = await Promise.all(
      Array.from({ length: 10 }, () => companyLearner({ lessonIds: [lesson.id], organizationId })),
    );

    const decisions = await Promise.all(
      people.map(({ goal, user }) =>
        start({ goalId: goal.id, lessonId: lesson.id, userId: user.id }),
      ),
    );

    expect(decisions.map(({ status }) => status)).toStrictEqual(people.map(() => "allowed"));

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ sponsorOrganizationId: organizationId, targetId: lesson.id }),
      ),
    ).resolves.toBe(3);

    const period = await getBillPeriod(organizationId);

    expect(period.reservedMicros).toBe(300_000n);

    await expect(
      db.query.brandBillNotices.findMany({ where: { periodId: period.id } }),
    ).resolves.toMatchObject([{ kind: "limitReached" }]);
  });

  it("admits nothing new past the limit as a month turns, before anything closed the one before", async () => {
    const { organizationId, subscription } = await payingCompany({ limit: 50 });

    const hold = () =>
      db.transaction((tx) =>
        placeHolds(tx, {
          asks: [{ id: randomUUID(), micros: LESSON_HOLD_MICROS, work: "lesson" }],
          now: new Date(),
          organizationId,
        }),
      );

    await expect(hold()).resolves.toMatchObject({ status: "held" });

    const { endsAt } = await getBillPeriod(organizationId);

    await db
      .update(tables.subscriptions)
      .set({ periodEnd: new Date(endsAt.getTime() + MS_PER_DAY), periodStart: new Date() })
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(hold()).resolves.toStrictEqual({ status: "full" });
  });

  it("writes ten new lessons a day for one person at most, however fast they ask", async () => {
    const { organizationId } = await payingCompany();

    const [written, ...lessons] = await Promise.all([
      companyLesson({ organizationId }),
      ...Array.from({ length: 12 }, () => companyLesson({ organizationId, written: false })),
    ]);

    const lessonIds = [written, ...lessons].map(({ id }) => id);

    const [person, other] = await Promise.all([
      companyLearner({ lessonIds, organizationId }),
      companyLearner({ lessonIds, organizationId }),
    ]);

    const ask = ({ goal, user }: typeof person, lessonId: string, generated = true) =>
      claimUsageFor({
        generated,
        kind: "lessonStart",
        subject: { goalId: goal.id },
        targetId: lessonId,
        userId: user.id,
      });

    const decisions = await Promise.all(lessons.map(({ id }) => ask(person, id)));

    const paidFor = {
      sponsorOrganizationId: organizationId,
      userId: person.user.id,
    } satisfies Filter<"usageRecords">;

    // Past ten they go on as if the company weren't paying, on their own plan.
    expect(decisions.map(({ status }) => status)).toStrictEqual(lessons.map(() => "allowed"));
    await expect(db.$count(tables.usageRecords, matching.usageRecords(paidFor))).resolves.toBe(10);

    await start({ goalId: person.goal.id, lessonId: written.id, userId: person.user.id });

    await expect(db.$count(tables.usageRecords, matching.usageRecords(paidFor))).resolves.toBe(11);

    const own = foundRow(
      await db.query.usageRecords.findFirst({
        where: { sponsorOrganizationId: { isNull: true }, userId: person.user.id },
      }),
    );

    await ask(other, own.targetId);

    await expect(
      findStart({ lessonId: own.targetId, userId: other.user.id }),
    ).resolves.toMatchObject({ sponsorOrganizationId: organizationId });
  });

  it("starts three plans a day for one person at most", async () => {
    const { organizationId } = await payingCompany();
    const { user } = await companyLearner({ lessonIds: [], organizationId });

    const plans = await db.transaction(async (tx) => {
      const placed = [];

      for (let plan = 0; plan < 4; plan += 1) {
        placed.push(
          // oxlint-disable-next-line no-await-in-loop -- Each counts the one before.
          await placeHolds(tx, {
            asks: [{ id: randomUUID(), micros: 10_000, work: "goal" }],
            now: new Date(),
            organizationId,
            userId: user.id,
          }),
        );
      }

      return placed.map(({ status }) => status);
    });

    expect(plans).toStrictEqual(["held", "held", "held", "personFull"]);
  });

  it("absorbs what a started lesson costs past the limit", async () => {
    const { organizationId } = await payingCompany({ limit: 49.8 });
    const lesson = await companyLesson({ organizationId, written: false });
    const { goal, user } = await companyLearner({ lessonIds: [lesson.id], organizationId });

    const holdId = await holdLessonWriting({
      goalId: goal.id,
      lessonId: lesson.id,
      userId: user.id,
    });

    await logAiCall(call({ costUsd: 0.25, holdId }));
    await logAiCall(call({ costUsd: 0.25, holdId }));

    const period = await getBillPeriod(organizationId);

    expect(period.settledMicros).toBe(800_000n);
  });

  it("charges only calls that answered, each once, and never an unknown cost", async () => {
    const { organizationId } = await payingCompany();
    const lesson = await companyLesson({ organizationId, written: false });
    const { goal, user } = await companyLearner({ lessonIds: [lesson.id], organizationId });

    const holdId = await holdLessonWriting({
      goalId: goal.id,
      lessonId: lesson.id,
      userId: user.id,
    });

    const answered = call({ costUsd: 0.01, holdId });
    const lost = call({ holdId });

    await logAiCall({ ...answered, pending: true });
    await logAiCall({ ...lost, pending: true });
    await logAiCall(answered);
    await logAiCall(call({ failed: true, holdId }));
    await logAiCall(call({ costUsd: null, holdId }));
    await logAiCall(call({ holdId: null }));

    await expect(listCharges(organizationId)).resolves.toMatchObject([chargeOf(answered)]);

    await expect(
      db.query.aiCalls.findMany({ where: { payerOrganizationId: organizationId } }),
    ).resolves.toHaveLength(4);
  });

  it("charges a call saved with the work it settles only when that work is kept, and once", async () => {
    const { organizationId } = await payingCompany();
    const work = await holdCompanyWork({ costMicros: 50_000, id: randomUUID(), organizationId });
    const answered = call({ holdId: work.status === "held" ? work.holdId : null });

    await expect(
      db.transaction(async (tx) => {
        await saveCallInWrite(tx, answered);
        throw new Error("The work wasn't settled");
      }),
    ).rejects.toThrow("The work wasn't settled");

    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);

    await db.transaction((tx) => saveCallInWrite(tx, answered));

    await expect(listCharges(organizationId)).resolves.toMatchObject([chargeOf(answered)]);

    await expect(
      db.query.aiCalls.findMany({ where: { runId: answered.provenance.runId } }),
    ).resolves.toMatchObject([{ payerOrganizationId: organizationId }]);
  });

  it("fails the caller when a company's call can't be saved", async () => {
    await expect(logAiCall(call({ holdId: randomUUID() }))).rejects.toThrow();
  });

  it("keeps a company's goal out of the learner's own three, and resumes it past them", async () => {
    const { organizationId } = await payingCompany();
    const { goal, user } = await companyLearner({ lessonIds: [], organizationId });
    const targetId = goal.id;

    await expect(
      claimUsageFor({ kind: "goal", subject: { goalId: targetId }, targetId, userId: user.id }),
    ).resolves.toMatchObject({ holdId: expect.any(String), status: "allowed" });

    await expect(countActiveGoals({ userId: user.id })).resolves.toBe(0);

    await Promise.all([1, 2, 3].map(() => goalFixture({ userId: user.id })));

    await expect(findActiveGoalLimit({ goalId: targetId, userId: user.id })).resolves.toBeNull();
  });

  it("spends a company's guests from that company's day, a small one until it's claimed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await useIsolatedBudgetDay();

    const sites = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture({ site: { claimedAt: null } }),
    ]);

    const organizationIds = sites.map(({ organization }) => organization.id);

    const admitted = await Promise.all(
      organizationIds.map(async (organizationId) => {
        const lesson = await companyLesson({ organizationId, written: false });

        const guests = await Promise.all(
          Array.from({ length: 12 }, () =>
            companyLearner({ lessonIds: [lesson.id], organizationId }),
          ),
        );

        await db
          .update(tables.users)
          .set({ isAnonymous: true })
          .where(matching.users({ id: { in: guests.map(({ user }) => user.id) } }));

        const decisions = await Promise.all(
          guests.map(({ goal, user }) =>
            claimUsageFor({
              generated: true,
              kind: "lessonStart",
              subject: { goalId: goal.id },
              targetId: lesson.id,
              userId: user.id,
            }),
          ),
        );

        return decisions.filter(({ status }) => status === "allowed").length;
      }),
    );

    // Twelve lessons fit a claimed page's day; a page nobody claimed stops at ten.
    expect(admitted).toStrictEqual([12, 10]);
    await expect(readGuestSpentMicros(new Date())).resolves.toBe(0);

    await expect(
      db.$count(
        tables.brandHolds,
        matching.brandHolds({ organizationId: { in: [...organizationIds] } }),
      ),
    ).resolves.toBe(0);
  });

  it("gives back what work that never ran still holds", async () => {
    const { organizationId } = await payingCompany({ limit: 49.8 });

    const [dead, waiting] = await Promise.all([
      companyLesson({ organizationId, written: false }),
      companyLesson({ organizationId, written: false }),
    ]);

    const { goal, user } = await companyLearner({
      lessonIds: [dead.id, waiting.id],
      organizationId,
    });

    const learner = { goalId: goal.id, userId: user.id };
    const holdId = await holdLessonWriting({ ...learner, lessonId: dead.id });

    await expect(holdLessonWriting({ ...learner, lessonId: waiting.id })).resolves.toBeNull();

    await db
      .update(tables.brandHolds)
      .set({ createdAt: new Date(Date.now() - 25 * MS_PER_HOUR) })
      .where(eq(tables.brandHolds.id, holdId ?? ""));

    await expect(holdLessonWriting({ ...learner, lessonId: waiting.id })).resolves.not.toBeNull();
  });
});
