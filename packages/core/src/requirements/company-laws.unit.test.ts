import { describe, expect, it } from "vitest";
import { type RequirementFacts, decideConditions } from "./applies-to";
import { findLawHere, getNextLawQuestion, isAskedOf, listCompanyLaws } from "./company-laws";
import { getLawQuestionKey } from "./law-question-key";
import { COMPANY_FACTS, KINDS_OF_WORK, type RequirementPlace } from "./requirement-contract";
import { findLawCard, lawCards } from "./requirements";

const NEW_YORK_SHOP: RequirementFacts = {
  company: { farFromHospital: false, handlesHealthRecords: false, hasExtinguishers: true },
  people: { company: 148, region: 148 },
  place: { city: "New York", country: "US", region: "NY" },
  work: ["retail", "forklifts"],
};

function listIds(facts: RequirementFacts, pick: { isOrdered: boolean }) {
  return listCompanyLaws(facts)
    .filter(({ isOrdered }) => isOrdered === pick.isOrdered)
    .map(({ card }) => card.id);
}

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
      "us-fire",
    ]);

    expect(listIds(NEW_YORK_SHOP, { isOrdered: false })).toStrictEqual([
      "us-phishing-cards",
      "us-customer-data",
      "us-ai-at-work",
    ]);
  });

  it("puts what a law orders first, then what it may, and what's only wise last", () => {
    const facts = { place: { country: "US", region: "TX" }, work: ["restaurantOrBar" as const] };
    const laws = listCompanyLaws({ ...facts, company: { hasExtinguishers: true } });

    const told = laws.map(({ isOrdered, isUnsure }) => {
      const ordered = isUnsure ? "maybe" : "yes";
      return isOrdered ? ordered : "wise";
    });

    expect([...new Set(told)]).toStrictEqual(["yes", "maybe", "wise"]);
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

function listWorkAsked(region: string) {
  const question = getNextLawQuestion({ place: { country: "US", region } });
  return question?.kind === "work" ? question.options : [];
}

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
    expect(listWorkAsked("TX")).toContain("forklifts");
    expect(listWorkAsked("TX")).not.toContain("office");
    expect(listWorkAsked("ME")).toContain("office");
  });

  it("has nothing left to ask once every answer is in", () => {
    expect(getNextLawQuestion(NEW_YORK_SHOP)).toBeNull();
  });
});

/** Every state, nation, country and city a card names, and one of each kind that no card does. */
const EVERY_PLACE: readonly RequirementPlace[] = [
  ...lawCards.flatMap(({ places }) => places.filter(({ country }) => country !== "EU")),
  ..."AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK CA AR"
    .split(" ")
    .map((country) => ({ country })),
  { country: "US", region: "CA" },
  { country: "GB", region: "NIR" },
  { city: "New York", country: "US", region: "NY" },
  { city: "Albany", country: "US", region: "NY" },
  { city: "Chicago", country: "US", region: "IL" },
];

const PLACES = EVERY_PLACE.filter(
  ({ country, region }) => region !== undefined || (country !== "US" && country !== "GB"),
);

/** From one person to a big one, that said yes to everything, no to everything, or nothing. */
const COMPANIES: readonly Omit<RequirementFacts, "place">[] = [1, 8, 49, 60, 300].flatMap(
  (company) => [
    { people: { company } },
    ...[true, false].map((is) => ({
      company: Object.fromEntries(COMPANY_FACTS.map((fact) => [fact, is])),
      people: { company, region: company, workplace: company },
      riskGrade: 3,
      work: is ? [...KINDS_OF_WORK] : [],
    })),
  ],
);

function pickHere(cardId: string, place: RequirementPlace) {
  const card = findLawCard(cardId);
  const here = card && findLawHere(card, place);
  return here?.kind === "here" ? here.card.id : (here?.kind ?? null);
}

