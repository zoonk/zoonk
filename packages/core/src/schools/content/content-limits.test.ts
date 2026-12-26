import { randomUUID } from "node:crypto";
import { type ContentPayer, db, eq, foundRow, sameAs, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listFullLimits, readSpent } from "../../library/official-units/claim-writing";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { makeOneSchool } from "../_test-utils/one-school";
import { readSchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { oweSchoolWork } from "../due/school-due";
import { claimOwedContent } from "./claim-owed-content";
import { getPlanLimit, getTrialsPot } from "./content-limits";
import { findPayment } from "./content-payment";
import { getItemWait } from "./get-item-wait";
import { tellNothingLeft } from "./tell-nothing-left";

vi.mock("@zoonk/utils/logger", async (original) => ({
  ...(await original<object>()),
  reportFailure: vi.fn(),
}));

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;
/** What one item is forecast at, its class and its lessons. */
const ITEM_USD = 2.65;

const TRIAL = {
  endsOn: "2099-12-31",
  people: 300,
  plan: "schoolAndLessons",
  startsOn: "2020-01-01",
} as const;

const CONTRACT = {
  ...TRIAL,
  price: {
    amount: 100_000,
    currency: "USD",
    payEveryMonths: null,
    payHow: "check",
    unit: "everyone",
  },
} as const;

type School = Awaited<ReturnType<typeof makeOneSchool>>;

/** A model's answer, saved in its own time as every call is. */
async function saveCall({
  contentWritingId,
  costUsd,
}: {
  contentWritingId: string;
  costUsd: number;
}) {
  await db
    .insert(tables.aiCalls)
    .values({
      contentScope: "shared",
      contentWritingId,
      costUsd,
      latencyMs: 1,
      model: "test",
      promptVersion: "test",
      provider: "test",
      requestedModel: "test",
      runId: randomUUID(),
      task: "test",
    });
}

/** One more thing somebody had written, on this day. */
async function spend({
  costUsd,
  createdAt = new Date(),
  payer,
  subscriptionId = null,
}: {
  costUsd: number;
  createdAt?: Date;
  payer: ContentPayer;
  subscriptionId?: string | null;
}) {
  const { itemIds } = await makeCurriculum({ items: 1 });

  const { id: contentWritingId } = foundRow(
    await db
      .insert(tables.contentWritings)
      .values({
        createdAt,
        forecastUsd: 1,
        gradeKey: "6",
        itemId: itemIds[0] ?? "",
        language: "en",
        minutes: 50,
        payer,
        piece: "classPlan",
        state: "written",
        subjectKey: "math",
        subscriptionId,
      })
      .returning(),
  );

  await saveCall({ contentWritingId, costUsd });
}

async function readPayment({ schoolId }: School) {
  const school = await readSchoolFacts(schoolId);
  const payment = school && (await findPayment({ now: new Date(), school }));

  if (!payment) {
    throw new Error("Nobody pays");
  }

  return payment;
}

/** A class that follows a curriculum of one item, and the look that would have it written. */
async function askForItem(school: School) {
  const { curriculum, itemIds } = await makeCurriculum({ items: 1 });
  const rowId = await followCurriculum(school, { curriculum });
  const work = { kind: "writeCourse", rowId, schoolId: school.schoolId, tries: 1 } as const;

  await workInSchool(school.schoolId, ({ db: client }) =>
    oweSchoolWork(client, { dueAt: new Date(), kind: "writeCourse", rowId }),
  );

  return {
    claim: () => claimOwedContent({ now: new Date(), owed: [work] }),
    wait: () =>
      getItemWait({
        age: 11,
        isAsked: true,
        isShared: true,
        isWriting: false,
        itemId: itemIds[0] ?? "",
        language: "en",
        schoolId: school.schoolId,
      }),
  };
}

const addMonths = (date: Date, months: number) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate()));

