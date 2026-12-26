import { describe, expect, it } from "vitest";
import { type RequirementFacts, decideReach } from "./applies-to";
import { listSaid } from "./claims";
import { getClock, listGroups } from "./clocks";
import { getNextLawQuestion, listCompanyLaws } from "./company-laws";
import { ACTIVITIES, type Activity } from "./requirement-contract";
import { findLawCard } from "./requirements";
import { listTextsHere } from "./rules";
import { type Extent } from "./where";

function findCard(id: string) {
  const card = findLawCard(id);

  if (!card) {
    throw new Error(`There's no card ${id}`);
  }

  return card;
}

function only(...done: Activity[]): RequirementFacts["does"] {
  return Object.fromEntries(ACTIVITIES.map((activity) => [activity, done.includes(activity)]));
}

/** What the first company we met with each one was told wrong. */
describe("the hardest laws", () => {
  const california = { place: { country: "US", region: "CA" } };
  const york = { place: { country: "US", region: "NY" } };
  const spain = { place: { country: "ES" } };

  it("gives somebody hired for two months in California whichever comes first, 30 days or 100 hours", () => {
    const card = findCard("us-harassment-california");
    const facts = { ...california, counts: { company: 9 } };

    // Nobody but the company knows how many hours they work, so the law's words stand and no day is made up.
    expect(getClock(card, { ...facts, groups: ["short-jobs"] }).dueInDays).toBeNull();
    expect(getClock(card, { ...facts, groups: ["everybody"] }).dueInDays).toBe(181);

    expect(getClock(card, { ...facts, groups: ["everybody", "managers"] })).toMatchObject({
      everyMonths: 24,
      often: "says",
    });
  });

  it("counts a cleaning company’s people who work in New York’s shops, and nobody else", () => {
    const card = findCard("us-shop-violence-new-york");
    const does = only("cleansBuildings", "retail");
    const cleaners = { ...york, counts: { company: 52, shopStaffInState: 12 }, does };

    expect(decideReach(card, cleaners).reaches).toBe("yes");
    expect(getClock(card, cleaners).everyMonths).toBe(24);
    expect(getClock(card, { ...cleaners, counts: { shopStaffInState: 50 } }).everyMonths).toBe(12);
    expect(decideReach(card, { ...cleaners, counts: { shopStaffInState: 9 } }).reaches).toBe("no");

    // Nobody said how many: it may be them, by the sooner of the two dates.
    const unknown = { ...cleaners, counts: { company: 52 } };

    expect(decideReach(card, unknown).reaches).toBe("maybe");
    expect(getClock(card, unknown).everyMonths).toBe(12);
  });

  it("keeps the training of São Paulo’s committee at every size and grade that has one", () => {
    const card = findCard("br-cipa");
    const place = { country: "BR", region: "SP" };

    const ids = (inWorkplace: number, riskGrade: number) =>
      listGroups(card, {
        counts: { company: inWorkplace, inWorkplace },
        is: { hasCipa: false, hasNr5Representative: false },
        place,
        riskGrade,
      }).map(({ id }) => id);

    expect([ids(81, 1), ids(51, 2), ids(20, 3), ids(20, 4)]).toStrictEqual(
      Array.from({ length: 4 }, () => ["members"]),
    );

    expect([ids(80, 1), ids(50, 2), ids(19, 3), ids(19, 4)]).toStrictEqual(
      Array.from({ length: 4 }, () => ["representative"]),
    );
  });

  it("counts the contracts that ended in Spain’s last six months, and asks for them only if there are any", () => {
    const card = findCard("es-lgbti-equality");
    const fifty = { ...spain, counts: { company: 50 } };

    expect(decideReach(card, { ...fifty, is: { endedContracts: false } }).reaches).toBe("no");

    expect(decideReach(card, { ...fifty, is: { endedContracts: true } })).toStrictEqual({
      missing: [{ kind: "count", of: "countedInSpain" }],
      reaches: "maybe",
    });

    expect(
      decideReach(card, {
        ...spain,
        counts: { company: 50, countedInSpain: 51 },
        is: { endedContracts: true },
      }).reaches,
    ).toBe("yes");
  });

  it("repeats Germany’s lesson on chemicals every year and wants it signed, and says so of no other country", () => {
    const card = findCard("eu-chemicals");
    const germany = { place: { country: "DE" } };

    const fields = (facts: RequirementFacts) =>
      listSaid(card.proof.keeps, facts).flatMap((clause) => clause.fields);

    expect(getClock(card, germany)).toMatchObject({ dueInDays: null, everyMonths: 12 });
    expect(fields(germany)).toContain("personSignature");
    expect(getClock(card, spain)).toMatchObject({ everyMonths: null, often: "notRead" });
    expect(fields(spain)).toStrictEqual([]);
  });

  it("finds the four people who clean up blood in a warehouse, without training the other 56", () => {
    const card = findCard("us-blood");
    const warehouse = { ...york, counts: { company: 60 }, does: only("warehouse", "touchesBlood") };

    expect(decideReach(card, warehouse).reaches).toBe("yes");
    expect(listGroups(card, warehouse).some(({ isEveryone }) => isEveryone)).toBe(false);
    expect(decideReach(card, { ...warehouse, does: only("warehouse") }).reaches).toBe("no");
  });

  it("gives people who only leave in a fire no yearly training on extinguishers", () => {
    const facts = { ...york, is: { hasExtinguishers: false } };

    expect(getClock(findCard("us-fire"), facts)).toMatchObject({
      everyMonths: null,
      groupId: "everybody-leaves",
    });
  });

  it("leaves a small place in California out only when all three things are so", () => {
    const card = findCard("us-work-violence-california");
    const small = { ...california, counts: { inWorkplaceAtOnce: 9 }, does: only() };
    const is = { followsSafetyProgram: true, openToPublic: false };

    const told = [
      { ...small, is },
      { ...small, is: { ...is, followsSafetyProgram: false } },
      { ...small, is: { ...is, openToPublic: true } },
      { ...small, counts: { inWorkplaceAtOnce: 10 }, is },
      { ...small, is: { openToPublic: false } },
    ].map((facts) => decideReach(card, facts).reaches);

    expect(told).toStrictEqual(["no", "yes", "yes", "yes", "maybe"]);
  });
});

