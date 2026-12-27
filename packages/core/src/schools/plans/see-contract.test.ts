import { db, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, describe, expect, it } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool } from "../access/run-school-capability";
import { getSchoolContractFile } from "./get-contract";
import { seeContract } from "./see-contract";

const PDF = { bytes: new TextEncoder().encode("%PDF-1.7"), contentType: "application/pdf" };

function dayFromNow(days: number): Date {
  return new Date(new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, 10));
}

/** Gives the first school a contract of its own, beside its town's. */
async function signOwnContract(schoolId: string) {
  const { id: subscriptionId } = foundRow(
    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: dayFromNow(200),
        periodStart: dayFromNow(-165),
        plan: "school",
        provider: "zoonk",
        referenceId: schoolId,
        status: "active",
      })
      .returning(),
  );

  const { id: contractId } = foundRow(
    await db
      .insert(tables.organizationContracts)
      .values({
        currency: "USD",
        endsOn: dayFromNow(199),
        fileName: "signed.pdf",
        fileUrl: "contracts/signed.pdf",
        notes: "They haggle",
        organizationId: schoolId,
        people: 400,
        price: 480_000n,
        product: "schools",
        startsOn: dayFromNow(-165),
        state: "agreed",
        subscriptionId,
      })
      .returning(),
  );

  await db.insert(tables.contractPayments).values([
    { amount: 120_000n, contractId, dueOn: dayFromNow(-100), paidOn: dayFromNow(-90) },
    { amount: 120_000n, contractId, dueOn: dayFromNow(-21) },
    { amount: 120_000n, contractId, dueOn: dayFromNow(70) },
    { amount: 120_000n, contractId, dueOn: dayFromNow(160) },
  ]);

  return { id: contractId };
}

function see(schoolId: string) {
  return askSchool(seeContract, { schoolId });
}

describe("a school's contract, as the school sees it", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  it("names the network that lends the plan, and never what the network pays", async () => {
    const answer = await world.as("principal", () => see(world.home.schoolId));

    expect(answer).toMatchObject({
      data: { contract: null, lentBy: "Alder Creek schools", plan: "schoolAndLessons" },
      status: "ready",
    });
  });

  it("shows what's owed first and what comes next, and keeps our notes to us", async () => {
    keepPrivateBlobsInMemory({ "contracts/signed.pdf": PDF });
    const contract = await signOwnContract(world.home.schoolId);

    const answer = await world.as("finance", () => see(world.home.schoolId));

    expect(answer).toMatchObject({
      data: {
        contract: {
          amount: 480_000,
          hasFile: true,
          payments: [{ state: "late" }, { state: "next" }, { state: "paid" }],
          people: 400,
        },
        lentBy: null,
        plan: "school",
        state: "active",
        students: 3,
      },
    });

    expect(JSON.stringify(answer)).not.toContain("haggle");

    const download = (id: string) => () =>
      getSchoolContractFile({ id, schoolId: world.home.schoolId });

    await expect(world.as("finance", download(contract.id))).resolves.toMatchObject({
      fileName: "signed.pdf",
    });

    await expect(world.as("homeroom", download(contract.id))).resolves.toBeNull();

    const other = await signOwnContract(world.stranger.schoolId);

    await expect(world.as("finance", download(other.id))).resolves.toBeNull();
  });

  it("says the last day it works and the last day to take the records, once it's over", async () => {
    await db
      .update(tables.subscriptions)
      .set({ periodEnd: new Date("2026-01-01T06:00:00Z"), status: "active" })
      .where(matching.subscriptions({ referenceId: { in: [world.home.schoolId, world.townId] } }));

    const answer = await world.as("principal", () => see(world.home.schoolId));

    expect(answer).toMatchObject({
      data: {
        ends: { endedOn: "2025-12-31", readUntil: "2026-04-30", worksUntil: "2026-01-30" },
        state: "closed",
        until: null,
      },
    });
  });
});
