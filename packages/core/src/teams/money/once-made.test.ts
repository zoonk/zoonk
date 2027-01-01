import { randomUUID } from "node:crypto";
import {
  type BrandPeriod,
  type Subscription,
  type UsageKind,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, toUTCMidnight } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { listCharges, payingCompany } from "../../_test-utils/company-learner";
import { readBillLines } from "../../brands/billing/_utils/bill-lines";
import { closePeriod } from "../../brands/billing/_utils/close-period";
import { openPeriod } from "../../brands/billing/_utils/period";
import { settleHold } from "../../brands/billing/charges";
import { placeHolds } from "../../brands/billing/holds";
import { tidyBill } from "../../brands/billing/tidy-bill";
import { endOutlineHold, openGoalHold } from "../../brands/billing/waiting-hold";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { getLessonGenerationState } from "../../library/generation/lesson-generation-state";
import { chargeAi } from "../_test-utils/charge-ai";
import { coveredLearner } from "../_test-utils/covered-learner";
import { payingTeam, readMonth } from "../_test-utils/paying-team";
import { spendOn } from "../_test-utils/spend-on";
import { makeCourse } from "../_test-utils/teams-courses";
import { type HeldLesson } from "../jobs";
import { requestLanguageWriting, requestWriting } from "../writing/request-writing";
import { USE_HOLDS } from "./_utils/teams-plan";
import { holdForCompany } from "./hold-for-company";

const LESSON = BigInt(USE_HOLDS.newLesson);
const FREE_TRIES = 3;

const atOne = () => new Date(toUTCMidnight(new Date()).getTime() + MS_PER_HOUR);

