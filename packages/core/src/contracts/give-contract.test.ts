import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { mockAdminSession } from "../_test-utils/mock-session";
import { approvalFor, signInStaffWithPasskey, withApproval } from "../_test-utils/staff-approval";
import { askForContract } from "./ask-for-contract";
import { endContract, recordContractPayment } from "./change-contract";
import { type PlanFamily, claimPlanDays } from "./claim-plan-days";
import { type ContractInput } from "./contract-terms";
import { findPlans } from "./find-plans";
import { giveContract } from "./give-contract";
import { listAskedPayments } from "./payment-days";
import { SHOWN_CONTRACT_FIELDS, toShownContract } from "./shown-contract";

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

type Key = Awaited<ReturnType<typeof signInStaffWithPasskey>>["key"];

/** Each takes the place of whatever is on its days, as our team would agree to. */
async function giveInTurn({
  coveredIds = [],
  family,
  key,
  sent,
}: {
  coveredIds?: string[];
  family: Family;
  key: Key;
  sent: Partial<ContractInput["terms"]>[];
}): Promise<string[]> {
  const ids: string[] = [];

  for (const terms of sent) {
    const input = agreed({ coveredIds, terms: { ...agreed().terms, ...terms } });
    // oxlint-disable-next-line no-await-in-loop -- Each is agreed after the one before.
    const refused = await give({ family, sent: input });
    const stops = "plans" in refused ? refused.plans.map(({ id }) => id) : [];

    // oxlint-disable-next-line no-await-in-loop -- As above.
    const given = await withApproval(key, (approval) =>
      give({ approval, family, sent: { ...input, stops } }),
    );

    ids.push("contractId" in given ? given.contractId : "");
  }

  return ids;
}

function takeBack({
  contractId = "",
  family,
  key,
}: {
  contractId?: string;
  family: Family;
  key: Key;
}) {
  return withApproval(key, (approval) =>
    endContract({
      approval,
      contractId,
      family,
      lastDay: getIsoDay({ now: new Date(), timeZone: TIME_ZONE }),
      product: "schools",
      why: "They changed their minds",
    }),
  );
}

function planAt(id: string, now: string, lenderId: string | null = null) {
  return findPlans({ holders: [{ id, lenderId }], now: new Date(now), product: "schools" }).then(
    (plans) => plans.get(id),
  );
}

