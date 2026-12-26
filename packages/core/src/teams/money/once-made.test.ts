import { randomUUID } from "node:crypto";
import { type UsageKind, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_HOUR, toUTCMidnight } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { listCharges, payingCompany, setAiPrice } from "../../_test-utils/company-learner";
import { closePeriod } from "../../brands/billing/_utils/close-period";
import { settleHold } from "../../brands/billing/charges";
import { placeHolds } from "../../brands/billing/holds";
import { tidyBill } from "../../brands/billing/tidy-bill";
import { endOutlineHold, openGoalHold } from "../../brands/billing/waiting-hold";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { getLessonGenerationState } from "../../library/generation/lesson-generation-state";
import { coveredLearner } from "../_test-utils/covered-learner";
import { payingTeam, readMonth } from "../_test-utils/paying-team";
import { spendOn } from "../_test-utils/spend-on";
import { makeCourse } from "../_test-utils/teams-courses";
import { type HeldLesson } from "../jobs";
import { requestCourseWriting, requestWriting } from "../writing/request-writing";
import { holdForCompany } from "./hold-for-company";

const LESSON = 800_000n;
const FREE_TRIES = 3;

const atOne = () => new Date(toUTCMidnight(new Date()).getTime() + MS_PER_HOUR);

async function holdLesson(organizationId: string): Promise<string> {
  const held = await db.transaction((tx) =>
    holdForCompany(tx, { id: randomUUID(), organizationId, what: "newLesson" }),
  );

  if (held.status !== "held") {
    throw new Error(`Refused: ${held.status}`);
  }

  return held.holdId;
}

const readMoney = async (organizationId: string) => {
  const { reservedMicros, settledMicros } = await readMonth(organizationId);
  return { reservedMicros, settledMicros };
};

const readLines = async (organizationId: string) =>
  (await listCharges(organizationId)).map(({ amountMicros, work }) => [work, amountMicros]);

/** The card's month turns, and our job closes the one before. */
async function beginNextMonth({
  organizationId,
  subscription,
}: Pick<Awaited<ReturnType<typeof payingTeam>>, "organizationId" | "subscription">) {
  const first = await readMonth(organizationId);

  await db
    .update(tables.subscriptions)
    .set({
      periodEnd: new Date(first.endsAt.getTime() + 30 * MS_PER_DAY),
      periodStart: first.endsAt,
    })
    .where(eq(tables.subscriptions.id, subscription.id));

  vi.useFakeTimers({ now: new Date(first.endsAt.getTime() + 1000), toFake: ["Date"] });
  await db.transaction((tx) => closePeriod(tx, first));
  return { first, second: await readMonth(organizationId) };
}

/** A course of its own nobody has written, and the press that asks for all of it. */
async function unwrittenCourse() {
  const { organizationId } = await payingTeam();
  const user = await userFixture();
  const { courseId, lessonIds } = await makeCourse({ contentStatus: "pending", organizationId });
  const payer = { kind: "company", organizationId } as const;

  const press = (lessons: readonly string[] = lessonIds) =>
    db.transaction((tx) => requestWriting(tx, { courseId, lessons, payer, userId: user.id }));

  const pressForCourse = () =>
    db.transaction((tx) => requestCourseWriting(tx, { courseId, payer, userId: user.id }));

  /** What the last press set aside, which its run carries. */
  const listHeld = async (): Promise<HeldLesson[]> => {
    const holds = await db.query.brandHolds.findMany({
      where: { organizationId, settledAt: { isNull: true } },
    });

    return holds.map(({ id, lessonId }) => ({ holdId: id, lessonId: lessonId ?? "" }));
  };

  /** Each run of it ends without a lesson, after a call or before one. */
  const fail = async (micros: number) => {
    for (const { holdId } of await listHeld()) {
      if (holdId && micros > 0) {
        // oxlint-disable-next-line no-await-in-loop -- One run after the other.
        await spendOn(holdId, micros);
      }

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await settleHold(holdId ?? "");

      if (holdId && micros > 0) {
        // An answer that came once the run was over doesn't hide that it failed.
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await spendOn(holdId, 1);
      }
    }
  };

  return { fail, lessonIds, listHeld, organizationId, press, pressForCourse };
}