describe("how much a plan may have written", () => {
  beforeEach(() => {
    vi.mocked(reportFailure).mockReset();
  });

  it.each([
    { limitUsd: 100, name: "schoolAndLessons", students: 4 },
    { limitUsd: 3000, name: "schoolAndLessons", students: 300 },
    { limitUsd: 5000, name: "schoolAndLessons", students: 20_000 },
    { limitUsd: 100, name: "school", students: 40 },
    { limitUsd: 600, name: "school", students: 300 },
    { isTrial: true, limitUsd: 30, name: "schoolAndLessons", students: 300 },
    { contentUsd: 0, limitUsd: 0, name: "schoolAndLessons", students: 300 },
    { contentUsd: 7000, limitUsd: 7000, name: "school", students: 300 },
  ] as const)(
    "is $limitUsd for $students students of $name",
    ({ limitUsd, name, students, ...rest }) => {
      const terms = {
        contentUsd: null,
        isTrial: false,
        name,
        students,
        subscriptionId: "plan",
        ...rest,
      };

      expect(getPlanLimit({ now: new Date(), terms })).toMatchObject({ limitUsd });
    },
  );

  it("counts the last 12 months, whatever a plan spent before them", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: CONTRACT });
    const { subscriptionId } = await readPayment(school);

    const listFull = async () =>
      listFullLimits({ payment: await readPayment(school), pieces: ["classPlan", "lessons"] });

    const spendIn = (months: number) =>
      spend({
        costUsd: 2999,
        createdAt: addMonths(new Date(), -months),
        payer: "contract",
        subscriptionId,
      });

    await spendIn(13);

    await expect(listFull()).resolves.toStrictEqual([]);

    await spendIn(11);

    await expect(listFull()).resolves.toMatchObject([{ limitUsd: 3000, opensAt: null }]);
  });

  it("counts what each call came to, however late it was saved", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: CONTRACT });

    const {
      limits: [own],
      subscriptionId,
    } = await readPayment(school);

    await spend({ costUsd: 0.5, payer: "contract", subscriptionId });

    const { id } = foundRow(
      await db.query.contentWritings.findFirst({
        where: { subscriptionId: sameAs(subscriptionId) },
      }),
    );

    await saveCall({ contentWritingId: id, costUsd: 1.3 });

    await expect(own && readSpent(own)).resolves.toBeCloseTo(1.8);
  });

  it("gives a plan paid by card what its bill's students come to", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: null });

    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: addMonths(new Date(), 6),
        periodStart: addMonths(new Date(), -6),
        plan: "schoolAndLessons",
        provider: "stripe",
        referenceId: school.schoolId,
        seats: 420,
        status: "active",
      });

    await expect(readPayment(school)).resolves.toMatchObject({
      limits: [{ limitUsd: 4200 }],
      payer: "contract",
    });
  });

  it("goes on with what a trial spent once a card is added to it", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: TRIAL });
    const { subscriptionId } = await readPayment(school);
    await spend({ costUsd: 30, payer: "trial", subscriptionId });

    await db
      .update(tables.subscriptions)
      .set({ periodEnd: new Date() })
      .where(eq(tables.subscriptions.referenceId, school.schoolId));

    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: addMonths(new Date(), 1),
        periodStart: new Date(),
        plan: "school",
        provider: "stripe",
        referenceId: school.schoolId,
        seats: 300,
        status: "trialing",
      });

    const {
      limits: [own],
      ...payment
    } = await readPayment(school);

    expect(payment).toMatchObject({ payer: "trial", subscriptionId });
    expect(own).toMatchObject({ limitUsd: 30 });
    await expect(own && readSpent(own)).resolves.toBe(30);
  });

  it("gives the last of the trials' pot to one of two that ask at once, and our team hears it once", async () => {
    const trials = [
      await makeOneSchool({ classes: [CLASS], contract: TRIAL }),
      await makeOneSchool({ classes: [CLASS], contract: TRIAL }),
    ];

    const asked = await Promise.all(trials.map((school) => askForItem(school)));
    const pot = getTrialsPot(new Date());

    await spend({ costUsd: pot.limitUsd - (await readSpent(pot)) - ITEM_USD - 1, payer: "trial" });

    const claims = await Promise.all(asked.map(({ claim }) => claim()));

    expect(claims.flatMap(({ runs }) => runs)).toHaveLength(1);

    const late = asked[claims.findIndex(({ runs }) => runs.length === 0)];

    // It says the day the pot has room again.
    await expect(late?.wait()).resolves.toStrictEqual({
      kind: "notWritten",
      opensOn: pot.opensAt?.toISOString().slice(0, 10),
    });

    await late?.claim();

    expect(vi.mocked(reportFailure).mock.calls).toStrictEqual([
      ["Nothing is left for new school content", { key: "trials", tags: undefined }],
    ]);
  });

  it("tells our team when the pot of teachers alone is empty, and not when one had their part", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: null });
    const { limits, ...payment } = await readPayment(school);
    const [pot, own] = limits;

    await tellNothingLeft({ full: own ? [own] : [], payment: { ...payment, limits } });

    expect(reportFailure).not.toHaveBeenCalled();

    await tellNothingLeft({ full: pot ? [pot] : [], payment: { ...payment, limits } });
    await tellNothingLeft({ full: limits, payment: { ...payment, limits } });

    expect(vi.mocked(reportFailure).mock.calls).toStrictEqual([
      ["Nothing is left for new school content", { key: "alone", tags: undefined }],
    ]);
  });

  it("promises no day to a trial that's over before the pot has room", async () => {
    const pot = getTrialsPot(new Date());
    const [endsOn = ""] = (pot.opensAt?.toISOString() ?? "").split("T");
    const lastDay = addMonths(new Date(`${endsOn}T00:00:00Z`), 0);
    lastDay.setUTCDate(lastDay.getUTCDate() - 1);

    const school = await makeOneSchool({
      classes: [CLASS],
      contract: { ...TRIAL, endsOn: lastDay.toISOString().slice(0, 10) },
      timeZone: "UTC",
    });

    const { wait } = await askForItem(school);
    await spend({ costUsd: pot.limitUsd, payer: "trial" });

    await expect(wait()).resolves.toStrictEqual({ kind: "noneLeft" });
  });

  it("tells our team which contract has nothing left, once a day and without the school's name", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: CONTRACT });
    const { claim, wait } = await askForItem(school);
    const { subscriptionId } = await readPayment(school);
    await spend({ costUsd: 3000, payer: "contract", subscriptionId });

    await claim();
    await claim();

    const { id } = foundRow(
      await db.query.organizationContracts.findFirst({
        where: { organizationId: school.schoolId },
      }),
    );

    expect(vi.mocked(reportFailure).mock.calls).toStrictEqual([
      [
        "Nothing is left for new school content",
        { key: "plan", tags: { "contract.id": id, "subscription.id": subscriptionId } },
      ],
    ]);

    await expect(wait()).resolves.toStrictEqual({ kind: "noneLeft" });
  });
});
