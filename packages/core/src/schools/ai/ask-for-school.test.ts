import { meterAiCost } from "@zoonk/ai/ai-lock";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { endOfPlan, endPlan } from "../_test-utils/plan-end";
import { CONTRACT, TRIAL } from "../_test-utils/school-contracts";
import { readSchoolFacts } from "../access/school-facts";
import { isAiToolOn } from "./ai-tools";
import { askForSchool } from "./ask-for-school";

/** What a trial has for a month. */
const TRIAL_USD = 50;

type School = Awaited<ReturnType<typeof makeOneSchool>>;
type Asked = Partial<Parameters<typeof askForSchool>[0]>;

/** One call that comes to this much. Null when it wasn't made. */
const ask = ({ schoolId }: School, usd: number | null, asked: Asked = {}) =>
  askForSchool({
    allows: "content",
    ask: async () => {
      meterAiCost(usd);
      return "said";
    },
    schoolId,
    ...asked,
  });

async function readCost({ schoolId }: School): Promise<number> {
  const days = await db.query.schoolAiDays.findMany({ where: { organizationId: schoolId } });
  return days.reduce((sum, { costUsd }) => sum + costUsd, 0);
}

/** A month nobody else's test spends in, so the pot trials share is this test's alone. */
function goTo(day: string) {
  vi.useFakeTimers({ now: new Date(`${day}T12:00:00Z`), toFake: ["Date"] });
}

describe(askForSchool, () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts what a paid plan's calls cost and never refuses one", async () => {
    const school = await makeOneSchool({ contract: CONTRACT });
    const answers = await Promise.all([ask(school, 400), ask(school, 600.5), ask(school, 0)]);

    expect(answers).toStrictEqual(["said", "said", "said"]);
    await expect(readCost(school)).resolves.toBeCloseTo(1000.5);
    await expect(readSchoolFacts(school.schoolId)).resolves.toMatchObject({ aiStop: null });
  });

  it("counts a call that failed, and one nobody could price", async () => {
    const school = await makeOneSchool({ contract: CONTRACT });

    const failed = ask(school, 0, {
      ask: async () => {
        meterAiCost(0.2);
        throw new Error("No answer");
      },
    });

    await expect(failed).rejects.toThrow("No answer");

    await ask(school, null, { forecastUsd: 0.05 });

    await expect(readCost(school)).resolves.toBeCloseTo(0.25);
  });

  it("stops a trial that used its month, but not what was started nor a look for danger", async () => {
    goTo("2031-03-20");
    const school = await makeOneSchool({ contract: TRIAL });
    const before = new Date();

    await expect(ask(school, TRIAL_USD)).resolves.toBe("said");
    await expect(ask(school, 0.1)).resolves.toBeNull();

    await expect(readSchoolFacts(school.schoolId)).resolves.toMatchObject({
      aiStop: { until: new Date("2031-04-01T00:00:00Z") },
    });

    await expect(ask(school, 0.1, { startedAt: before })).resolves.toBe("said");
    await expect(ask(school, 0.1, { isSafety: true })).resolves.toBe("said");

    // What was started is finished that day, and not for the rest of the month.
    goTo("2031-03-22");

    await expect(ask(school, 0.1, { startedAt: before })).resolves.toBeNull();

    goTo("2031-04-01");

    await expect(readSchoolFacts(school.schoolId)).resolves.toMatchObject({ aiStop: null });
    await expect(ask(school, 0.1)).resolves.toBe("said");
  });

  it("goes on at once for a trial that starts to pay", async () => {
    goTo("2031-05-10");
    const school = await makeOneSchool({ contract: TRIAL });
    await ask(school, TRIAL_USD);

    await expect(ask(school, 0.1)).resolves.toBeNull();

    await db
      .update(tables.subscriptions)
      .set({ status: "active" })
      .where(eq(tables.subscriptions.referenceId, school.schoolId))
      .returning()
      .then(foundRow);

    await expect(ask(school, 5 * TRIAL_USD)).resolves.toBe("said");
    await expect(ask(school, 5 * TRIAL_USD)).resolves.toBe("said");
  });

  it("lets only so many calls of the same moment past what a trial has left", async () => {
    goTo("2031-07-10");
    const school = await makeOneSchool({ contract: TRIAL });
    await ask(school, TRIAL_USD - 1);

    const answers = await Promise.all(
      Array.from({ length: 8 }, () => ask(school, 0.25, { forecastUsd: 0.25 })),
    );

    expect(answers.filter(Boolean)).toHaveLength(4);
    await expect(readCost(school)).resolves.toBeCloseTo(TRIAL_USD);
  });

  it("gives all trials together no more than their pot", async () => {
    goTo("2031-09-10");

    for (let count = 0; count < 5; count += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each signs in somebody else.
      await ask(await makeOneSchool({ contract: TRIAL }), TRIAL_USD);
    }

    const last = await makeOneSchool({ contract: TRIAL });

    await expect(ask(last, 0.1)).resolves.toBeNull();

    // It used nothing of its own, so it isn't left without any for the month.
    await expect(readSchoolFacts(last.schoolId)).resolves.toMatchObject({
      aiStop: { until: new Date("2031-09-11T00:00:00Z") },
    });
  });

  it("asks nothing new for a school that paid once and left, and still looks for danger", async () => {
    const school = await makeOneSchool({ contract: CONTRACT });
    await endPlan([school.schoolId], 40);

    await expect(ask(school, 0.1)).resolves.toBeNull();
    await expect(ask(school, 0.1, { isSafety: true })).resolves.toBe("said");

    // Begun while it still paid, and weeks later.

    const startedAt = endOfPlan(41);

    await expect(ask(school, 0.1, { startedAt })).resolves.toBeNull();

    const facts = foundRow([await readSchoolFacts(school.schoolId)].filter((one) => one !== null));

    expect(isAiToolOn(facts, "plansAndTests")).toBe(false);
  });

  it("finishes what was begun on the last day of a trial, that day and no longer", async () => {
    const school = await makeOneSchool({ contract: TRIAL });
    const startedAt = new Date();

    await db
      .update(tables.subscriptions)
      .set({ periodEnd: new Date(startedAt.getTime() + 1000) })
      .where(eq(tables.subscriptions.referenceId, school.schoolId));

    goTo(
      getIsoDay({ now: new Date(startedAt.getTime() + MS_PER_DAY), timeZone: "America/Chicago" }),
    );

    await expect(ask(school, 0.1, { startedAt })).resolves.toBe("said");
    await expect(ask(school, 0.1)).resolves.toBeNull();

    goTo(getIsoDay({ now: new Date(startedAt.getTime() + 3 * MS_PER_DAY), timeZone: "UTC" }));

    await expect(ask(school, 0.1, { startedAt })).resolves.toBeNull();
  });

  it("holds a school with no plan like a trial, in the same pot", async () => {
    goTo("2031-11-10");
    const school = await makeOneSchool({ contract: null });

    await expect(ask(school, TRIAL_USD)).resolves.toBe("said");
    await expect(ask(school, 0.1)).resolves.toBeNull();
    await expect(ask(school, 0.1, { isSafety: true })).resolves.toBe("said");

    await expect(
      db.query.schoolAiDays.findMany({ where: { organizationId: school.schoolId } }),
    ).resolves.toMatchObject([{ payer: "trial" }]);
  });
});
