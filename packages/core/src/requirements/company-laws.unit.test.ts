import { describe, expect, it } from "vitest";
import { type RequirementFacts, decideConditions } from "./applies-to";
import { getNextLawQuestion, listCompanyLaws } from "./company-laws";
import { getLawQuestionKey } from "./law-question-key";

const NEW_YORK_SHOP: RequirementFacts = {
  company: { handlesHealthRecords: false },
  people: { company: 148, region: 148 },
  place: { city: "New York", country: "US", region: "NY" },
  work: ["retail", "forklifts"],
};

function listIds(facts: RequirementFacts, pick: { isOrdered: boolean }) {
  return listCompanyLaws(facts)
    .filter(({ isOrdered }) => isOrdered === pick.isOrdered)
    .map(({ card }) => card.id);
}

/** Every question a company gets when it answers with what `answer` knows and skips the rest. */
function listQuestions(
  facts: RequirementFacts,
  answer: (key: string) => Partial<RequirementFacts> | null,
  skipped: readonly string[] = [],
): string[] {
  const question = getNextLawQuestion(facts, new Set(skipped));

  if (!question) {
    return [];
  }

  const key = getLawQuestionKey(question);
  const learned = answer(key);

  return [
    key,
    ...(learned
      ? listQuestions(
          {
            ...facts,
            ...learned,
            company: { ...facts.company, ...learned.company },
            people: { ...facts.people, ...learned.people },
          },
          answer,
          skipped,
        )
      : listQuestions(facts, answer, [...skipped, key])),
  ];
}

function idsIn(country: string): string[] {
  return listCompanyLaws({ place: { country } }).map(({ card }) => card.id);
}

describe(listCompanyLaws, () => {
  it("leaves out a member state the European law doesn’t bind", () => {
    expect(idsIn("SE")).toContain("eu-corruption");
    expect(idsIn("DK")).not.toContain("eu-corruption");
    expect(idsIn("DK")).toContain("eu-personal-data");
  });

  it("lists what New York and the country ask of its shops first, and what helps apart", () => {
    expect(listIds(NEW_YORK_SHOP, { isOrdered: true })).toStrictEqual([
      "us-harassment-new-york",
      "us-shop-violence-new-york",
      "us-forklifts",
    ]);

    expect(listIds(NEW_YORK_SHOP, { isOrdered: false })).toStrictEqual([
      "us-phishing-cards",
      "us-customer-data",
      "us-ai-at-work",
    ]);
  });

  it("counts as ordered what a law orders only for some companies", () => {
    const portugal = { people: { company: 60 }, place: { country: "PT" }, work: [] };

    expect(listIds(portugal, { isOrdered: true })).toContain("eu-corruption");

    expect(listIds({ ...portugal, people: { company: 40 } }, { isOrdered: false })).toContain(
      "eu-corruption",
    );
  });

  it("keeps a law on the list as unsure while the company doesn’t know", () => {
    const laws = listCompanyLaws({
      people: { company: 212 },
      place: { country: "BR" },
      work: ["machines"],
    });

    expect(laws.find(({ card }) => card.id === "br-harassment")?.isUnsure).toBe(true);
    expect(laws.find(({ card }) => card.id === "br-machines")?.isUnsure).toBe(false);
    expect(laws.some(({ card }) => card.id === "br-call-center")).toBe(false);
  });
});

/** What Spain asks of a company of this size, and whether it's asked how big it is. */
function askInSpain(people: RequirementFacts["people"]) {
  const facts = { people, place: { country: "ES" }, work: [] };
  const law = listCompanyLaws(facts).find(({ card }) => card.id === "es-lgbti-equality");

  return {
    isAsked: listQuestions(facts, () => null).includes("people:company"),
    law: law && (law.isUnsure ? "unsure" : "sure"),
  };
}

describe("a size nobody typed", () => {
  it("is at least how many are there, and asked while more of them would change the list", () => {
    expect(askInSpain({ atLeast: 5 })).toStrictEqual({ isAsked: true, law: "unsure" });
    expect(askInSpain({ atLeast: 51 })).toStrictEqual({ isAsked: false, law: "sure" });
    expect(askInSpain({ company: 5 })).toStrictEqual({ isAsked: false, law: undefined });
  });

  it("goes past where something stops, and is never known to be under it", () => {
    const small = [{ people: { at: "company" as const, max: 14 } }];

    const reach = (atLeast: number) =>
      decideConditions(small, { people: { atLeast }, place: { country: "US" } }).reaches;

    expect([5, 14, 15].map((atLeast) => reach(atLeast))).toStrictEqual(["maybe", "maybe", "no"]);
  });
});

describe(getNextLawQuestion, () => {
  it("asks a small Brazilian company nothing about sizes it can’t reach", () => {
    const facts = { people: { company: 8 }, place: { country: "BR" } };

    expect(
      listQuestions(facts, (key) => {
        if (key === "work") {
          return { work: ["healthCare"] };
        }

        return key === "company:hasCipa" ? { company: { hasCipa: false } } : null;
      }),
    ).toStrictEqual(["work", "company:hasCipa", "company:hasNr5Representative", "riskGrade"]);
  });

  it("offers only the kinds of work a law of that place names", () => {
    expect(getNextLawQuestion({ place: { country: "US", region: "TX" } })).toStrictEqual({
      kind: "work",
      options: ["consumerFinance", "healthCare", "forklifts"],
    });
  });

  it("has nothing left to ask once every answer is in", () => {
    expect(getNextLawQuestion(NEW_YORK_SHOP)).toBeNull();
  });
});
