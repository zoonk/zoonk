import { describe, expect, it } from "vitest";
import { type StoredContract, describeContracts, pickContract } from "./contract";
import { listContractNeeds } from "./contract-needs";

type Row = Partial<Omit<StoredContract, "payments">> & {
  payments?: Partial<StoredContract["payments"][number]>[];
};

/** Everything a row has, so a test says only what it's about. */
function row({ payments = [], ...given }: Row): StoredContract {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What it leaves out, nothing here reads.
  return {
    aiInsideUpTo: null,
    coveredIds: [],
    createdAt: new Date("2027-01-10"),
    endedOn: null,
    endsOn: new Date("2028-01-31"),
    id: "contract",
    payments: payments.map((payment, index) => ({
      amount: 100n,
      id: String(index),
      kind: "agreed",
      paidOn: null,
      ...payment,
    })),
    people: 3000,
    price: 27_000_000n,
    product: "schools",
    replacesIds: [],
    startsOn: new Date("2027-02-01"),
    state: "agreed",
    subscription: { plan: "school" },
    subscriptionId: "a",
    ...given,
  } as StoredContract;
}

function listNeeds(
  rows: StoredContract[],
  { people = null, today }: { people?: number | null; today: string },
) {
  const contracts = describeContracts(rows, {
    now: new Date(`${today}T12:00:00Z`),
    timeZoneOf: () => "UTC",
  });

  return listContractNeeds({ contracts, people, today });
}

describe(listContractNeeds, () => {
  it("says nothing about a contract that's fine", () => {
    expect(listNeeds([row({})], { people: 2941, today: "2027-06-21" })).toStrictEqual([]);
  });

  it("counts a late payment from the oldest nobody made", () => {
    const payments = [
      { dueOn: new Date("2027-04-30"), paidOn: new Date("2027-05-13") },
      { dueOn: new Date("2027-05-31") },
      { dueOn: new Date("2027-06-30") },
    ];

    expect(listNeeds([row({ payments })], { people: 3012, today: "2027-06-21" })).toStrictEqual([
      { days: 21, kind: "late" },
      { kind: "over", people: 12 },
    ]);
  });

  it("warns before an end, unless the next one is agreed", () => {
    const next = row({
      endsOn: new Date("2029-01-31"),
      id: "next",
      startsOn: new Date("2028-02-01"),
      subscriptionId: "b",
    });

    const today = "2027-12-15";

    expect(listNeeds([row({})], { today })).toStrictEqual([{ days: 47, kind: "endsSoon" }]);
    expect(listNeeds([row({}), next], { today })).toStrictEqual([]);

    expect(listNeeds([row({ price: null })], { today: "2028-01-22" })).toStrictEqual([
      { days: 9, kind: "trialEndsSoon" },
    ]);
  });
});

function at(now: string, rows: StoredContract[]) {
  return describeContracts(rows, { now: new Date(now), timeZoneOf: () => "America/Sao_Paulo" });
}

describe(describeContracts, () => {
  const payments = [
    { dueOn: new Date("2027-02-28") },
    { dueOn: new Date("2027-03-31") },
    { dueOn: new Date("2027-04-30") },
  ];

  const next = row({
    id: "next",
    replacesIds: ["a"],
    startsOn: new Date("2027-04-01"),
    subscriptionId: "b",
  });

  it("changes on the first moment of the next one's day, where the customer is", () => {
    const rows = [row({ payments }), next];

    const stagesAt = (now: string) => at(now, rows).map(({ stage }) => stage);

    expect(stagesAt("2027-04-01T02:59:59Z")).toStrictEqual(["active", "upcoming"]);
    expect(stagesAt("2027-04-01T03:00:00Z")).toStrictEqual(["ended", "active"]);
  });

  it("asks only for what the next one leaves, and lets nobody pay an installment before its turn", () => {
    const [first] = at("2027-02-10T12:00:00Z", [row({ payments }), next]);

    expect(first).toMatchObject({
      payments: [
        { id: "0", isLate: false, mayBePaid: true },
        { id: "1", isLate: false, mayBePaid: false },
      ],
      stopsOn: new Date("2027-03-31"),
    });

    const [alone] = at("2027-02-10T12:00:00Z", [
      row({ payments }),
      { ...next, state: "takenBack" },
    ]);

    expect(alone).toMatchObject({ payments: { length: 3 }, stopsOn: new Date("2028-01-31") });
  });

  it("picks the one that runs, then the first to start", () => {
    const rows = at("2027-01-10T12:00:00Z", [next, row({})]);

    expect(pickContract(rows)?.id).toBe("contract");
  });
});
