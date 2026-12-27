import { db, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { readSchoolFacts } from "../access/school-facts";
import { tellCostlySchools } from "./ai-month";
import { getPaidUsd } from "./paid-usd";

vi.mock("@zoonk/mailer", () => ({ sendEmail: vi.fn() }));

const YEAR = { endsOn: new Date("2026-12-31"), startsOn: new Date("2026-01-01") };

const CONTRACT = {
  ...YEAR,
  currency: "USD",
  people: 200,
  price: 120_000n,
  priceUnit: "everyone",
} as const;

const PRICES = {
  cop: { currency: "cop", school: 100_000, schoolAndLessons: 685_400 },
  usd: { currency: "usd", school: 100, schoolAndLessons: 300 },
};

const byContract = (contract: Partial<Parameters<typeof getPaidUsd>[0]["plan"]["contract"]>) =>
  getPaidUsd({
    place: "US-TX",
    plan: {
      contract: { ...CONTRACT, ...contract },
      plan: "school",
      provider: "zoonk",
      seats: null,
    },
    prices: null,
  });

describe("what a school pays in a month", () => {
  it("reads a contract by its months, and one by person by its people", () => {
    expect(byContract({})).toBe(100);
    expect(byContract({ price: 150n, priceUnit: "personMonth" })).toBe(300);
    expect(byContract({ price: null })).toBeNull();
    // Yen have no cents.
    expect(byContract({ currency: "JPY", price: 194_400n })).toBeCloseTo(100);
  });

  it("reads a card's by the students it paid for, in its country's money", () => {
    const card = { contract: null, plan: "schoolAndLessons", provider: "stripe" } as const;

    const pays = (place: string, seats: number) =>
      getPaidUsd({ place, plan: { ...card, seats }, prices: PRICES });

    expect(pays("US-TX", 100)).toBe(300);
    // 6,854 pesos a student.
    expect(pays("CO", 100)).toBeCloseTo(200);
    expect(pays("US-TX", 0)).toBeNull();
  });
});

describe(tellCostlySchools, () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockReset().mockResolvedValue({ data: new Response(), error: null });
  });

  it("emails our team once a month of each school past its share", async () => {
    const pays = {
      amount: 120_000,
      currency: "USD",
      payEveryMonths: null,
      payHow: "check",
    } as const;

    const contract = {
      endsOn: "2033-12-31",
      people: 200,
      plan: "school",
      price: { ...pays, unit: "everyone" },
      startsOn: "2033-01-01",
    } as const;

    const spend = async (name: string, costUsd: number) => {
      vi.setSystemTime(new Date("2033-03-15T12:00:00Z"));
      const { schoolId } = await makeOneSchool({ contract, name });
      const facts = await readSchoolFacts(schoolId);

      await db
        .insert(tables.schoolAiDays)
        .values({
          costUsd,
          day: new Date("2033-03-31"),
          organizationId: schoolId,
          payer: "contract",
          planId: facts?.plan.subscriptionId ?? "",
        });
    };

    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      await spend("Costly School", 20.5);
      await spend("Usual School", 19.5);

      // Just after midnight on the 1st, it's the month that ended.
      vi.setSystemTime(new Date("2033-04-01T03:00:00Z"));
      await tellCostlySchools(new Date());
      await tellCostlySchools(new Date());
    } finally {
      vi.useRealTimers();
    }

    expect(vi.mocked(sendEmail).mock.calls.map(([{ subject }]) => subject)).toStrictEqual([
      "Schools: AI for Costly School cost $20.50 of the $100.00 it pays",
    ]);
  });
});