describe("a company pays for what it got, once", () => {
  it("nothing for a run that failed, whose money is back at once, and one line for the one that worked", async () => {
    const { organizationId } = await payingTeam();
    const failed = await holdLesson(organizationId);
    await spendOn(failed, 300_000);
    await spendOn(failed, 200_000);

    // While it's written, the limit counts all that's set aside and the bill has nothing yet.
    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: LESSON,
      settledMicros: 0n,
    });

    await settleHold(failed);

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 0n,
    });

    const written = await holdLesson(organizationId);
    await spendOn(written, 300_000);
    await spendOn(written, 250_000);

    await Promise.all([
      settleHold(written, { isMade: true }),
      settleHold(written, { isMade: true }),
    ]);

    await settleHold(written);

    await expect(readLines(organizationId)).resolves.toStrictEqual([["newLesson", 550_000n]]);

    // Its pictures can come after it opens.
    await spendOn(written, 10_000);
    // A call of the one that failed, answered late.
    await spendOn(failed, 70_000);

    await expect(readLines(organizationId)).resolves.toStrictEqual([
      ["newLesson", 550_000n],
      ["newLesson", 10_000n],
    ]);

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 560_000n,
    });
  });

  it("no more than twice the price it was told, however many drafts a lesson took", async () => {
    const { organizationId } = await payingTeam();
    const [usual, long] = [await holdLesson(organizationId), await holdLesson(organizationId)];
    await spendOn(usual, 1_190_000);
    await spendOn(long, 1_000_000);
    await spendOn(long, 840_000);
    await settleHold(usual, { isMade: true });
    await settleHold(long, { isMade: true });

    await expect(readLines(organizationId)).resolves.toStrictEqual([
      ["newLesson", 1_190_000n],
      ["newLesson", 1_200_000n],
    ]);

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 2_390_000n,
    });
  });

  it.each([
    { late: 0, lines: [1_200_000n] },
    { late: 70_000, lines: [1_190_000n, 10_000n] },
  ])(
    "no more than that with a picture that comes once it opened, $late of it",
    async ({ late, lines }) => {
      const { organizationId } = await payingTeam();
      const lesson = await holdLesson(organizationId);
      await spendOn(lesson, 1_260_000 - late);
      await settleHold(lesson, { isMade: true });

      if (late > 0) {
        await spendOn(lesson, late);
        await spendOn(lesson, late);
      }

      const charges = await listCharges(organizationId);

      expect(charges.map(({ amountMicros }) => amountMicros).filter(Boolean)).toStrictEqual(lines);

      await expect(readMoney(organizationId)).resolves.toStrictEqual({
        reservedMicros: 0n,
        settledMicros: 1_200_000n,
      });
    },
  );

  it.each([
    { currency: "eur", most: 1_090_910n, usdRate: "1.1" },
    { currency: "eur", most: 1_200_000n, usdRate: "1" },
    { currency: "brl", most: 1_138_462n, usdRate: "6.5" },
    { currency: "brl", most: 1_480_000n, usdRate: "5" },
  ])(
    "no more than twice the price it reads in $currency, at $usdRate a dollar",
    async ({ currency, most, usdRate }) => {
      const { organizationId } = await payingTeam();

      await db
        .update(tables.teamsCompanies)
        .set({ currency })
        .where(eq(tables.teamsCompanies.organizationId, organizationId));

      await db
        .update(tables.brandPeriods)
        .set({ usdRate })
        .where(eq(tables.brandPeriods.organizationId, organizationId));

      const lesson = await holdLesson(organizationId);
      await spendOn(lesson, 1_840_000);
      await settleHold(lesson, { isMade: true });

      await expect(readLines(organizationId)).resolves.toStrictEqual([["newLesson", most]]);
    },
  );

  it("on one month's bill alone, so a picture that comes in the next is ours", async () => {
    const { organizationId, subscription } = await payingTeam();
    const lesson = await holdLesson(organizationId);
    await spendOn(lesson, 400_000);
    await settleHold(lesson, { isMade: true });
    await beginNextMonth({ organizationId, subscription });
    await spendOn(lesson, 10_000);

    const charges = await listCharges(organizationId);

    expect(charges.map(({ amountMicros }) => amountMicros)).toStrictEqual([400_000n, 0n]);
  });

  it("counts what a run used past what was set aside for it, until it's paid or given back", async () => {
    const { organizationId } = await payingTeam();
    const [failed, written] = [await holdLesson(organizationId), await holdLesson(organizationId)];
    await spendOn(failed, 1_000_000);
    await spendOn(written, 900_000);

    await expect(readMoney(organizationId)).resolves.toMatchObject({ reservedMicros: 1_900_000n });

    await settleHold(failed);
    await settleHold(written, { isMade: true });

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 900_000n,
    });
  });

  it("nothing for a run that died, within a day", async () => {
    const { organizationId } = await payingTeam();
    const died = await holdLesson(organizationId);
    await spendOn(died, 500_000);

    await db
      .update(tables.brandHolds)
      .set({ createdAt: new Date(Date.now() - 2 * MS_PER_DAY) })
      .where(eq(tables.brandHolds.id, died));

    await tidyBill(organizationId);

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 0n,
    });
  });

  it("on the month it's ready in, and nothing on either when it failed", async () => {
    const { organizationId, subscription } = await payingTeam();
    const [failed, written] = [await holdLesson(organizationId), await holdLesson(organizationId)];
    await spendOn(failed, 400_000);
    await spendOn(written, 300_000);

    const { first, second } = await beginNextMonth({ organizationId, subscription });

    expect(second.id).not.toBe(first.id);
    expect(second.reservedMicros).toBe(2n * LESSON);

    await settleHold(failed);
    await spendOn(written, 100_000);
    await settleHold(written, { isMade: true });

    const months = await db.query.brandPeriods.findMany({
      columns: { reservedMicros: true, settledMicros: true },
      orderBy: { startsAt: "asc" },
      where: { organizationId },
    });

    expect(months).toStrictEqual([
      { reservedMicros: 0n, settledMicros: 0n },
      { reservedMicros: 0n, settledMicros: 400_000n },
    ]);
  });

  it.each(["goal", "mindMap", "outline"] as const satisfies UsageKind[])(
    "the same for a %s somebody it covers picked alone",
    async (kind) => {
      const { organizationId, user } = await coveredLearner();
      const targetId = randomUUID();

      const start = async () => {
        await claimUsageFor({ kind, targetId, userId: user.id });

        const hold = await db.query.brandHolds.findFirst({
          orderBy: { id: "desc" },
          where: { organizationId },
        });

        return kind === "goal"
          ? foundRow(
              (await openGoalHold({ goalId: targetId, runId: randomUUID() }))?.holdId ?? undefined,
            )
          : foundRow(hold).id;
      };

      const failed = await start();
      await spendOn(failed, 50_000);
      await endOutlineHold(failed, { isMade: false });

      await expect(readMoney(organizationId)).resolves.toStrictEqual({
        reservedMicros: 0n,
        settledMicros: 0n,
      });

      const made = await start();
      await spendOn(made, 60_000);
      await endOutlineHold(made, { isMade: true });

      await expect(readLines(organizationId)).resolves.toStrictEqual([["newLesson", 60_000n]]);
    },
  );

  it("each run of a goal apart, so one that fails takes nothing from one going on beside it", async () => {
    const { organizationId, user } = await coveredLearner();
    const goalId = randomUUID();
    await claimUsageFor({ kind: "goal", targetId: goalId, userId: user.id });

    const open = async () =>
      foundRow((await openGoalHold({ goalId, runId: randomUUID() }))?.holdId ?? undefined);

    const built = await open();
    await spendOn(built, 90_000);
    await settleHold(built, { isMade: true });

    const [failing, rebuilt] = [await open(), await open()];
    await spendOn(failing, 50_000);
    await spendOn(rebuilt, 70_000);
    await settleHold(failing);
    await settleHold(rebuilt, { isMade: true });

    expect(new Set([built, failing, rebuilt]).size).toBe(3);

    // None of them is one of the new plans they may start today.
    await open();
    const [second, third] = [randomUUID(), randomUUID()];

    for (const targetId of [second, third]) {
      // oxlint-disable-next-line no-await-in-loop -- One plan after the other.
      await claimUsageFor({ kind: "goal", targetId, userId: user.id });
    }

    await expect(
      db.$count(
        tables.brandHolds,
        matching.brandHolds({
          organizationId,
          workKey: { in: [`goal:${second}`, `goal:${third}`] },
        }),
      ),
    ).resolves.toBe(2);

    await expect(readLines(organizationId)).resolves.toStrictEqual([
      ["newLesson", 90_000n],
      ["newLesson", 70_000n],
    ]);
  });

  it("each call of a company with a public page, as it comes, whatever becomes of its lesson", async () => {
    setAiPrice();
    const { organizationId } = await payingCompany();

    const placed = await db.transaction((tx) =>
      placeHolds(tx, {
        asks: [{ id: randomUUID(), micros: Number(LESSON), work: "lesson" }],
        now: new Date(),
        organizationId,
      }),
    );

    const [holdId = ""] = placed.status === "held" ? placed.ids : [];
    await spendOn(holdId, 300_000);
    await settleHold(holdId);

    await expect(readLines(organizationId)).resolves.toStrictEqual([[null, 300_000n]]);
  });
});

