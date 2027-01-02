import { randomUUID } from "node:crypto";
import { type ContentPayer, db, eq, foundRow, sameAs, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { reportFailure } from "@zoonk/utils/logger";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSpent } from "../../library/official-units/claim-writing";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { makeOneSchool } from "../_test-utils/one-school";
import { dayAgo } from "../_test-utils/plan-end";
import { resetMail } from "../_test-utils/reset-mail";
import { CONTRACT, TRIAL } from "../_test-utils/school-contracts";
import { settleContent } from "../_test-utils/settle-content";
import { readSchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { oweSchoolWork } from "../due/school-due";
import { claimOwedContent } from "./claim-owed-content";
import { getTrialsPot } from "./content-limits";
import { findPayment } from "./content-payment";
import { getItemWait, waitsForPlan } from "./get-item-wait";

vi.mock("@zoonk/utils/logger", async (original) => ({
  ...(await original<object>()),
  reportFailure: vi.fn(),
}));

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;
/** What one item is forecast at, its class and its lessons. */
const ITEM_USD = 2.65;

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
  piece = "classPlan",
  subscriptionId = null,
}: {
  costUsd: number;
  createdAt?: Date;
  payer: ContentPayer;
  piece?: "classPlan" | "ownLesson";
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
        piece,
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

const waits = ({ schoolId }: School, piece: "lessons" | "ownLesson") =>
  waitsForPlan({ pieces: [piece], schoolId });

/** A class that follows a curriculum of one item, and the look that would have it written. */
async function askForItem(school: School) {
  const {
    curriculum,
    itemIds: [rowId = ""],
  } = await makeCurriculum({ items: 1 });

  const classSubjectId = await followCurriculum(school, { curriculum });
  const work = { kind: "writeItem", rowId, schoolId: school.schoolId, tries: 1 } as const;

  await workInSchool(school.schoolId, async ({ db: client }) => {
    await client
      .insert(tables.classSessions)
      .values({
        classSubjectId,
        day: new Date(),
        itemIds: [rowId],
        // Each ask is another class of the same day.
        slot: (await client.$count(tables.classSessions)) + 1,
        state: "planned",
      })
      .returning()
      .then(foundRow);

    await oweSchoolWork(client, { dueAt: new Date(), kind: "writeItem", rowId });
  });

  return {
    claim: () => claimOwedContent({ now: new Date(), owed: [work] }),
    wait: () =>
      getItemWait({
        age: 11,
        isAsked: true,
        isShared: true,
        isWriting: false,
        itemId: rowId,
        language: "en",
        schoolId: school.schoolId,
      }),
  };
}

/** Its bill counted so many students, and its month is half over. */
async function payByCard({ schoolId }: School, { seats }: { seats: number }) {
  const { id: subscriptionId } = foundRow(
    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: new Date(Date.now() + 15 * MS_PER_DAY),
        periodStart: new Date(Date.now() - 15 * MS_PER_DAY),
        plan: "schoolAndLessons",
        provider: "stripe",
        referenceId: schoolId,
        seats,
        startedAt: new Date(Date.now() - 15 * MS_PER_DAY),
        status: "active",
      })
      .returning(),
  );

  return { subscriptionId };
}

const addMonths = (date: Date, months: number) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate()));

/** What our team was told, by its subject and what it says. */
const listTold = () =>
  vi.mocked(sendEmail).mock.calls.map(([{ subject, ...said }]) => [subject, JSON.stringify(said)]);

