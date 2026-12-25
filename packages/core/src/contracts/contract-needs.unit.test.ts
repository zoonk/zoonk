import { describe, expect, it } from "vitest";
import {
  type StoredContract,
  getContractStage,
  listContractNeeds,
  pickContract,
} from "./contract-needs";

function contract(input: Partial<StoredContract>): StoredContract {
  return {
    coveredIds: [],
    createdAt: new Date("2027-01-10"),
    endedWhy: null,
    endsOn: new Date("2028-01-31"),
    id: "contract",
    payments: [],
    people: 3000,
    price: 27_000_000n,
    startsOn: new Date("2027-02-01"),
    state: "agreed",
    subscriptionId: "a",
    ...input,
  };
}

describe(listContractNeeds, () => {
  it("says nothing about a contract that's fine", () => {
    expect(
      listContractNeeds({ contracts: [contract({})], people: 2941, today: "2027-06-21" }),
    ).toStrictEqual([]);
  });

  it("counts a late payment from the oldest nobody made", () => {
    const payments = [
      { amount: 100n, dueOn: new Date("2027-04-30"), paidOn: new Date("2027-05-13") },
      { amount: 100n, dueOn: new Date("2027-05-31"), paidOn: null },
      { amount: 100n, dueOn: new Date("2027-06-30"), paidOn: null },
    ];

    expect(
      listContractNeeds({ contracts: [contract({ payments })], people: 3012, today: "2027-06-21" }),
    ).toStrictEqual([
      { days: 21, kind: "late" },
      { kind: "over", people: 12 },
    ]);
  });

  it("warns before an end, unless the next one is agreed", () => {
    const next = contract({ endsOn: new Date("2029-01-31"), startsOn: new Date("2028-02-01") });
    const about = { people: null, today: "2027-12-15" };

    expect(listContractNeeds({ contracts: [contract({})], ...about })).toStrictEqual([
      { days: 47, kind: "endsSoon" },
    ]);

    expect(listContractNeeds({ contracts: [contract({}), next], ...about })).toStrictEqual([]);

    expect(
      listContractNeeds({
        contracts: [contract({ price: null })],
        people: null,
        today: "2028-01-22",
      }),
    ).toStrictEqual([{ days: 9, kind: "trialEndsSoon" }]);
  });

  it("leaves out one that was replaced before it started", () => {
    const replaced = contract({ endsOn: new Date("2028-06-30"), startsOn: new Date("2028-07-01") });

    expect(getContractStage(replaced, "2028-07-10")).toBe("neverStarted");

    expect(pickContract([replaced, contract({})], "2027-06-21")).toMatchObject({
      endsOn: new Date("2028-01-31"),
    });
  });
});