describe("what fails again and again", () => {
  it("waits for tomorrow after three tries that cost us, and holds up nothing else", async () => {
    const { fail, lessonIds, listHeld, organizationId, press } = await unwrittenCourse();
    const [stuck = "", ...others] = lessonIds;

    // An AI that never answered cost nothing, so it isn't a try.
    await press([stuck]);
    await fail(0);

    for (let tries = 0; tries < FREE_TRIES; tries += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One press after the other.
      await expect(press([stuck])).resolves.toMatchObject({ status: "owed" });

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await fail(400_000);
    }

    await expect(press([stuck])).resolves.toStrictEqual({ status: "tooMany" });
    await expect(getLessonGenerationState(stuck)).resolves.not.toMatchObject({ status: "ready" });

    await expect(press()).resolves.toMatchObject({ lessonIds: others, status: "owed" });
    expect((await listHeld()).map(({ lessonId }) => lessonId)).toStrictEqual(others);
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);

    vi.useFakeTimers({ now: new Date(Date.now() + MS_PER_DAY), toFake: ["Date"] });

    await expect(press([stuck])).resolves.toMatchObject({ status: "owed" });
  });

  it("is back the next morning where the company is, wherever that is", async () => {
    const { fail, organizationId, pressForCourse } = await unwrittenCourse();

    await db
      .update(tables.teamsCompanies)
      .set({ timeZone: "Pacific/Kiritimati" })
      .where(eq(tables.teamsCompanies.organizationId, organizationId));

    // Three in the afternoon there, and one in the morning in UTC.
    vi.useFakeTimers({ now: atOne(), toFake: ["Date"] });

    for (let tries = 0; tries < FREE_TRIES; tries += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One press after the other.
      await pressForCourse();
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await fail(50_000);
    }

    await expect(pressForCourse()).resolves.toStrictEqual({ status: "tooMany" });

    vi.setSystemTime(Date.now() + MS_PER_DAY / 2);

    await expect(pressForCourse()).resolves.toStrictEqual({ status: "owed" });
  });

  it("does the same for a course's plan", async () => {
    const { fail, pressForCourse } = await unwrittenCourse();

    for (let tries = 0; tries < FREE_TRIES; tries += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One press after the other.
      await expect(pressForCourse()).resolves.toStrictEqual({ status: "owed" });

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await fail(50_000);
    }

    await expect(pressForCourse()).resolves.toStrictEqual({ status: "tooMany" });
  });
});
