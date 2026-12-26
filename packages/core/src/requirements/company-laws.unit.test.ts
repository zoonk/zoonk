import { describe, expect, it } from "vitest";
import { type RequirementFacts, decideConditions, decideReach } from "./applies-to";
import { findLawHere, getNextLawQuestion, isAskedOf, listCompanyLaws } from "./company-laws";
import { getLawQuestionKey } from "./law-question-key";
import {
  ACTIVITIES,
  type Activity,
  COMPANY_FACTS,
  COUNTS,
  type RequirementPlace,
  isWorkplace,
} from "./requirement-contract";
import { findLawCard, lawCards } from "./requirements";

const NOTHING = Object.fromEntries(ACTIVITIES.map((activity) => [activity, false]));

/** Said yes to these, and no to the rest. */
function only(...done: Activity[]): RequirementFacts["does"] {
  return { ...NOTHING, ...Object.fromEntries(done.map((activity) => [activity, true])) };
}

const NEW_YORK_SHOP: RequirementFacts = {
  counts: { company: 148, shopStaffInState: 148 },
  does: { ...NOTHING, forklifts: true, retail: true },
  is: {
    coveredByCcpa: false,
    handlesHealthRecords: false,
    hasExtinguishers: true,
    hasSafetyCommittee: false,
    helpNearby: true,
    keepsMassachusettsData: false,
    takesCards: true,
  },
  place: { city: "New York", country: "US", region: "NY" },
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

  const key = question.kind === "does" ? question.about : getLawQuestionKey(question);
  const learned = answer(key);

  return [
    key,
    ...(learned
      ? listQuestions(
          {
            ...facts,
            ...learned,
            counts: { ...facts.counts, ...learned.counts },
            does: { ...facts.does, ...learned.does },
            is: { ...facts.is, ...learned.is },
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
    const facts = { does: only("restaurantOrBar"), place: { country: "US", region: "TX" } };
    const laws = listCompanyLaws({ ...facts, is: { hasExtinguishers: true } });

    const told = laws.map(({ isOrdered, isUnsure }) => {
      const ordered = isUnsure ? "maybe" : "yes";
      return isOrdered ? ordered : "wise";
    });

    expect([...new Set(told)]).toStrictEqual(["yes", "maybe", "wise"]);
  });

  it("counts as ordered what a law orders only for some companies", () => {
    const portugal = { counts: { company: 60 }, does: only(), place: { country: "PT" } };

    expect(listIds(portugal, { isOrdered: true })).toContain("eu-corruption");

    expect(listIds({ ...portugal, counts: { company: 40 } }, { isOrdered: false })).toContain(
      "eu-corruption",
    );
  });

  it("keeps a law on the list as unsure while the company doesn’t know", () => {
    const laws = listCompanyLaws({
      counts: { company: 212 },
      does: only("machines"),
      place: { country: "BR" },
    });

    expect(laws.find(({ card }) => card.id === "br-harassment")?.isUnsure).toBe(true);
    expect(laws.find(({ card }) => card.id === "br-machines")?.isUnsure).toBe(false);
    expect(laws.some(({ card }) => card.id === "br-call-center")).toBe(false);
  });
});

function askInSpain(counts: RequirementFacts["counts"]) {
  const facts = { counts, does: only(), is: { endedContracts: false }, place: { country: "ES" } };
  const law = listCompanyLaws(facts).find(({ card }) => card.id === "es-lgbti-equality");

  return {
    isAsked: listQuestions(facts, () => null).includes("count:company"),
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
    const small = [{ count: { max: 14, of: "company" as const } }];

    const reach = (atLeast: number) =>
      decideConditions(small, { counts: { atLeast }, place: { country: "US" } }).reaches;

    expect([5, 14, 15].map((atLeast) => reach(atLeast))).toStrictEqual(["maybe", "maybe", "no"]);
  });
});

function listAsked(region: string, does?: RequirementFacts["does"]) {
  const question = getNextLawQuestion({ does, place: { country: "US", region } });
  return question?.kind === "does" ? question.options : [];
}

