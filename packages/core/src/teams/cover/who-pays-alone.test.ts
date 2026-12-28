import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { TEST_AI_PRICE, subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { companyLesson, listCharges } from "../../_test-utils/company-learner";
import { LESSON_HOLD_MICROS } from "../../brands/billing/_utils/bill-amounts";
import { chargeHold, settleHold } from "../../brands/billing/charges";
import { holdLessonWriting } from "../../brands/billing/hold-lesson-writing";
import { claimUsageInTransaction } from "../../entitlements/_utils/claim-usage-in-transaction";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { claimBundleInWrite, openUsageLedgerInWrite } from "../../entitlements/bundle-claims";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { holdHelp } from "../../entitlements/hold-help";
import { goalCallFixture } from "../../language/conversations/_test-utils/live-call-fixture";
import { getLanguageCallOwner } from "../../language/conversations/_utils/language-call-owner";
import {
  completeLessonContent,
  releaseStaleLessonClaims,
} from "../../library/generation/lesson-generation-state";
import { geminiLive } from "../../live-calls/_utils/gemini-live-provider";
import { reserveLiveCall } from "../../live-calls/_utils/reserve-live-call";
import { endLiveCall } from "../../live-calls/end-live-call";
import { requestLessonGenerationFor } from "../../lookahead/request-lesson-generation";
import { addOwner, coveredLearner, findOwnHolds, ownGoals } from "../_test-utils/covered-learner";
import { payingTeam, readMonth } from "../_test-utils/paying-team";
import { endStay } from "../people/stays";

function ask({
  goalId,
  kind = "tutorMessage",
  userId,
}: {
  goalId?: string;
  kind?: "assist" | "tutorMessage";
  userId: string;
}) {
  return claimUsageFor({ kind, subject: { goalId }, targetId: randomUUID(), userId });
}

function askForLesson({
  goalId,
  lessonId,
  userId,
}: {
  goalId?: string;
  lessonId: string;
  userId: string;
}) {
  return claimUsageFor({
    generated: true,
    kind: "lessonStart",
    subject: { goalId },
    targetId: lessonId,
    userId,
  });
}

function findUse({ kind, userId }: { kind: "lessonStart" | "tutorMessage"; userId: string }) {
  return db.query.usageRecords
    .findFirst({ orderBy: { createdAt: "desc" }, where: { kind, userId } })
    .then(foundRow);
}

function startGoal({ language, userId }: { language: string | null; userId: string }) {
  return db.transaction(async (transaction) => {
    const viewer = await getEntitlementViewerFor(userId, transaction);

    if (!viewer) {
      throw new Error("Expected an account");
    }

    const claims = [{ generated: false, kind: "goal", targetId: randomUUID() }] as const;

    const ledger = await openUsageLedgerInWrite({
      claims,
      now: new Date(),
      subject: { language },
      transaction,
      viewer,
    });

    const { decision } = await claimBundleInWrite({ claims, ledger, transaction });
    return decision;
  });
}

const FREE_GOALS = 3;
const FREE_MESSAGES = 10;
const LONG_CALL = 600;

async function fillMonth(organizationId: string) {
  const { id } = await readMonth(organizationId);

  return db
    .update(tables.brandPeriods)
    .set({ settledMicros: 1_000_000n })
    .where(eq(tables.brandPeriods.id, id))
    .returning()
    .then(foundRow);
}

function helpIn({ lessonId, userId }: { lessonId: string; userId: string }) {
  return db.transaction((tx) =>
    holdHelp({ costMicros: 2000, requestId: randomUUID(), subject: { lessonId }, tx, userId }),
  );
}

function claimCall({ seconds, userId }: { seconds: number; userId: string }) {
  return db.transaction(async (transaction) => {
    await lockUsageForViewer({ transaction, userId });
    const viewer = await getEntitlementViewerFor(userId, transaction);

    if (!viewer) {
      throw new Error("The learner is gone.");
    }

    const { decision } = await claimUsageInTransaction({
      generated: false,
      kind: "conversation",
      now: new Date(),
      seconds,
      targetId: randomUUID(),
      transaction,
      viewer,
    });

    return decision;
  });
}

describe("who pays for what somebody learns alone", () => {
  it("the company they work for, apart from their own free plan, until they leave", async () => {
    const { db: client, organizationId, personId, user } = await coveredLearner();
    const { excel } = await ownGoals(user.id);
    const lesson = await companyLesson({ organizationId: null, written: false });

    await expect(
      askForLesson({ goalId: excel.id, lessonId: lesson.id, userId: user.id }),
    ).resolves.toMatchObject({ holdId: expect.any(String), status: "allowed" });

    await expect(findUse({ kind: "lessonStart", userId: user.id })).resolves.toMatchObject({
      sponsorOrganizationId: organizationId,
    });

    await expect(readMonth(organizationId)).resolves.toMatchObject({
      reservedMicros: BigInt(LESSON_HOLD_MICROS),
    });

    await addOwner({ db: client });

    await db.transaction((tx) => endStay(tx, { now: new Date(), organizationId, personId }));

    await expect(ask({ goalId: excel.id, userId: user.id })).resolves.toStrictEqual({
      status: "allowed",
    });

    await expect(findUse({ kind: "tutorMessage", userId: user.id })).resolves.toMatchObject({
      sponsorOrganizationId: null,
    });
  });

  it("nobody but them, when they pay for their own", async () => {
    const { organizationId, user } = await coveredLearner();

    await subscriptionFixture({ referenceId: user.id });

    await expect(ask({ userId: user.id })).resolves.toStrictEqual({ status: "allowed" });
    await expect(findOwnHolds(user.id)).resolves.toStrictEqual([]);

    await expect(
      db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId)),
    ).resolves.toBe(0);
  });

  it("the first company they joined, of two", async () => {
    const second = await coveredLearner({ daysThere: 3 });
    const first = await coveredLearner({ daysThere: 60, user: second.user });

    await ask({ userId: first.user.id });
    const [hold] = await findOwnHolds(first.user.id);

    expect(hold?.organizationId).toBe(first.organizationId);
  });

  it("their free plan while the company's month is full, then the day it opens", async () => {
    const { organizationId, user } = await coveredLearner({
      company: await payingTeam({ limit: 1 }),
    });

    const lesson = await companyLesson({ organizationId: null, written: false });
    const { endsAt } = await fillMonth(organizationId);

    const waits = {
      limit: {
        availableAt: endsAt,
        limit: 0,
        period: "rolling30Days",
        resource: "aiSpend",
        tier: "plus",
      },
      status: "limitReached",
    };

    await expect(ask({ userId: user.id })).resolves.toStrictEqual({ status: "allowed" });

    await expect(startGoal({ language: null, userId: user.id })).resolves.toStrictEqual({
      status: "allowed",
    });

    await askForLesson({ lessonId: lesson.id, userId: user.id });

    await expect(holdLessonWriting({ lessonId: lesson.id, userId: user.id })).resolves.toBeNull();

    await expect(helpIn({ lessonId: lesson.id, userId: user.id })).resolves.toBeNull();
    await expect(findOwnHolds(user.id)).resolves.toStrictEqual([]);

    await usageRecordsFixture({ count: FREE_MESSAGES, kind: "tutorMessage", userId: user.id });
    await usageRecordsFixture({ count: FREE_GOALS, kind: "goal", userId: user.id });

    await expect(ask({ userId: user.id })).resolves.toStrictEqual(waits);

    await expect(startGoal({ language: null, userId: user.id })).resolves.toMatchObject({
      limit: { resource: "aiSpend", tier: "plus" },
      status: "limitReached",
    });

    const written = await companyLesson({ organizationId: null });

    await expect(
      claimUsageFor({ kind: "lessonStart", targetId: written.id, userId: user.id }),
    ).resolves.toStrictEqual({ status: "allowed" });
  });

  it("their free plan and its limits, for a lesson they began, past where our ceiling lets anything go", async () => {
    const { organizationId, user } = await coveredLearner();
    const lesson = await companyLesson({ organizationId: null, written: false });
    await askForLesson({ lessonId: lesson.id, userId: user.id });
    const held = await findOwnHolds(user.id);

    await db
      .update(tables.brandPeriods)
      .set({ settledMicros: 1_000_000_000n })
      .where(eq(tables.brandPeriods.organizationId, organizationId));

    await expect(helpIn({ lessonId: lesson.id, userId: user.id })).resolves.toBeNull();
    await expect(findOwnHolds(user.id)).resolves.toHaveLength(held.length);

    await usageRecordsFixture({ count: FREE_MESSAGES, kind: "tutorMessage", userId: user.id });

    await expect(ask({ userId: user.id })).resolves.toMatchObject({ status: "limitReached" });
  });

  it("their free plan, for the help and the calls their company turned off", async () => {
    const { db: client, user } = await coveredLearner();
    await client.update(tables.teamsCompanies).set({ callsOn: false, helpOn: false });

    await expect(ask({ userId: user.id })).resolves.toStrictEqual({ status: "allowed" });

    await expect(claimCall({ seconds: 60, userId: user.id })).resolves.toStrictEqual({
      status: "allowed",
    });

    await usageRecordsFixture({ count: FREE_MESSAGES, kind: "tutorMessage", userId: user.id });

    await expect(ask({ userId: user.id })).resolves.toMatchObject({
      limit: { tier: "free" },
      status: "limitReached",
    });

    await expect(findOwnHolds(user.id)).resolves.toStrictEqual([]);
  });

  it("their own Plus, whatever their company turned off, filled or ended", async () => {
    const {
      db: client,
      organizationId,
      subscription,
      user,
    } = await coveredLearner({ company: await payingTeam({ limit: 1 }) });

    await subscriptionFixture({ referenceId: user.id });
    await client.update(tables.teamsCompanies).set({ callsOn: false, helpOn: false });
    await fillMonth(organizationId);
    await usageRecordsFixture({ count: FREE_MESSAGES, kind: "tutorMessage", userId: user.id });

    await expect(ask({ userId: user.id })).resolves.toStrictEqual({ status: "allowed" });

    await expect(claimCall({ seconds: LONG_CALL, userId: user.id })).resolves.toStrictEqual({
      status: "allowed",
    });

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(startGoal({ language: null, userId: user.id })).resolves.toStrictEqual({
      status: "allowed",
    });

    await expect(findOwnHolds(user.id)).resolves.toStrictEqual([]);
  });

  it("a language they were given and nothing else", async () => {
    const { organizationId, user } = await coveredLearner({ language: "es", ownCourses: "nobody" });
    const { excel, spanish } = await ownGoals(user.id);

    await ask({ goalId: excel.id, userId: user.id });

    await expect(findOwnHolds(user.id)).resolves.toStrictEqual([]);

    await ask({ goalId: spanish.id, userId: user.id });

    await expect(findOwnHolds(user.id)).resolves.toMatchObject([{ organizationId }]);

    await usageRecordsFixture({ count: FREE_GOALS, kind: "goal", userId: user.id });

    await expect(startGoal({ language: null, userId: user.id })).resolves.toMatchObject({
      limit: { tier: "free" },
      status: "limitReached",
    });

    await expect(startGoal({ language: "es", userId: user.id })).resolves.toStrictEqual({
      status: "allowed",
    });
  });

  it("nothing outside a language they were given, whatever goal is sent or open", async () => {
    const { organizationId, user } = await coveredLearner({ language: "es", ownCourses: "nobody" });
    const { spanish } = await ownGoals(user.id);
    const lesson = await companyLesson({ organizationId: null, written: false });

    await db
      .insert(tables.userLearningProfiles)
      .values({ activeGoalId: spanish.id, userId: user.id });

    await askForLesson({ goalId: spanish.id, lessonId: lesson.id, userId: user.id });
    await ask({ userId: user.id });
    await claimUsageFor({ kind: "mindMap", targetId: randomUUID(), userId: user.id });

    await expect(findOwnHolds(user.id)).resolves.toStrictEqual([]);

    const spanishLesson = await companyLesson({ organizationId: null, written: false });

    await db
      .update(tables.lessons)
      .set({ targetLanguage: "es" })
      .where(eq(tables.lessons.id, spanishLesson.id));

    await askForLesson({ lessonId: spanishLesson.id, userId: user.id });

    await expect(findOwnHolds(user.id)).resolves.toMatchObject([{ organizationId }]);
  });

  it("three new plans a day, then what their free plan has, then tomorrow", async () => {
    const { user } = await coveredLearner();
    const start = () => startGoal({ language: null, userId: user.id });

    await start();
    await start();
    await start();
    await usageRecordsFixture({ count: FREE_GOALS, kind: "goal", userId: user.id });

    await expect(start()).resolves.toMatchObject({
      limit: { period: "day", resource: "goal", tier: "plus" },
      status: "limitReached",
    });
  });

  it("each run of a lesson of ours, so one that failed never stops the next company", async () => {
    const lesson = await companyLesson({ organizationId: null, written: false });
    const [first, second] = await Promise.all([coveredLearner(), coveredLearner()]);

    const write = async ({ user }: { user: { id: string } }) => {
      await askForLesson({ lessonId: lesson.id, userId: user.id });
      const holdId = await holdLessonWriting({ lessonId: lesson.id, userId: user.id });

      if (!holdId) {
        throw new Error("Expected a company to pay");
      }

      return holdId;
    };

    const failed = await write(first);
    await settleHold(failed);
    const written = await write(second);

    await db.transaction((tx) =>
      chargeHold(tx, {
        holdId: written,
        kind: "ai",
        micros: 500_000,
        occurredAt: new Date(),
        sourceKey: randomUUID(),
      }),
    );

    await settleHold(written, { isMade: true });

    await expect(listCharges(first.organizationId)).resolves.toStrictEqual([]);

    await expect(listCharges(second.organizationId)).resolves.toMatchObject([
      { amountMicros: 500_000n, work: "newLesson" },
    ]);
  });

  it("whoever's start was admitted, when somebody who joined them gets there first", async () => {
    const lesson = await companyLesson({ organizationId: null, written: false });
    const [first, joined] = await Promise.all([coveredLearner(), coveredLearner()]);
    const lessonId = lesson.id;

    // One after the other: both are told to start it, and only one start is admitted.
    const starts = [
      await requestLessonGenerationFor({ lessonId, userId: first.user.id }),
      await requestLessonGenerationFor({ lessonId, userId: joined.user.id }),
    ];

    expect(starts).toMatchObject([{ status: "start" }, { status: "start" }]);

    const [placed] = await findOwnHolds(first.user.id);

    const guest = await userFixture();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));

    await expect(holdLessonWriting({ lessonId, userId: guest.id })).resolves.toBe(placed?.id);
    await expect(holdLessonWriting({ lessonId, userId: joined.user.id })).resolves.toBe(placed?.id);
    await expect(findOwnHolds(joined.user.id)).resolves.toStrictEqual([]);

    // Written, paid and pulled: nobody set anything aside to have it written again.
    await settleHold(placed?.id ?? "", { isMade: true });

    await expect(holdLessonWriting({ lessonId, userId: joined.user.id })).resolves.toBeNull();
  });

  it("nobody, when somebody on the free plan asked first, and their company when nobody asked", async () => {
    const [asked, ahead] = await Promise.all([
      companyLesson({ organizationId: null, written: false }),
      companyLesson({ organizationId: null, written: false }),
    ]);

    const [free, { organizationId, user }] = await Promise.all([userFixture(), coveredLearner()]);
    const { excel } = await ownGoals(user.id);
    const forPlan = { goalId: excel.id, isAhead: true, userId: user.id };

    await requestLessonGenerationFor({ lessonId: asked.id, userId: free.id });
    await requestLessonGenerationFor({ lessonId: asked.id, userId: user.id });

    await expect(holdLessonWriting({ lessonId: asked.id, userId: user.id })).resolves.toBeNull();
    await expect(holdLessonWriting({ ...forPlan, lessonId: asked.id })).resolves.toBeNull();

    const holdId = await holdLessonWriting({ ...forPlan, lessonId: ahead.id });

    await expect(findOwnHolds(user.id)).resolves.toMatchObject([{ id: holdId, organizationId }]);

    // Asked for while it's written ahead, it's on the bill once, and nothing stays set aside.
    const workflowRunId = randomUUID();
    await requestLessonGenerationFor({ lessonId: ahead.id, userId: user.id });

    await db
      .update(tables.lessons)
      .set({ contentRunId: workflowRunId, contentStatus: "running" })
      .where(eq(tables.lessons.id, ahead.id));

    await completeLessonContent({ holdId: holdId ?? "", lessonId: ahead.id, workflowRunId });

    // Its review is a call too, after it's open.
    await db.transaction((tx) =>
      chargeHold(tx, {
        holdId: holdId ?? "",
        kind: "ai",
        micros: 400_000,
        occurredAt: new Date(),
        sourceKey: randomUUID(),
      }),
    );

    await settleHold(holdId ?? "", { isMade: true });

    await expect(readMonth(organizationId)).resolves.toMatchObject({
      reservedMicros: 0n,
      settledMicros: 400_000n,
    });
  });

  it("nobody, for a lesson that failed at one job and is asked for again after it", async () => {
    const { organizationId, personId, user, ...company } = await coveredLearner();
    const lesson = await companyLesson({ organizationId: null, written: false });
    const lessonId = lesson.id;
    const staleRunId = randomUUID();
    await askForLesson({ lessonId, userId: user.id });

    await db
      .update(tables.lessons)
      .set({ contentRunId: staleRunId, contentStatus: "running" })
      .where(eq(tables.lessons.id, lessonId));

    await addOwner(company);
    await db.transaction((tx) => endStay(tx, { now: new Date(), organizationId, personId }));
    await releaseStaleLessonClaims({ lessonId, staleRunId });

    await expect(readMonth(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });

    await askForLesson({ lessonId, userId: user.id });

    await expect(holdLessonWriting({ lessonId, userId: user.id })).resolves.toBeNull();
  });

  it("small help in a lesson it pays for, even once its month is full", async () => {
    const { organizationId, user } = await coveredLearner({
      company: await payingTeam({ limit: 1 }),
    });

    const lesson = await companyLesson({ organizationId: null });
    await claimUsageFor({ kind: "lessonStart", targetId: lesson.id, userId: user.id });
    await fillMonth(organizationId);

    const holdId = await helpIn({ lessonId: lesson.id, userId: user.id });

    await expect(findOwnHolds(user.id)).resolves.toMatchObject([{ id: holdId, organizationId }]);
  });

  it("a call on the phone, on one line when it ends, that takes none of their own minutes", async () => {
    const { organizationId, user } = await coveredLearner();
    const { spanish } = await ownGoals(user.id);
    const call = await goalCallFixture({ goalId: spanish.id, minutes: 5, userId: user.id });

    const viewer = { isGuest: false, tier: "free", userId: user.id } as const;

    const reserved = await db.transaction(async (transaction) => {
      await lockUsageForViewer({ transaction, userId: user.id });

      return reserveLiveCall({
        now: new Date(),
        owner: getLanguageCallOwner({ conversationId: call.id, viewer }),
        provider: geminiLive,
        transaction,
        viewer: (await getEntitlementViewerFor(user.id, transaction)) ?? viewer,
      });
    });

    if (reserved.status !== "reserved") {
      throw new Error(`Refused: ${reserved.status}`);
    }

    expect(reserved.connection).toMatchObject({ payerOrganizationId: organizationId });

    await db
      .update(tables.liveCallConnections)
      .set({
        providerSessionId: randomUUID(),
        startedAt: new Date(Date.now() - 60_000),
        state: "starting",
      })
      .where(eq(tables.liveCallConnections.id, reserved.connection.id));

    await endLiveCall({ connectionId: reserved.connection.id, reason: "learner" });
    await endLiveCall({ connectionId: reserved.connection.id, reason: "learner" });

    const { costMicros } = foundRow(
      await db.query.liveCallConnections.findFirst({ where: { id: reserved.connection.id } }),
    );

    const charges = await listCharges(organizationId);

    expect(charges).toMatchObject([{ work: "call" }]);
    expect(Number(charges[0]?.amountMicros)).toBeCloseTo(costMicros * TEST_AI_PRICE, -1);
    await expect(readMonth(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });

  it("the company for a day they worked there, not for one after its plan ended", async () => {
    const { subscription, user } = await coveredLearner();

    await db
      .update(tables.subscriptions)
      .set({ status: "past_due" })
      .where(eq(tables.subscriptions.id, subscription.id));

    await db
      .update(tables.brandPeriods)
      .set({ pauses: [new Date(Date.now() - MS_PER_DAY)] })
      .where(eq(tables.brandPeriods.subscriptionId, subscription.id));

    await ask({ userId: user.id });

    await expect(findOwnHolds(user.id)).resolves.toStrictEqual([]);
  });
});
