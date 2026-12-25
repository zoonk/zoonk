import { db, foundRow, tables } from "@zoonk/db";
import { forgetCompanyPeople } from "@zoonk/db/anonymous-records";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { reconcileCompanyBill } from "../../brands/billing/handle-company-event";
import { listBilledCompanies } from "../../brands/billing/list-billed-companies";
import { readContracts } from "../../contracts/read-contracts";
import { actWhileHeld } from "../_test-utils/act-while";
import { makeCompany } from "../_test-utils/teams-world";
import { everyCompanyDb } from "../access/system-db";
import { giveRole } from "./_utils/give-role";
import { leaveCompanies } from "./leave-with-account";

type Person = {
  fromDay: string;
  hasAccount?: boolean;
  isWaiting?: boolean;
  name: string;
  role: "learns" | "owns" | "runs";
  roleSince?: string;
};

async function makeTeam(people: readonly Person[]) {
  const { db: client, organizationId } = await makeCompany({});
  const accounts = new Map<string, string>();

  for (const person of people) {
    const { fromDay, hasAccount = true, isWaiting = false, name, role, roleSince } = person;
    // oxlint-disable-next-line no-await-in-loop -- One after the other, as they came.
    const userId = hasAccount ? (await userFixture()).id : null;

    const { id: personId } = foundRow(
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await client
        .insert(tables.teamsPeople)
        .values({
          approvedAt: isWaiting ? null : new Date(),
          name,
          role,
          roleSince: roleSince ? new Date(roleSince) : null,
          userId,
        })
        .returning(),
    );

    // oxlint-disable-next-line no-await-in-loop -- The same.
    await client.insert(tables.teamsStays).values({ fromDay: new Date(fromDay), personId });

    if (userId) {
      accounts.set(name, userId);
    }
  }

  const read = async () => {
    const [company, found, messages, histories] = await Promise.all([
      client.query.teamsCompanies.findFirst().then(foundRow),
      everyCompanyDb(db).query.teamsPeople.findMany({ where: { organizationId } }),
      everyCompanyDb(db).query.teamsMessages.findMany({ where: { organizationId } }),
      everyCompanyDb(db).query.teamsHistories.findMany({
        orderBy: { id: "asc" },
        where: { organizationId },
      }),
    ]);

    return {
      isClosed: company.closedAt !== null,
      messages: messages.map(({ kind }) => kind),
      owners: found.filter(({ role }) => role === "owns").map(({ name }) => name),
      said: histories.map(({ what }) => what),
    };
  };

  const leave = (name: string) =>
    db.transaction((tx) => leaveCompanies(tx, accounts.get(name) ?? ""));

  /** The second one starts once the first left and before that's saved. */
  const leaveAtOnce = (first: string, second: string) =>
    actWhileHeld(() => leave(second), {
      lock: (tx) => leaveCompanies(tx, accounts.get(first) ?? ""),
    });

  return { accounts, client, leave, leaveAtOnce, organizationId, read };
}

const ADA = { fromDay: "2026-01-01", name: "Ada", role: "owns" } as const;

describe("a company whose owner deletes their account", () => {
  it("goes to who has run it for the longest, and tells them", async () => {
    const { leave, read } = await makeTeam([
      ADA,
      { fromDay: "2026-01-02", name: "Jo", role: "runs", roleSince: "2026-03-02" },
      { fromDay: "2026-02-01", name: "Kai", role: "runs", roleSince: "2026-03-01" },
      { fromDay: "2026-01-02", hasAccount: false, name: "Lu", role: "runs" },
      { fromDay: "2026-01-02", name: "Mo", role: "learns" },
      { fromDay: "2026-01-02", isWaiting: true, name: "Nia", role: "owns" },
    ]);

    await leave("Ada");

    await expect(read()).resolves.toStrictEqual({
      isClosed: false,
      messages: ["nowOwns"],
      owners: ["Kai", "Nia"],
      said: ["handOver"],
    });
  });

  it("closes with nobody else to run it, and its contract ends that day", async () => {
    const { leave, organizationId, read } = await makeTeam([
      ADA,
      { fromDay: "2026-01-02", name: "Mo", role: "learns" },
    ]);

    await contractFixture({ organizationId });
    await leave("Ada");

    await expect(read()).resolves.toMatchObject({ isClosed: true, said: ["closeOwnerless"] });

    const [contract] = await readContracts({
      now: new Date(),
      organizationIds: [organizationId],
      product: "teams",
    });

    expect(contract?.endedOn).not.toBeNull();
  });

  it("goes on as it was with another owner", async () => {
    const { leave, read } = await makeTeam([
      ADA,
      { fromDay: "2026-02-01", name: "Kai", role: "owns" },
    ]);

    await leave("Ada");

    await expect(read()).resolves.toMatchObject({ isClosed: false, owners: ["Kai"], said: [] });
  });

  it("closes when who'd get it deletes their account at that moment", async () => {
    const { leaveAtOnce, read } = await makeTeam([
      ADA,
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
    ]);

    await leaveAtOnce("Ada", "Kai");

    await expect(read()).resolves.toMatchObject({
      isClosed: true,
      owners: [],
      said: ["handOver", "closeOwnerless"],
    });
  });

  it("is mended by our hourly job, whatever left it without one, also with no plan", async () => {
    const { organizationId, read } = await makeTeam([
      { fromDay: "2026-01-01", hasAccount: false, name: "Ada", role: "learns" },
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
    ]);

    await expect(listBilledCompanies()).resolves.toContain(organizationId);

    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toMatchObject({ isClosed: false, owners: ["Kai"] });
    await expect(listBilledCompanies()).resolves.not.toContain(organizationId);
  });

  it("closes within the hour when its only person left and nothing could be handed over", async () => {
    const { accounts, organizationId, read } = await makeTeam([ADA]);
    await db.transaction((tx) => forgetCompanyPeople(tx, [...accounts.values()]));

    await expect(read()).resolves.toMatchObject({ isClosed: false, owners: [] });

    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toMatchObject({ isClosed: true, said: ["closeOwnerless"] });
  });

  it("passes over who was only just given the role, however long they've been there", async () => {
    const { client, leave, read } = await makeTeam([
      ADA,
      { fromDay: "2026-01-02", name: "Jo", role: "learns" },
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
    ]);

    const { id: personId } = foundRow(
      await client.query.teamsPeople.findFirst({ where: { name: "Jo" } }),
    );

    await giveRole(client, { now: new Date(), personId, role: "runs" });
    await leave("Ada");

    await expect(read()).resolves.toMatchObject({ owners: ["Kai"] });
  });

  it("waits for its first owner when our team opened it", async () => {
    const { organizationId, read } = await makeTeam([{ ...ADA, hasAccount: false }]);

    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toMatchObject({ isClosed: false, owners: ["Ada"] });
    await expect(listBilledCompanies()).resolves.not.toContain(organizationId);
  });
});