describe(getNextLawQuestion, () => {
  it("asks a small Brazilian company nothing about sizes it can’t reach", () => {
    const facts = { counts: { company: 8 }, place: { country: "BR", region: "MG" } };

    expect(
      listQuestions(facts, (key) => {
        if (key === "workplaces" || key === "tasks") {
          return { does: only("healthCare") };
        }

        return key === "is:hasCipa" ? { is: { hasCipa: false } } : null;
      }),
    ).toStrictEqual(["workplaces", "is:hasCipa", "is:usesXrays", "riskGrade"]);
  });

  const BRAZIL = { country: "BR", region: "SP" };

  it.each<[string, string, RequirementFacts, boolean]>([
    ["a restaurant, food", "br-food", { does: only("restaurantOrBar"), place: BRAZIL }, true],
    [
      "a bakery with a few cylinders of gas, fuel",
      "br-fuel",
      { does: only("fuel"), is: { keepsMuchFuel: false }, place: BRAZIL },
      false,
    ],
    [
      "a gas station, fuel",
      "br-fuel",
      { does: only("fuel"), is: { keepsMuchFuel: true }, place: BRAZIL },
      true,
    ],
    [
      "cleaners at many clients’, harassment",
      "br-harassment",
      {
        counts: { company: 40, inState: 40, inWorkplace: 6 },
        does: only("cleansBuildings"),
        is: { hasCipa: false },
        place: BRAZIL,
        riskGrade: 3,
      },
      true,
    ],
    [
      "an office of the same size with 6 in each place, harassment",
      "br-harassment",
      {
        counts: { company: 40, inState: 40, inWorkplace: 6 },
        does: only("office"),
        is: { hasCipa: false },
        place: BRAZIL,
        riskGrade: 3,
      },
      false,
    ],
  ])("counts in Brazil whom each law does: %s", (_, id, facts, reached) => {
    const card = findLawCard(id);

    expect(card && decideReach(card, facts).reaches === "yes").toBe(reached);
  });

  it("offers only the kinds of work a law of that place names", () => {
    expect(listAsked("TX")).toContain("healthCare");
    expect(listAsked("TX")).not.toContain("office");
    expect(listAsked("ME")).not.toContain("alcohol");

    const elsewhere = Object.fromEntries(
      ACTIVITIES.filter((activity) => isWorkplace(activity)).map((place) => [place, false]),
    );

    expect(listAsked("TX", elsewhere)).toContain("forklifts");
    expect(listAsked("TX", elsewhere)).not.toContain("longScreenDays");
    expect(listAsked("ME", elsewhere)).toContain("longScreenDays");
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
    { counts: { company } },
    ...[true, false].map((is) => ({
      counts: Object.fromEntries(COUNTS.map((count) => [count, company])),
      does: Object.fromEntries(ACTIVITIES.map((activity) => [activity, is])),
      is: Object.fromEntries(COMPANY_FACTS.map((fact) => [fact, is])),
      riskGrade: 3,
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
  const cooks = { isGroceryStore: false, sellsOnlyPackagedFood: false };
  const ohio = { place: { country: "US", region: "OH" } };
  const leeds = { place: { country: "GB", region: "ENG" } };
  const belfast = { place: { country: "GB", region: "NIR" } };

  it.each<[string, string, RequirementFacts, string]>([
    ["a tapas bar: food", "eu-food", { ...spain, does: only("restaurantOrBar") }, "yes"],
    ["a tapas bar: safety", "eu-job-safety", { ...spain, does: only("restaurantOrBar") }, "yes"],
    ["an office, with a course of ours", "eu-job-safety", { ...spain, does: only("office") }, "no"],
    ["a school that does nothing we name", "eu-job-safety", { ...spain, does: only() }, "yes"],
    [
      "22 people in California",
      "us-harassment-california",
      { ...california, counts: { company: 22 } },
      "yes",
    ],
    [
      "4 people in California, who may use contractors",
      "us-harassment-california",
      { ...california, counts: { company: 4 } },
      "maybe",
    ],
    [
      "4 people in California, contractors too",
      "us-harassment-california",
      { ...california, counts: { company: 4, countedInCalifornia: 4 } },
      "no",
    ],
    [
      "a cafe in California",
      "us-food-handlers",
      { ...california, does: only("food"), is: cooks },
      "yes",
    ],
    ["a cafe in Texas", "us-food-handlers", { ...texas, does: only("food"), is: cooks }, "yes"],
    [
      "a gas station in Texas with only packaged food",
      "us-food-handlers",
      { ...texas, does: only("food"), is: { sellsOnlyPackagedFood: true } },
      "no",
    ],
    // We haven't read Ohio's own rules, so nobody there is told that one asks, nor that none does.
    ["a cafe in Ohio", "us-food-other-states", { ...ohio, does: only("food") }, "maybe"],
    ["an office in Ohio", "us-food-other-states", { ...ohio, does: only("office") }, "no"],
    [
      "a bar in São Paulo",
      "br-women-at-risk",
      { does: only("restaurantOrBar"), place: { country: "BR", region: "SP" } },
      "yes",
    ],
    [
      "whoever dresses and moves people in Leeds",
      "gb-lifting",
      { ...leeds, does: only("careForPeople") },
      "yes",
    ],
    [
      "a care home registered with the CQC",
      "gb-care-work",
      { ...leeds, does: only("healthCare"), is: { registeredWithCqc: true } },
      "yes",
    ],
    [
      "a care home that isn’t sure it’s registered",
      "gb-care-work",
      { ...leeds, does: only("healthCare") },
      "maybe",
    ],
    ["a shop with a stepladder", "gb-heights", { ...leeds, does: only("couldFall") }, "yes"],
    [
      "a caretaker who drills old walls",
      "gb-asbestos",
      { ...leeds, does: only("oldBuildings") },
      "yes",
    ],
    [
      "a reception desk in Belfast",
      "gb-screens-northern-ireland",
      { ...belfast, does: only("dailyScreens") },
      "yes",
    ],
    [
      "a pub in Glasgow: two hours on alcohol",
      "gb-alcohol-scotland",
      { does: only("alcohol"), place: { country: "GB", region: "SCT" } },
      "yes",
    ],
  ])("is said as it is to %s", (_, cardId, facts, told) => {
    expect(hear(cardId, facts)).toBe(told);
  });

  it("is never counted as asked while its text is an open question", () => {
    const card = findLawCard("us-food-other-states");

    expect(card && isAskedOf(card, { ...ohio, does: only("food") })).toBe(false);
  });
});

describe("a company that never said its state", () => {
  it("is asked for it first, and hears of each law it may have until then", () => {
    const facts = { counts: { company: 40 }, place: { country: "US" } };
    const harassment = listCompanyLaws(facts).filter(({ card }) => card.subject === "harassment");

    expect(getNextLawQuestion(facts)).toStrictEqual({ country: "US", kind: "region" });
    expect(harassment).toHaveLength(5);
    expect(harassment.every(({ isUnsure }) => isUnsure)).toBe(true);
    expect(getNextLawQuestion({ place: { country: "GB", region: "ENG" } })?.kind).toBe("does");
  });
});
