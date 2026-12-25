import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockAdminSession } from "../_test-utils/mock-session";
import { approvalFor, signInStaffWithPasskey, withApproval } from "../_test-utils/staff-approval";
import { endContract, recordContractPayment } from "./change-contract";
import { claimPlanDays, findPlansOnDays } from "./claim-plan-days";
import { type ContractInput } from "./contract-terms";
import { readHeldPlans } from "./find-plans";
import { giveContract } from "./give-contract";
import { type PlanFamily } from "./plan-days";
import { settleContracts } from "./settle-contracts";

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

async function plansAt(id: string, moment: string, headId = id) {
  const family = { headId, memberIds: [...new Set([headId, id])] };
  const startsAt = new Date(moment);

  return findPlansOnDays({
    asked: {
      coveredIds: [id],
      endsAt: new Date(startsAt.getTime() + 1),
      referenceId: id,
      startsAt,
    },
    family,
    plans: await readHeldPlans({ family, product: "schools" }),
  });
}

describe("a plan given by contract", () => {
  it("is open from its first morning to its last night by the customer's clock, paid or not", async () => {
    const family = await makeFamily(0);
    const { headId } = family;

    await expect(signAndGive({ family, sent: agreed() })).resolves.toMatchObject({
      status: "given",
    });

    await expect(plansAt(headId, "2097-02-01T02:59:00Z")).resolves.toStrictEqual([]);

    await expect(plansAt(headId, "2097-02-01T03:00:00Z")).resolves.toMatchObject([
      { plan: "schoolAndLessons" },
    ]);

    await expect(plansAt(headId, "2098-02-01T02:59:00Z")).resolves.toMatchObject([
      { plan: "schoolAndLessons" },
    ]);

    await expect(plansAt(headId, "2098-02-01T03:00:00Z")).resolves.toStrictEqual([]);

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
      { referenceId: all.headId },
    ]);

    await expect(plansAt(first, on, picked.headId)).resolves.toMatchObject([
      { referenceId: picked.headId },
    ]);

    await expect(plansAt(second, on, picked.headId)).resolves.toStrictEqual([]);
  });

  it("says which plan it takes the place of, and only does when it begins", async () => {
    const family = await makeFamily(1);
    const [place = ""] = family.placeIds;

    await signAndGive({ family, organizationId: place, sent: agreed() });

    const change = agreed({ terms: { ...agreed().terms, startsOn: "2097-06-15" } });
    const refused = await signAndGive({ family, sent: change });

    expect(refused).toMatchObject({ plans: [{ referenceId: place }], status: "hasPlan" });

    const stops = "plans" in refused ? refused.plans.map(({ id }) => id) : [];

    await expect(signAndGive({ family, sent: { ...change, stops } })).resolves.toMatchObject({
      status: "given",
    });

    await expect(plansAt(place, "2097-06-14T12:00:00Z", family.headId)).resolves.toMatchObject([
      { referenceId: place },
    ]);

    await expect(plansAt(place, "2097-06-15T12:00:00Z", family.headId)).resolves.toMatchObject([
      { referenceId: family.headId },
    ]);

    const readFirst = async () => {
      const contract = foundRow(
        await db.query.organizationContracts.findFirst({
          where: { organizationId: place },
          with: { payments: { orderBy: { dueOn: "asc" } } },
        }),
      );

      return [contract.endsOn, contract.payments.at(-1)?.dueOn];
    };

    const settleAt = (moment: string) =>
      db.transaction((tx) =>
        settleContracts(tx, {
          family,
          now: new Date(moment),
          product: "schools",
          timeZone: TIME_ZONE,
        }),
      );

    await settleAt("2097-06-14T12:00:00Z");

    await expect(readFirst()).resolves.toStrictEqual([
      new Date("2098-01-31"),
      new Date("2098-01-31"),
    ]);

    await settleAt("2097-06-15T12:00:00Z");

    await expect(readFirst()).resolves.toStrictEqual([
      new Date("2097-06-14"),
      new Date("2097-05-31"),
    ]);
  });

  it("leaves alone one agreed before it for later days", async () => {
    const family = await makeFamily(0);
    const { headId } = family;
    const sooner = { ...agreed().terms, endsOn: "2097-01-20", startsOn: "2097-01-05" };

    await signAndGive({ family, sent: agreed() });
    await signAndGive({ family, sent: agreed({ terms: sooner }) });

    await db.transaction((tx) =>
      settleContracts(tx, {
        family,
        now: new Date("2097-01-10T12:00:00Z"),
        product: "schools",
        timeZone: TIME_ZONE,
      }),
    );

    await expect(plansAt(headId, "2098-01-31T12:00:00Z")).resolves.toHaveLength(1);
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
      const asked = { coveredIds: [], endsAt: null, startsAt: new Date("2097-01-15") };

      const onDays = await claimPlanDays({
        asked: { ...asked, referenceId: place },
        family,
        product: "schools",
        tx,
      });

      if (onDays.length > 0) {
        return { status: "hasPlan" };
      }

      await tx
        .insert(tables.subscriptions)
        .values({
          periodStart: asked.startsAt,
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

    await expect(plansAt(family.headId, "2097-06-01T12:00:00Z")).resolves.toMatchObject([
      { id: card.id },
    ]);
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

  it("keeps a payment for the last month of a price for each person, and none when it never starts", async () => {
    const family = await makeFamily(0);
    const { key } = await signInStaffWithPasskey();
    const terms = agreed().terms;

    const sent = agreed({
      terms: { ...terms, price: terms.price && { ...terms.price, unit: "personMonth" } },
    });

    const given = await withApproval(key, (approval) => give({ approval, family, sent }));
    const contractId = "contractId" in given ? given.contractId : "";

    const endOn = (lastDay: string) =>
      withApproval(key, (approval) =>
        endContract({
          approval,
          contractId,
          family,
          lastDay,
          product: "schools",
          why: "They asked",
        }),
      );

    const listDue = async () => {
      const payments = await db.query.contractPayments.findMany({
        orderBy: { dueOn: "asc" },
        where: { contractId },
      });

      return payments.map(({ amount, dueOn }) => [amount, dueOn]);
    };

    await endOn("2097-03-15");

    await expect(listDue()).resolves.toStrictEqual([
      [null, new Date("2097-02-28")],
      [null, new Date("2097-03-15")],
    ]);

    await endOn("2097-01-31");

    await expect(listDue()).resolves.toStrictEqual([]);
  });

  it("can end early with a reason, and never be stretched that way", async () => {
    const family = await makeFamily(0);
    const { key } = await signInStaffWithPasskey();
    const given = await withApproval(key, (approval) => give({ approval, family, sent: agreed() }));
    const contractId = "contractId" in given ? given.contractId : "";

    const endOn = (lastDay: string) =>
      withApproval(key, (approval) =>
        endContract({
          approval,
          contractId,
          family,
          lastDay,
          product: "schools",
          why: "The school closed",
        }),
      );

    await expect(endOn("2097-04-30")).resolves.toStrictEqual({ status: "done" });
    await expect(endOn("2097-09-30")).resolves.toStrictEqual({ status: "invalid" });

    await expect(plansAt(family.headId, "2097-05-01T12:00:00Z")).resolves.toStrictEqual([]);
  });
});
