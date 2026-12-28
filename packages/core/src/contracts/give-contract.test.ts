import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { contractFixture } from "../_test-utils/contract-fixture";
import { createFakeStripe } from "../_test-utils/fake-stripe";
import { mockAdminSession } from "../_test-utils/mock-session";
import { approvalFor, signInStaffWithPasskey, withApproval } from "../_test-utils/staff-approval";
import { endContract, recordContractPayment } from "./change-contract";
import { isRunning } from "./contract";
import { type ContractInput } from "./contract-terms";
import { giveContract } from "./give-contract";
import { lockPlanDays, readHeldPlans } from "./held-plans";
import { type PlanFamily, findChanged } from "./plan-changes";
import { readContracts } from "./read-contracts";

vi.mock("@zoonk/auth/stripe/client", () => ({ stripeClient: createFakeStripe().client }));

const TIME_ZONE = "America/Sao_Paulo";

type Family = PlanFamily & { timeZone: string };

function agreed({ terms, ...input }: Partial<ContractInput> = {}): ContractInput {
  return {
    coveredIds: [],
    facts: {
      contactEmail: null,
      contactName: "Rute Paiva",
      contactPhone: null,
      contactRole: null,
      fileName: null,
      fileUrl: null,
      notes: null,
      orderNumber: null,
    },
    requestId: null,
    stops: [],
    terms: {
      ai: null,
      endsOn: "2098-01-31",
      people: 900,
      plan: "schoolAndLessons",
      price: {
        amount: 1_200_000,
        currency: "BRL",
        payEveryMonths: 1,
        payHow: "bankTransfer",
        unit: "everyone",
      },
      startsOn: "2097-02-01",
      ...terms,
    },
    ...input,
  };
}

async function makeFamily(places: number): Promise<Family & { placeIds: string[] }> {
  const [head, ...rest] = await Promise.all(
    Array.from({ length: places + 1 }, () => organizationFixture({ kind: "school" })),
  );

  const placeIds = rest.map(({ id }) => id);
  const headId = head?.id ?? "";
  return { headId, memberIds: [headId, ...placeIds], placeIds, timeZone: TIME_ZONE };
}

function give({
  approval,
  family,
  organizationId = family.headId,
  sent,
}: {
  approval?: PasskeyAssertion;
  family: Family;
  organizationId?: string;
  sent: ContractInput;
}) {
  return giveContract({
    approval,
    findSigner: async () => family,
    organizationId,
    product: "schools",
    sent,
  });
}

async function signAndGive(input: Omit<Parameters<typeof give>[0], "approval">) {
  const { key } = await signInStaffWithPasskey();
  return withApproval(key, (approval) => give({ ...input, approval }));
}

async function signAndEnd({
  contractId,
  family,
  lastDay,
}: {
  contractId: string;
  family: Family;
  lastDay: string;
}) {
  const { key } = await signInStaffWithPasskey();

  return withApproval(key, (approval) =>
    endContract({
      approval,
      contractId,
      family,
      lastDay,
      product: "schools",
      why: "The school closed",
    }),
  );
}

/** Whose contracts cover this place at that moment. */
async function plansAt(id: string, moment: string, headId = id) {
  const family = { headId, memberIds: [...new Set([headId, id])] };

  const contracts = await readContracts({
    now: new Date(moment),
    organizationIds: family.memberIds,
    product: "schools",
  });

  return contracts.filter(
    (contract) =>
      isRunning(contract) &&
      (contract.coveredIds.length === 0
        ? [id, headId].includes(contract.organizationId ?? "")
        : contract.coveredIds.includes(id)),
  );
}