describe("New York City’s own rules", () => {
  const place = { country: "US", region: "NY" };
  const cafe = { does: only("food"), place };
  const card = findCard("us-food-managers");

  function reach(cities: Record<string, Extent>) {
    return [card, findCard("us-food-other-states")].map(
      (one) => decideReach(one, { ...cafe, place: { ...place, cities } }).reaches,
    );
  }

  it("asks a company in the state whether it works there, and never settles it before", () => {
    expect(decideReach(card, cafe)).toStrictEqual({
      missing: [{ city: "New York", kind: "city" }],
      reaches: "maybe",
    });

    expect(
      decideReach(card, { ...cafe, place: { ...place, cities: { "New York": "none" } } }).reaches,
    ).toBe("no");
  });

  it("opens the city’s own text, and not another state’s", () => {
    const there = { ...cafe, place: { ...place, city: "New York" } };

    expect(listTextsHere(card, there)[0]).toBe("nyc-health-code-81");
  });

  it("opens Northern Ireland’s law in Belfast, and Great Britain’s in Glasgow", () => {
    const safety = findCard("gb-safety-basics");
    const open = (region: string) => listTextsHere(safety, { place: { country: "GB", region } })[0];

    expect(open("NIR")).toBe("safety-northern-ireland");
    expect(open("SCT")).toBe("safety-regulations-1999");
  });

  it("takes the place of what we couldn’t say of the state", () => {
    expect(reach({ "New York": "all" })).toStrictEqual(["yes", "no"]);
    expect(reach({ "New York": "some" })).toStrictEqual(["yes", "yes"]);
    expect(reach({ "New York": "none" })).toStrictEqual(["no", "yes"]);
  });
});

describe("a question somebody can’t answer", () => {
  it("leaves its laws on the list, with what they turn on", () => {
    const facts = { counts: { company: 9 }, place: { country: "US", region: "CA" } };

    const law = listCompanyLaws(facts).find(
      ({ card }) => card.id === "us-work-violence-california",
    );

    expect(law).toMatchObject({ isOrdered: true, isUnsure: true });
    expect(law?.missing).toContainEqual({ fact: "openToPublic", kind: "is" });
  });

  it("asks by itself for what goes with something somebody picked", () => {
    const does = { ...only("cleansBuildings"), buildingWork: undefined, chemicals: undefined };
    const question = getNextLawQuestion({ does, place: { country: "BR", region: "SP" } });

    expect(question).toMatchObject({
      about: "more",
      kind: "does",
      options: expect.arrayContaining(["buildingWork", "chemicals"]),
    });
  });
});
