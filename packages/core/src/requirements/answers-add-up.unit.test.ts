import { describe, expect, it } from "vitest";
import { z } from "zod";
import { getAmount } from "./amounts";
import { type RequirementFacts, decideReach } from "./applies-to";
import { getClock } from "./clocks";
import { getNextLawQuestion, listCompanyLaws } from "./company-laws";
import { getLawQuestionKey } from "./law-question-key";
import {
  ACTIVITIES,
  type CompanyFact,
  type RequirementCondition,
  type RequirementPlace,
} from "./requirement-contract";
import { conditionSchema } from "./requirement-schema";
import { lawCards } from "./requirements";

function lawOf(id: string, facts: RequirementFacts) {
  return listCompanyLaws(facts).find(({ card }) => card.id === id);
}

function reachOf(id: string, facts: RequirementFacts) {
  const card = lawCards.find((one) => one.id === id);
  return card && decideReach(card, facts).reaches;
}

describe("a company with several workplaces", () => {
  const california = { counts: { company: 80 }, place: { country: "US", region: "CA" } };
  const does = { healthCare: true, retail: true };

  it("keeps the general law for its shop when another of its workplaces is a hospital", () => {
    const both = {
      ...california,
      does,
      is: { hospitalOrHomeCare: "some" as const, openToPublic: true },
    };

    expect(reachOf("us-health-violence-california", both)).toBe("yes");
    expect(reachOf("us-work-violence-california", both)).toBe("yes");

    const onlyHospitals = { ...both, is: { ...both.is, hospitalOrHomeCare: true } };

    expect(reachOf("us-health-violence-california", onlyHospitals)).toBe("yes");
    expect(reachOf("us-work-violence-california", onlyHospitals)).toBe("no");
  });

  it("wants somebody who knows first aid while one of them has no help close by", () => {
    const answers = [true, "some" as const, false];

    const reached = answers.map((helpNearby) =>
      reachOf("us-first-aid", { ...california, is: { helpNearby } }),
    );

    expect(reached).toStrictEqual(["no", "yes", "yes"]);
  });

  it("is asked for New York City when its own city is Albany", () => {
    const facts = {
      does: Object.fromEntries(ACTIVITIES.map((activity) => [activity, activity === "food"])),
      place: { city: "Albany", country: "US", region: "NY" },
    };

    expect(getNextLawQuestion(facts)).toStrictEqual({ city: "New York", kind: "city" });
    expect(lawOf("us-food-managers", facts)?.isUnsure).toBe(true);
  });
});

describe("a skipped question", () => {
  it.each([
    ["California’s privacy law", "coveredByCcpa", { country: "US", region: "CA" }],
    [
      "the data of people in Massachusetts",
      "keepsMassachusettsData",
      { country: "US", region: "TX" },
    ],
  ] as const)(
    "on %s keeps its course as a maybe, and never only as good advice",
    (_, fact, place) => {
      expect(lawOf("us-customer-data", { place })).toMatchObject({
        isOrdered: true,
        isUnsure: true,
      });

      expect(lawOf("us-customer-data", { place })?.missing).toContainEqual({ fact, kind: "is" });
    },
  );

  it("puts first the people a law orders it for", () => {
    const facts = {
      is: { coveredByCcpa: true, keepsMassachusettsData: false },
      place: { country: "US", region: "CA" },
    };

    const card = lawOf("us-customer-data", { ...facts, does: { consumerFinance: false } })?.card;

    expect(card && getClock(card, { ...facts, does: { consumerFinance: false } }).groupId).toBe(
      "request-handlers",
    );
  });
});

const NOT_ON_SCREEN = new Set(["changes", "check"]);

/** Every condition of a card that decides something a company sees of it. */
function listConditions(value: unknown): RequirementCondition[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }

  return Object.entries(value).flatMap(([key, child]: [string, unknown]) => {
    if (key === "for" || key === "reaches") {
      return z.array(conditionSchema).parse(Array.isArray(child) ? child : [child]);
    }

    return NOT_ON_SCREEN.has(key) ? [] : listConditions(child);
  });
}

/** What a company is asked that answers everything one way. */
function walk(
  place: RequirementPlace,
  { count, does, isTrue }: { count: number; does: boolean; isTrue: (fact: CompanyFact) => boolean },
) {
  const next = (facts: RequirementFacts, asked: readonly string[]): readonly string[] => {
    const question = getNextLawQuestion(facts);

    if (!question) {
      return asked;
    }

    if (question.kind === "does") {
      const said = Object.fromEntries(question.options.map((activity) => [activity, does]));
      const keys = question.options.map((activity) => `does:${activity}`);
      return next({ ...facts, does: { ...facts.does, ...said } }, [...asked, ...keys]);
    }

    const told = {
      ...facts,
      counts: { ...facts.counts, ...(question.kind === "count" && { [question.of]: count }) },
      is: {
        ...facts.is,
        ...(question.kind === "is" && { [question.fact]: isTrue(question.fact) }),
      },
      place: {
        ...facts.place,
        ...(question.kind === "city" && {
          cities: { ...facts.place.cities, [question.city]: "some" as const },
        }),
        ...(question.kind === "region" && { region: "none" }),
      },
      ...(question.kind === "riskGrade" && { riskGrade: 2 }),
    };

    return next(told, [...asked, getLawQuestionKey(question)]);
  };

  return next({ place }, []);
}

const EVERY_WAY = [true, false].flatMap((does) =>
  [() => true, () => false, (fact: CompanyFact) => fact !== "openToPublic"].flatMap((isTrue) =>
    [3, 12, 60, 5000].map((count) => ({ count, does, isTrue })),
  ),
);

describe(getNextLawQuestion, () => {
  const uses = lawCards.map((card) => ({
    conditions: listConditions(card),
    id: card.id,
    places: card.places,
  }));

  const everywhere = new Map(
    uses
      .flatMap(({ conditions, places }) => [
        ...places,
        ...conditions.flatMap((one) => one.places ?? []),
      ])
      .map(({ city: _city, country, region }) => ({
        country: country === "EU" ? "SE" : country,
        ...(region && { region }),
      }))
      .map((place) => [`${place.country} ${place.region}`, place]),
  );

  const asked = new Set(
    [...everywhere.values()].flatMap((place) => EVERY_WAY.flatMap((way) => walk(place, way))),
  );

  it("asks for every fact any card uses, so none decides unseen", () => {
    const never = uses.flatMap(({ conditions, id }) =>
      conditions
        .flatMap(({ count, does = [], is = {}, riskGrade }) => [
          ...does.map((activity) => `does:${activity}`),
          ...Object.keys(is).map((fact) => `is:${fact}`),
          ...(count ? [`count:${count.of}`] : []),
          ...(riskGrade ? ["riskGrade"] : []),
        ])
        .filter((key) => !asked.has(key))
        .map((key) => `${id} ${key}`),
    );

    expect([...new Set(never)]).toStrictEqual([]);
  });
});

describe(getAmount, () => {
  it("is the one that holds that day", () => {
    const days = ["2026-12-31", "2027-01-01"];

    expect(days.map((day) => getAmount("coveredByCcpa", day))).toStrictEqual([
      26_625_000, 28_488_750,
    ]);
  });
});
