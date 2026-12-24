import { describe, expect, it } from "vitest";
import { type RequirementFacts } from "./applies-to";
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