describe("a plan given by contract", () => {
  it("is open from its first morning to its last night by the customer's clock, paid or not", async () => {
    const family = await makeFamily(0);
    const { headId } = family;

    await expect(signAndGive({ family, sent: agreed() })).resolves.toMatchObject({
      status: "given",
    });

    await expect(planAt(headId, "2097-02-01T02:59:00Z")).resolves.toMatchObject({ current: null });

    await expect(planAt(headId, "2097-02-01T03:00:00Z")).resolves.toMatchObject({
      current: { plan: "schoolAndLessons" },
    });

    await expect(planAt(headId, "2098-02-01T02:59:00Z")).resolves.toMatchObject({
      current: { plan: "schoolAndLessons" },
    });

    await expect(planAt(headId, "2098-02-01T03:00:00Z")).resolves.toMatchObject({
      current: null,
      last: { plan: "schoolAndLessons" },
    });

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

    await expect(planAt(joinedLater.id, on, all.headId)).resolves.toMatchObject({
      current: { referenceId: all.headId },
    });

    await expect(planAt(first, on, picked.headId)).resolves.toMatchObject({
      current: { referenceId: picked.headId },
    });

    await expect(planAt(second, on, picked.headId)).resolves.toMatchObject({ current: null });
  });

  it("says which plan it would stop, then stops it the day before and drops what's no longer owed", async () => {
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

    await expect(planAt(place, "2097-06-14T12:00:00Z", family.headId)).resolves.toMatchObject({
      current: { referenceId: place },
    });

    await expect(planAt(place, "2097-06-15T12:00:00Z", family.headId)).resolves.toMatchObject({
      current: { referenceId: family.headId },
    });

    const kept = foundRow(
      await db.query.organizationContracts.findFirst({
        where: { organizationId: place },
        with: { payments: { orderBy: { dueOn: "asc" } } },
      }),
    );

    expect(kept).toMatchObject({ endsOn: new Date("2097-06-14"), people: 900, state: "agreed" });
    expect(listAskedPayments(kept).at(-1)?.dueOn).toStrictEqual(new Date("2097-05-31"));
  });

  it("gives the first one its days and payments back when the next is taken back before it starts", async () => {
    const family = await makeFamily(0);
    const { key } = await signInStaffWithPasskey();
    const [first = ""] = await giveInTurn({ family, key, sent: [{}] });
    const [next] = await giveInTurn({ family, key, sent: [{ startsOn: "2097-06-15" }] });

    const readFirst = async () =>
      toShownContract(
        foundRow(
          await db.query.organizationContracts.findFirst({
            ...SHOWN_CONTRACT_FIELDS,
            where: { id: first },
          }),
        ),
        "2097-02-01",
      );

    const cut = await readFirst();

    expect(cut).toMatchObject({ endedWhy: null, endsOn: new Date("2097-06-14") });
    expect(cut.payments).toHaveLength(4);

    await expect(takeBack({ contractId: next, family, key })).resolves.toStrictEqual({
      status: "done",
    });

    const back = await readFirst();

    expect(back).toMatchObject({
      agreedEndsOn: null,
      endedAt: null,
      endedById: null,
      endsOn: new Date("2098-01-31"),
    });

    expect(back.payments).toHaveLength(12);

    await expect(planAt(family.headId, "2098-01-31T12:00:00Z")).resolves.toMatchObject({
      current: { plan: "schoolAndLessons" },
      next: null,
    });
  });

  it("lets a place's plan go on when what was to replace it never starts for another place", async () => {
    const family = await makeFamily(2);
    const [first = "", second = ""] = family.placeIds;
    const { key } = await signInStaffWithPasskey();
    await giveInTurn({ coveredIds: [first], family, key, sent: [{}] });
    await giveInTurn({ family, key, sent: [{ startsOn: "2097-09-01" }] });

    const isOpenInDecember = async (id: string) =>
      Boolean((await planAt(id, "2097-12-10T12:00:00Z", family.headId))?.current);

    const [last] = await giveInTurn({
      coveredIds: [second],
      family,
      key,
      sent: [{ endsOn: "2097-10-31", startsOn: "2097-08-01" }],
    });

    // The one for both never starts now, so the first place keeps its own and the second has only the last.
    await expect(isOpenInDecember(first)).resolves.toBe(true);
    await expect(isOpenInDecember(second)).resolves.toBe(false);

    await takeBack({ contractId: last, family, key });

    await expect(isOpenInDecember(second)).resolves.toBe(true);

    await expect(planAt(first, "2097-08-31T12:00:00Z", family.headId)).resolves.toMatchObject({
      current: { coveredIds: [first] },
      next: { coveredIds: [] },
    });
  });

  it("never ends a network's plan for a school that joined it with one of its own", async () => {
    const network = await makeFamily(1);
    const alone = await makeFamily(0);
    const [member = ""] = network.placeIds;
    const { key } = await signInStaffWithPasskey();
    await giveInTurn({ family: network, key, sent: [{}] });
    await giveInTurn({ family: alone, key, sent: [{ startsOn: "2097-06-01" }] });

    await expect(
      planAt(alone.headId, "2097-12-10T12:00:00Z", network.headId),
    ).resolves.toMatchObject({ current: { referenceId: alone.headId } });

    await expect(planAt(member, "2097-12-10T12:00:00Z", network.headId)).resolves.toMatchObject({
      current: { referenceId: network.headId },
    });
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

    const first = await askForContract({ asked, product: "schools" });

    await expect(askForContract({ asked, product: "schools" })).resolves.toStrictEqual({
      id: first.id,
      isNew: false,
    });

    const theirs = await askForContract({
      asked,
      organizationId: other.headId,
      product: "schools",
    });

    await expect(
      signAndGive({ family, sent: agreed({ requestId: theirs.id }) }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      signAndGive({ family, sent: agreed({ requestId: first.id }) }),
    ).resolves.toStrictEqual({ contractId: first.id, status: "given" });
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

    await expect(planAt(family.headId, "2097-06-01T12:00:00Z")).resolves.toMatchObject({
      current: { id: card.id },
    });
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

    await expect(planAt(family.headId, "2098-01-20T12:00:00Z")).resolves.toMatchObject({
      current: { plan: "schoolAndLessons" },
    });

    await recordContractPayment({ paidOn: "2097-03-03", paymentId: payment.id });
    await recordContractPayment({ paidOn: "2097-04-09", paymentId: payment.id });

    await expect(
      db.query.contractPayments.findFirst({ where: { id: payment.id } }),
    ).resolves.toMatchObject({ paidOn: new Date("2097-03-03") });

    await expect(planAt(family.headId, "2098-02-02T12:00:00Z")).resolves.toMatchObject({
      current: null,
    });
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

    await expect(endOn("2098-01-31")).resolves.toStrictEqual({ status: "done" });
    await expect(endOn("2097-04-30")).resolves.toStrictEqual({ status: "done" });
    await expect(endOn("2097-09-30")).resolves.toStrictEqual({ status: "invalid" });

    await expect(planAt(family.headId, "2097-05-01T12:00:00Z")).resolves.toMatchObject({
      current: null,
      last: { plan: "schoolAndLessons" },
    });
  });
});