describe("a plan given by contract", () => {
  it("is open from its first morning to its last night paid or not", async () => {
    const family = await makeFamily(0);
    const { headId } = family;

    await expect(signAndGive({ family, sent: agreed() })).resolves.toMatchObject({
      status: "given",
    });

    await expect(plansAt(headId, "2097-01-31T23:59:00Z")).resolves.toStrictEqual([]);

    await expect(plansAt(headId, "2097-02-01T00:00:00Z")).resolves.toMatchObject([
      { plan: "schoolAndLessons" },
    ]);

    await expect(plansAt(headId, "2098-01-31T23:59:00Z")).resolves.toMatchObject([
      { plan: "schoolAndLessons" },
    ]);

    await expect(plansAt(headId, "2098-02-01T00:00:00Z")).resolves.toStrictEqual([]);

    await expect(
      db.$count(
        tables.contractPayments,
        matching.contractPayments({
          contract: { organizationId: headId },
          paidOn: { isNull: true },
        }),
      ),
    ).resolves.toBe(12);
  });

  it("changes nothing without a passkey, or for someone who isn't staff", async () => {
    const family = await makeFamily(0);

    const plainStaff = await userFixture({ role: "admin" });
    mockAdminSession(plainStaff.id);

    await expect(give({ family, sent: agreed() })).resolves.toStrictEqual({
      status: "needsPasskey",
    });

    const learner = await userFixture();
    mockAdminSession(learner.id);

    await expect(give({ family, sent: agreed() })).resolves.toStrictEqual({ status: "forbidden" });

    await signInStaffWithPasskey();

    await expect(give({ family, sent: agreed() })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    await expect(
      db.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, family.headId)),
    ).resolves.toBe(0);
  });

  it("reaches every place of its signer, or only the ones picked", async () => {
    const all = await makeFamily(2);
    const picked = await makeFamily(2);
    const [first = "", second = ""] = picked.placeIds;

    await signAndGive({ family: all, sent: agreed() });
    await signAndGive({ family: picked, sent: agreed({ coveredIds: [first] }) });

    const joinedLater = await organizationFixture({ kind: "school" });
    const on = "2097-06-01T12:00:00Z";

    await expect(plansAt(joinedLater.id, on, all.headId)).resolves.toMatchObject([
      { organizationId: all.headId },
    ]);

    await expect(plansAt(first, on, picked.headId)).resolves.toMatchObject([
      { organizationId: picked.headId },
    ]);

    await expect(plansAt(second, on, picked.headId)).resolves.toStrictEqual([]);
  });

  it("says which plan it takes the place of, and gives it back its days when it's taken back", async () => {
    const family = await makeFamily(1);
    const [place = ""] = family.placeIds;

    const { id: contractId } = await contractFixture({
      endsOn: new Date("2098-01-31"),
      organizationId: place,
      product: "schools",
    });

    await db
      .insert(tables.contractPayments)
      .values(
        ["2097-05-31", "2098-01-31"].map((day) => ({
          amount: 100n,
          contractId,
          dueOn: new Date(day),
          kind: "agreed" as const,
        })),
      );

    const change = agreed({ terms: { ...agreed().terms, startsOn: "2097-06-15" } });
    const refused = await signAndGive({ family, sent: change });

    expect(refused).toMatchObject({ plans: [{ referenceId: place }], status: "hasPlan" });

    const stops = "plans" in refused ? refused.plans.map(({ id }) => id) : [];

    await expect(signAndGive({ family, sent: { ...change, stops } })).resolves.toMatchObject({
      status: "given",
    });

    await expect(plansAt(place, "2097-06-14T12:00:00Z", family.headId)).resolves.toMatchObject([
      { organizationId: place },
    ]);

    await expect(plansAt(place, "2097-06-15T12:00:00Z", family.headId)).resolves.toMatchObject([
      { organizationId: family.headId },
    ]);

    const readFirst = async () => {
      const [first] = await plansAt(place, "2097-06-01T12:00:00Z", family.headId);
      return first && [first.endsOn, first.stopsOn, first.payments.at(-1)?.dueOn];
    };

    // Nothing is written on it: what was agreed stays, and what's asked for follows from the other one.
    await expect(readFirst()).resolves.toStrictEqual([
      new Date("2098-01-31"),
      new Date("2097-06-14"),
      new Date("2097-05-31"),
    ]);

    const next = foundRow(
      await db.query.organizationContracts.findFirst({
        where: { organizationId: family.headId, state: "agreed" },
      }),
    );

    await expect(
      signAndEnd({ contractId: next.id, family, lastDay: "2097-01-01" }),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(readFirst()).resolves.toStrictEqual([
      new Date("2098-01-31"),
      new Date("2098-01-31"),
      new Date("2098-01-31"),
    ]);
  });

  it("takes back the one that waited to start, said first, and never two wait at once", async () => {
    const family = await makeFamily(0);
    const { headId } = family;
    const later = { ...agreed().terms, endsOn: "2099-12-31", startsOn: "2099-01-01" };
    await signAndGive({ family, sent: agreed() });
    const refused = await signAndGive({ family, sent: agreed({ terms: later }) });

    expect(refused).toMatchObject({ plans: [{ isUpcoming: true }], status: "hasPlan" });

    const stops = "plans" in refused ? refused.plans.map(({ id }) => id) : [];
    await signAndGive({ family, sent: agreed({ stops, terms: later }) });

    await expect(
      readContracts({ now: new Date(), organizationIds: [headId], product: "schools" }),
    ).resolves.toMatchObject([
      { payments: { length: 12 }, stage: "upcoming" },
      { payments: [], stage: "takenBack" },
    ]);
  });

  it("answers the request they made, and never one from somebody else", async () => {
    const [family, other] = await Promise.all([makeFamily(0), makeFamily(0)]);

    const asked = {
      askedFor: "Fourteen schools",
      contactEmail: `${family.headId}@example.test`,
      contactName: "Rute Paiva",
      contactPhone: null,
      contactRole: null,
    };

    const [first, theirs] = await Promise.all(
      [null, other.headId].map((organizationId) =>
        db
          .insert(tables.organizationContracts)
          .values({ ...asked, organizationId, product: "schools", state: "asked" })
          .returning()
          .then(foundRow),
      ),
    );

    await expect(
      signAndGive({ family, sent: agreed({ requestId: theirs?.id }) }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      signAndGive({ family, sent: agreed({ requestId: first?.id }) }),
    ).resolves.toStrictEqual({ contractId: first?.id, status: "given" });
  });

  it("never lets one place's plan stop the one its whole network has", async () => {
    const family = await makeFamily(2);
    const [place = ""] = family.placeIds;
    await signAndGive({ family, sent: agreed() });

    const network = foundRow(
      await db.query.subscriptions.findFirst({ where: { referenceId: family.headId } }),
    );

    await expect(
      signAndGive({ family, organizationId: place, sent: agreed({ stops: [network.id] }) }),
    ).resolves.toMatchObject({ status: "coversOthers" });
  });

  it("lets two contracts of one signer run together when they cover different places", async () => {
    const family = await makeFamily(2);
    const [first = "", second = ""] = family.placeIds;

    await signAndGive({ family, sent: agreed({ coveredIds: [first] }) });

    await expect(
      signAndGive({ family, sent: agreed({ coveredIds: [second] }) }),
    ).resolves.toMatchObject({ status: "given" });

    await expect(
      signAndGive({ family, sent: agreed({ coveredIds: [first, second] }) }),
    ).resolves.toMatchObject({ status: "hasPlan" });
  });

  it("never ends up with two on one day, by hand and by card at the same moment", async () => {
    const family = await makeFamily(1);
    const [place = ""] = family.placeIds;
    const { key } = await signInStaffWithPasskey();
    const forAll = (approval?: PasskeyAssertion) => give({ approval, family, sent: agreed() });

    const forOne = (approval?: PasskeyAssertion) =>
      give({ approval, family, organizationId: place, sent: agreed() });

    const byAll = await approvalFor(key, forAll);
    const byOne = await approvalFor(key, forOne);

    const payByCard = db.transaction(async (tx) => {
      const startsOn = new Date("2097-01-15");
      const now = new Date();
      await lockPlanDays(tx, { headId: family.headId, product: "schools" });
      const plans = await readHeldPlans({ db: tx, family, now, product: "schools" });

      const { stops, takesBack } = findChanged({
        asked: { coveredIds: [], endsOn: new Date("2098-01-15"), referenceId: place, startsOn },
        family,
        plans,
      });

      if (stops.length + takesBack.length > 0) {
        return { status: "hasPlan" };
      }

      await tx
        .insert(tables.subscriptions)
        .values({
          periodStart: startsOn,
          plan: "school",
          provider: "stripe",
          referenceId: place,
          status: "active",
        });

      return { status: "given" };
    });

    const results = await Promise.all([forAll(byAll), payByCard, forOne(byOne)]);

    expect(results.filter(({ status }) => status === "given")).toHaveLength(1);

    await expect(
      db.$count(
        tables.subscriptions,
        matching.subscriptions({ referenceId: { in: [...family.memberIds] } }),
      ),
    ).resolves.toBe(1);
  });

  it("never stops a plan paid by card, which Stripe would go on charging", async () => {
    const family = await makeFamily(0);

    const card = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({
          periodStart: new Date("2096-02-01"),
          plan: "school",
          provider: "stripe",
          referenceId: family.headId,
          status: "past_due",
        })
        .returning(),
    );

    await expect(
      signAndGive({ family, sent: agreed({ stops: [card.id] }) }),
    ).resolves.toMatchObject({ status: "paidByCard" });

    await expect(plansAt(family.headId, "2097-06-01T12:00:00Z")).resolves.toStrictEqual([]);
  });

  it("goes on after a payment is late, and a payment opens nothing", async () => {
    const family = await makeFamily(0);
    const result = await signAndGive({ family, sent: agreed() });
    const contractId = "contractId" in result ? result.contractId : "";

    const payment = foundRow(
      await db.query.contractPayments.findFirst({
        orderBy: { dueOn: "asc" },
        where: { contractId },
      }),
    );

    await expect(plansAt(family.headId, "2098-01-20T12:00:00Z")).resolves.toMatchObject([
      { plan: "schoolAndLessons" },
    ]);

    await recordContractPayment({ paidOn: "2097-03-03", paymentId: payment.id });
    await recordContractPayment({ paidOn: "2097-04-09", paymentId: payment.id });

    await expect(
      db.query.contractPayments.findFirst({ where: { id: payment.id } }),
    ).resolves.toMatchObject({ paidOn: new Date("2097-03-03") });

    await expect(plansAt(family.headId, "2098-02-02T12:00:00Z")).resolves.toStrictEqual([]);
  });

  it("asks for no price for each person where nobody counts them", async () => {
    const family = await makeFamily(0);
    const { terms } = agreed();
    const price = terms.price && { ...terms.price, unit: "personMonth" as const };

    await expect(
      signAndGive({ family, sent: agreed({ terms: { ...terms, price } }) }),
    ).resolves.toMatchObject({ status: "invalid" });
  });

  it("can end early with a reason, and never be stretched that way", async () => {
    const family = await makeFamily(0);

    const { id: contractId } = await contractFixture({
      organizationId: family.headId,
      product: "schools",
    });

    const endOn = (lastDay: string) => signAndEnd({ contractId, family, lastDay });

    await expect(endOn("2097-04-30")).resolves.toStrictEqual({ status: "done" });
    await expect(endOn("2097-09-30")).resolves.toStrictEqual({ status: "invalid" });

    await expect(plansAt(family.headId, "2097-04-30T12:00:00Z")).resolves.toHaveLength(1);
    await expect(plansAt(family.headId, "2097-05-01T12:00:00Z")).resolves.toStrictEqual([]);
  });
});