async function holdLesson(organizationId: string, lessonId?: string): Promise<string> {
  const held = await db.transaction((tx) =>
    holdForCompany(tx, { id: randomUUID(), lessonId, organizationId, what: "newLesson" }),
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

/** The card's month turns, and nothing of ours closed the one before yet. */
async function turnMonth({
  organizationId,
  subscription,
}: {
  organizationId: string;
  subscription: Pick<Subscription, "id">;
}): Promise<BrandPeriod> {
  const first = await readMonth(organizationId);

  await db
    .update(tables.subscriptions)
    .set({
      periodEnd: new Date(first.endsAt.getTime() + 30 * MS_PER_DAY),
      periodStart: first.endsAt,
    })
    .where(eq(tables.subscriptions.id, subscription.id));

  vi.useFakeTimers({ now: new Date(first.endsAt.getTime() + 1000), toFake: ["Date"] });
  return first;
}

/** And our job closes it. */
async function beginNextMonth(company: Parameters<typeof turnMonth>[0]) {
  const first = await turnMonth(company);
  await db.transaction((tx) => closePeriod(tx, first));
  // Whatever comes next opens the new one.
  await db.transaction((tx) => openPeriod(tx, { ...company, now: new Date() }));
  return { first, second: await readMonth(company.organizationId) };
}

/** A course of its own nobody has written, and the press that asks for all of it. */
async function unwrittenCourse() {
  const { organizationId } = await payingTeam();
  const user = await userFixture();
  const { courseId, lessonIds } = await makeCourse({ contentStatus: "pending", organizationId });
  const payer = { kind: "company", organizationId } as const;

  const press = (lessons: readonly string[] = lessonIds) =>
    db.transaction((tx) => requestWriting(tx, { courseId, lessons, payer, userId: user.id }));

  const pressForLanguage = () =>
    db.transaction((tx) =>
      requestLanguageWriting(tx, { courseId, lessons: 1, payer, userId: user.id }),
    );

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

  return { fail, lessonIds, listHeld, organizationId, press, pressForLanguage };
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

    // What's made for it once it's settled is ours.
    await spendOn(written, 10_000);
    // A call of the one that failed, answered late.
    await spendOn(failed, 70_000);

    await expect(readLines(organizationId)).resolves.toStrictEqual([["newLesson", 550_000n]]);

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 550_000n,
    });
  });

  it("no more than twice the price it was told, however many drafts a lesson took", async () => {
    const { organizationId } = await payingTeam();
    const [usual, long] = [await holdLesson(organizationId), await holdLesson(organizationId)];
    await spendOn(usual, 1_790_000);
    await spendOn(long, 1_000_000);
    await spendOn(long, 940_000);
    await settleHold(usual, { isMade: true });
    await settleHold(long, { isMade: true });

    await expect(readLines(organizationId)).resolves.toStrictEqual([
      ["newLesson", 1_790_000n],
      ["newLesson", 1_800_000n],
    ]);

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 3_590_000n,
    });
  });

  it.each([
    { currency: "eur", most: 1_636_363n, usdRate: "1.1" },
    { currency: "eur", most: 1_800_000n, usdRate: "1" },
    { currency: "brl", most: 1_692_307n, usdRate: "6.5" },
    { currency: "brl", most: 2_200_000n, usdRate: "5" },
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
      await spendOn(lesson, 2_300_000);
      await settleHold(lesson, { isMade: true });

      await expect(readLines(organizationId)).resolves.toStrictEqual([["newLesson", most]]);
    },
  );

  it("no more than twice the price of a language for a lesson said again in it", async () => {
    const { organizationId } = await payingTeam();

    const [english, spanish] = [
      await makeCourse({ organizationId }),
      await makeCourse({ language: "es", organizationId }),
    ];

    const training = foundRow(
      await db
        .insert(tables.teamsTrainings)
        .values({ organizationId, title: "Refunds" })
        .returning(),
    );

    for (const [minutes, { courseId, language }] of [
      { courseId: english.courseId, language: "en" },
      { courseId: spanish.courseId, language: "es" },
    ].entries()) {
      // oxlint-disable-next-line no-await-in-loop -- The first one made is the course's own language.
      await db
        .insert(tables.teamsEditions)
        .values({
          courseId,
          createdAt: new Date(Date.now() + minutes * MS_PER_MINUTE),
          language,
          organizationId,
          trainingId: training.id,
        });
    }

    for (const lessonId of [english.lessonIds[0], spanish.lessonIds[0]]) {
      // oxlint-disable-next-line no-await-in-loop -- The bill takes one hold at a time.
      const holdId = await holdLesson(organizationId, lessonId);
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await spendOn(holdId, 300_000);
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await settleHold(holdId, { isMade: true });
    }

    await expect(readLines(organizationId)).resolves.toStrictEqual([
      ["newLesson", 300_000n],
      ["newLesson", 200_000n],
    ]);
  });

  // The most a lesson costs is €1.80, or a hair under in dollars, so nothing beside it may add a cent.
  it.each([
    { beside: 0, cents: 179 },
    { beside: 9089, cents: 180 },
    { beside: 9090, cents: 180 },
    { beside: 9092, cents: 181 },
  ])("a cent less rather than one more, with $beside beside it", async ({ beside, cents }) => {
    const { organizationId } = await payingTeam();

    await db
      .update(tables.brandPeriods)
      .set({ usdRate: "1.1" })
      .where(eq(tables.brandPeriods.organizationId, organizationId));

    await db
      .update(tables.teamsCompanies)
      .set({ currency: "eur" })
      .where(eq(tables.teamsCompanies.organizationId, organizationId));

    const lesson = await holdLesson(organizationId);
    await spendOn(lesson, 1_900_000);
    await settleHold(lesson, { isMade: true });

    if (beside > 0) {
      await chargeAi(organizationId, beside);
    }

    const [ai] = await readBillLines(db, await readMonth(organizationId));

    expect(ai?.cents).toBe(cents);
  });

  it("nothing new past its limit as a month turns, before anything closed the one before", async () => {
    const { organizationId, subscription } = await payingTeam({ limit: 2 });
    const { endsAt } = await readMonth(organizationId);
    vi.useFakeTimers({ now: new Date(endsAt.getTime() - MS_PER_MINUTE), toFake: ["Date"] });
    const first = await holdLesson(organizationId);
    await spendOn(first, 1_000_000);
    await turnMonth({ organizationId, subscription });

    await expect(holdLesson(organizationId)).rejects.toThrow("Refused: full");

    await settleHold(first, { isMade: true });

    await expect(holdLesson(organizationId)).rejects.toThrow("Refused: full");
    await expect(readMoney(organizationId)).resolves.toMatchObject({ settledMicros: 1_000_000n });
  });

  it("counts what a run used past what was set aside for it, until it's paid or given back", async () => {
    const { organizationId } = await payingTeam();
    const [failed, written] = [await holdLesson(organizationId), await holdLesson(organizationId)];
    await spendOn(failed, 1_500_000);
    await spendOn(written, 1_400_000);

    await expect(readMoney(organizationId)).resolves.toMatchObject({ reservedMicros: 2_900_000n });

    await settleHold(failed);
    await settleHold(written, { isMade: true });

    await expect(readMoney(organizationId)).resolves.toStrictEqual({
      reservedMicros: 0n,
      settledMicros: 1_400_000n,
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
      columns: { settledMicros: true },
      orderBy: { startsAt: "asc" },
      where: { organizationId },
    });

    expect(months).toStrictEqual([{ settledMicros: 0n }, { settledMicros: 400_000n }]);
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
    const { fail, organizationId, pressForLanguage } = await unwrittenCourse();

    await db
      .update(tables.teamsCompanies)
      .set({ timeZone: "Pacific/Kiritimati" })
      .where(eq(tables.teamsCompanies.organizationId, organizationId));

    // Three in the afternoon there, and one in the morning in UTC.
    vi.useFakeTimers({ now: atOne(), toFake: ["Date"] });

    for (let tries = 0; tries < FREE_TRIES; tries += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One press after the other.
      await pressForLanguage();
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await fail(50_000);
    }

    await expect(pressForLanguage()).resolves.toStrictEqual({ status: "tooMany" });

    vi.setSystemTime(Date.now() + MS_PER_DAY / 2);

    await expect(pressForLanguage()).resolves.toStrictEqual({ status: "owed" });
  });

  it("does the same for the names of a course in another language", async () => {
    const { fail, pressForLanguage } = await unwrittenCourse();

    for (let tries = 0; tries < FREE_TRIES; tries += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One press after the other.
      await expect(pressForLanguage()).resolves.toStrictEqual({ status: "owed" });

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await fail(50_000);
    }

    await expect(pressForLanguage()).resolves.toStrictEqual({ status: "tooMany" });
  });
});