describe(findLawHere, () => {
  it("is the same course for a subject and a place, whichever was picked before", () => {
    const wrong = PLACES.flatMap((place) =>
      [...Map.groupBy(lawCards, ({ subject }) => subject)].flatMap(([subject, cards]) => {
        const picks = new Set(cards.map(({ id }) => pickHere(id, place)));
        return picks.size === 1 ? [] : [{ picks: [...picks], place, subject }];
      }),
    );

    expect(wrong).toStrictEqual([]);
  });

  it("is the one a law asks of the company, of any size and with anything it has", () => {
    const wrong = PLACES.flatMap((place) =>
      COMPANIES.flatMap((company) => {
        const asked = lawCards.filter((card) => isAskedOf(card, { ...company, place }));

        return lawCards.flatMap(({ id, subject }) =>
          asked
            .filter((card) => card.subject === subject && card.id !== pickHere(id, place))
            .map((card) => ({ asked: card.id, id, place })),
        );
      }),
    );

    expect(wrong).toStrictEqual([]);
  });

  it("never settles on one while the company’s state could change it", () => {
    for (const country of ["US", "GB"]) {
      const regions = PLACES.filter((place) => place.country === country);

      for (const { id } of lawCards) {
        const picks = new Set(regions.map((place) => pickHere(id, place)));
        const before = pickHere(id, { country });

        expect(before === "askRegion" || picks.size === 1, `${id} in ${country}`).toBe(true);
      }
    }
  });

  it.each([
    ["NY", "us-harassment-new-york"],
    ["IL", "us-harassment-illinois"],
    ["CT", "us-harassment-connecticut-delaware-maine"],
    ["DE", "us-harassment-connecticut-delaware-maine"],
    ["ME", "us-harassment-connecticut-delaware-maine"],
    ["TX", "us-harassment-other-states"],
    ["CA", "us-harassment-california"],
  ])("harassment in %s is %s", (region, course) => {
    expect(pickHere("us-harassment-other-states", { country: "US", region })).toBe(course);
  });

  it("follows a subject to what a place’s own law calls it", () => {
    expect(pickHere("us-harassment-new-york", { country: "ES" })).toBe("es-sexual-violence");
    expect(pickHere("br-harassment", { country: "DE" })).toBe("de-equal-treatment");
    expect(pickHere("es-sexual-violence", { country: "BR" })).toBe("br-harassment");
  });
});

/** What each one is told: `yes` that a law asks for it, `maybe`, or `no`. */
function hear(cardId: string, facts: RequirementFacts): "maybe" | "no" | "yes" {
  const law = listCompanyLaws(facts).find(({ card }) => card.id === cardId);

  if (law?.isUnsure) {
    return "maybe";
  }

  return law?.isOrdered ? "yes" : "no";
}

describe("a law we have no course for", () => {
  const spain = { place: { country: "ES" } };
  const california = { place: { country: "US", region: "CA" } };
  const texas = { place: { country: "US", region: "TX" } };

  it.each<[string, string, RequirementFacts, string]>([
    ["a tapas bar: food", "eu-food", { ...spain, work: ["restaurantOrBar"] }, "yes"],
    ["a tapas bar: safety", "eu-job-safety", { ...spain, work: ["restaurantOrBar"] }, "yes"],
    ["an office, with a course of ours", "eu-job-safety", { ...spain, work: ["office"] }, "no"],
    ["a school that does nothing we name", "eu-job-safety", { ...spain, work: [] }, "yes"],
    [
      "22 people in California",
      "us-harassment-california",
      { ...california, people: { company: 22 } },
      "yes",
    ],
    [
      "4 people in California",
      "us-harassment-california",
      { ...california, people: { company: 4 } },
      "no",
    ],
    ["a cafe in California", "us-food-handlers", { ...california, work: ["foodService"] }, "yes"],
    // We haven't read Texas's own rules, so nobody there is told that one asks, nor that none does.
    ["a cafe in Texas", "us-food-other-states", { ...texas, work: ["foodService"] }, "maybe"],
    ["an office in Texas", "us-food-other-states", { ...texas, work: ["office"] }, "no"],
    [
      "a bar in São Paulo",
      "br-women-at-risk",
      { place: { country: "BR", region: "SP" }, work: ["restaurantOrBar"] },
      "yes",
    ],
  ])("is said as it is to %s", (_, cardId, facts, told) => {
    expect(hear(cardId, facts)).toBe(told);
  });

  it("is never counted as asked while its text is an open question", () => {
    const card = findLawCard("us-food-other-states");

    expect(card && isAskedOf(card, { ...texas, work: ["foodService"] })).toBe(false);
  });
});

describe("a company that never said its state", () => {
  it("is asked for it first, and hears of each law it may have until then", () => {
    const facts = { people: { company: 40 }, place: { country: "US" } };
    const harassment = listCompanyLaws(facts).filter(({ card }) => card.subject === "harassment");

    expect(getNextLawQuestion(facts)).toStrictEqual({ country: "US", kind: "region" });
    expect(harassment).toHaveLength(5);
    expect(harassment.every(({ isUnsure }) => isUnsure)).toBe(true);
    expect(getNextLawQuestion({ place: { country: "BR" } })?.kind).toBe("work");
  });
});