describe("how much a plan may have written", () => {
  beforeEach(async () => {
    vi.mocked(reportFailure).mockReset();
    resetMail();
    await settleContent();
  });

  it("goes on for a plan that pays, whatever it had written, and only our team hears of it", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: null });
    const { subscriptionId } = await payByCard(school, { seats: 100 });
    const { claim, wait } = await askForItem(school);
    await spend({ costUsd: 1200, payer: "contract", subscriptionId });

    await expect(wait()).resolves.toStrictEqual({ kind: "writing" });
    await expect(claim().then(({ runs }) => runs)).resolves.toHaveLength(1);

    const about = await askForItem(school);
    await about.claim();

    // Once for the month and once for the year, and not again the next time.
    expect(listTold()).toHaveLength(2);
    expect(reportFailure).not.toHaveBeenCalled();
  });

  it("stops one that pays only where nothing honest gets, and the school isn't told", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: CONTRACT });
    const { claim, wait } = await askForItem(school);
    const { subscriptionId } = await readPayment(school);
    await spend({ costUsd: 5000, payer: "contract", subscriptionId });

    await expect(claim().then(({ runs }) => runs)).resolves.toHaveLength(0);

    await claim();

    expect(reportFailure).toHaveBeenCalledOnce();
    await expect(wait()).resolves.toStrictEqual({ kind: "writing" });
  });

  it("gives a month its card didn't pay no more than a trial has", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: null });
    const { subscriptionId } = await payByCard(school, { seats: 0 });
    const { claim } = await askForItem(school);
    await spend({ costUsd: 250, payer: "contract", subscriptionId });

    await expect(claim().then(({ runs }) => runs)).resolves.toHaveLength(0);
  });

  it("writes nothing on School, and keeps what's owed for the day it has lessons", async () => {
    const plan = { ...CONTRACT, plan: "school" } as const;
    const school = await makeOneSchool({ classes: [CLASS], contract: plan });
    const { claim } = await askForItem(school);

    await expect(claim().then(({ runs }) => runs)).resolves.toHaveLength(0);

    await expect(
      db.query.schoolDues.findMany({ where: { kind: "writeItem", schoolId: school.schoolId } }),
    ).resolves.toHaveLength(1);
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

  it("keeps a trial's private lessons to a quarter of what it may have written, and a paid plan's to nothing", async () => {
    const [tries, pays] = [
      await makeOneSchool({ classes: [CLASS], contract: TRIAL }),
      await makeOneSchool({ classes: [CLASS], contract: null }),
    ];

    const { subscriptionId: trialId } = await readPayment(tries);
    const { subscriptionId: paidId } = await payByCard(pays, { seats: 10 });

    const spent = { costUsd: 63, piece: "ownLesson" } as const;
    await spend({ ...spent, payer: "trial", subscriptionId: trialId });
    await spend({ ...spent, payer: "contract", subscriptionId: paidId });

    await expect(waits(tries, "ownLesson")).resolves.toBe(true);
    await expect(waits(tries, "lessons")).resolves.toBe(false);
    await expect(waits(pays, "ownLesson")).resolves.toBe(false);
  });

  it("goes on with what a trial spent once a card is added to it", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: TRIAL });
    const { subscriptionId } = await readPayment(school);
    await spend({ costUsd: 30, payer: "trial", subscriptionId });

    await db
      .update(tables.organizationContracts)
      .set({ endedOn: dayAgo(1) })
      .where(eq(tables.organizationContracts.organizationId, school.schoolId));

    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: addMonths(new Date(), 1),
        periodStart: new Date(),
        plan: "school",
        provider: "stripe",
        referenceId: school.schoolId,
        seats: 300,
        startedAt: new Date(),
        status: "trialing",
      });

    const {
      limits: [own],
      ...payment
    } = await readPayment(school);

    expect(payment).toMatchObject({ payer: "trial", subscriptionId });
    await expect(own && readSpent(own)).resolves.toBe(30);
  });

  it("tells our team at half of a trial, and the trial only that a plan has it written", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: TRIAL });
    const { subscriptionId } = await readPayment(school);
    const { claim, wait } = await askForItem(school);
    await spend({ costUsd: 130, payer: "trial", subscriptionId });
    await claim();

    expect(listTold().filter(([, said]) => said?.includes("half of what one trial"))).toHaveLength(
      1,
    );

    await spend({ costUsd: 125, payer: "trial", subscriptionId });
    const next = await askForItem(school);

    await expect(next.wait()).resolves.toStrictEqual({ kind: "needsPlan" });
    // What's begun is finished.
    await expect(wait()).resolves.toStrictEqual({ kind: "writing" });
  });

  it("starts a course a trial added with its first topic alone", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: TRIAL });
    const { curriculum, itemIds } = await makeCurriculum({ items: 8 });
    const rowId = await followCurriculum(school, { curriculum });

    const { runs } = await claimOwedContent({
      now: new Date(),
      owed: [{ kind: "writeCourse", rowId, schoolId: school.schoolId, tries: 1 }],
    });

    expect(runs.map(({ itemId }) => itemId)).toStrictEqual(itemIds.slice(0, 1));
  });

  it("writes only what a trial's classes planned, the soonest first, and stops at its limit", async () => {
    const school = await makeOneSchool({ classes: [CLASS], contract: TRIAL });
    const { curriculum, itemIds } = await makeCurriculum({ items: 8 });
    const classSubjectId = await followCurriculum(school, { curriculum });
    const planned = itemIds.slice(0, 5);

    // The last of them is planned for the first day.
    await school.within((client) =>
      client
        .insert(tables.classSessions)
        .values(
          planned.map((itemId, index) => ({
            classSubjectId,
            day: new Date(Date.now() + (planned.length - index) * MS_PER_DAY),
            itemIds: [itemId],
            state: "planned" as const,
          })),
        ),
    );

    const owed = [
      { kind: "writeCourse", rowId: classSubjectId, schoolId: school.schoolId, tries: 1 } as const,
      ...planned.map(
        (rowId) => ({ kind: "writeItem", rowId, schoolId: school.schoolId, tries: 1 }) as const,
      ),
    ];

    const claimWith = async (contentUsd: number) => {
      await db
        .update(tables.organizationContracts)
        .set({ contentUsd })
        .where(eq(tables.organizationContracts.organizationId, school.schoolId));

      const { runs } = await claimOwedContent({ now: new Date(), owed });
      return runs.map(({ itemId }) => itemId).toSorted();
    };

    await expect(claimWith(Math.ceil(ITEM_USD * 3))).resolves.toStrictEqual(
      planned.slice(2).toSorted(),
    );
    // A bigger limit opens the rest at the next look, and still nothing nobody planned.
    await expect(claimWith(Math.ceil(ITEM_USD * 100))).resolves.toStrictEqual(
      planned.slice(0, 2).toSorted(),
    );
  });

  it("gives the last of the trials' pot to one of two that ask at once", async () => {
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

    await expect(late?.wait()).resolves.toStrictEqual({ kind: "needsPlan" });
  });
});
