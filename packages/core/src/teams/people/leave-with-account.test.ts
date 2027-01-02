import { db, eq, foundRow, tables } from "@zoonk/db";
import { beforeNextStatement } from "@zoonk/testing/before-next-statement";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { holdLock } from "../../_test-utils/learner-lock";
import { reconcileCompanyBill } from "../../brands/billing/handle-company-event";
import { listBilledCompanies } from "../../brands/billing/list-billed-companies";
import { readContracts } from "../../contracts/read-contracts";
import { actWhileDeciding } from "../_test-utils/act-while";
import { anEmail } from "../_test-utils/an-email";
import { deleteAccount } from "../_test-utils/delete-account";
import { makeCompany } from "../_test-utils/teams-world";
import { everyCompanyDb } from "../access/system-db";
import { giveRole } from "./_utils/give-role";
import { lockCompany } from "./_utils/lock-company";
import { keepOwned } from "./keep-owned";
import { leaveTeams } from "./leave-with-account";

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
          email: anEmail(),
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

  const getAccount = (name: string) => accounts.get(name) ?? "";
  const leave = (name: string) => deleteAccount(getAccount(name));

  return { client, getAccount, leave, organizationId, read };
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

    await expect(read()).resolves.toMatchObject({
      isClosed: true,
      said: ["accountGone", "closeOwnerless"],
    });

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

  it("keeps whoever left on its list, with no account behind the name", async () => {
    const { client, getAccount, leave, organizationId } = await makeTeam([
      ADA,
      { fromDay: "2026-01-02", name: "Mo", role: "learns" },
    ]);

    const userId = getAccount("Mo");
    await client.update(tables.teamsCompanies).set({ freeCourseById: userId });

    await db
      .insert(tables.practiceRuns)
      .values({ channel: "chat", organizationId, page: {}, userId });

    await leave("Mo");

    const [people, { freeCourseById }, runs] = await Promise.all([
      client.query.teamsPeople.findMany({
        columns: { name: true, userId: true },
        orderBy: { name: "asc" },
      }),
      client.query.teamsCompanies.findFirst().then(foundRow),
      db.$count(tables.practiceRuns, eq(tables.practiceRuns.organizationId, organizationId)),
    ]);

    expect(people).toStrictEqual([
      { name: "Ada", userId: getAccount("Ada") },
      { name: "Mo", userId: null },
    ]);

    // Its one free course stays used, by nobody anybody can name.
    expect(freeCourseById).not.toBeNull();
    expect(freeCourseById).not.toBe(userId);
    expect(runs).toBe(0);
  });

  it("closes when who'd get it deletes their account at that moment", async () => {
    const { leave, read } = await makeTeam([
      ADA,
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
    ]);

    await Promise.all([leave("Ada"), leave("Kai")]);

    await expect(read()).resolves.toMatchObject({ isClosed: true, owners: [] });
  });

  it.each([
    { others: ["Jo"], owners: ["Jo"], said: ["handOver"], what: "deletes their account" },
    {
      others: [],
      owners: [],
      said: ["accountGone", "closeOwnerless"],
      what: "deletes their account",
    },
    { others: ["Jo"], owners: ["Jo"], said: ["handOver"], what: "is banned for good" },
    { others: [], owners: [], said: ["accountGone", "closeOwnerless"], what: "is banned for good" },
  ])(
    "goes to the next one in the same run when whoever was chosen $what right then, with $others left",
    async ({ others, owners, said, what }) => {
      const { getAccount, organizationId, read } = await makeTeam([
        ADA,
        { fromDay: "2026-02-01", name: "Kai", role: "runs", roleSince: "2026-02-01" },
        ...others.map((name) => ({
          fromDay: "2026-02-01",
          name,
          role: "runs" as const,
          roleSince: "2026-03-01",
        })),
      ]);

      await deleteAccount(getAccount("Ada"), "loses what comes after it");
      const isKai = eq(tables.users.id, getAccount("Kai"));

      // Chosen by now, and the first thing about them is about to be written.
      beforeNextStatement('set "approved_at" =', () =>
        what === "is banned for good"
          ? db.update(tables.users).set({ banned: true }).where(isKai)
          : db.delete(tables.users).where(isKai),
      );

      await expect(keepOwned(organizationId)).resolves.toBeUndefined();

      await expect(read()).resolves.toMatchObject({ isClosed: owners.length === 0, owners, said });
    },
  );

  it("isn't handed to somebody who's losing the role at that moment", async () => {
    const { getAccount, organizationId, read } = await makeTeam([
      ADA,
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
    ]);

    await deleteAccount(getAccount("Ada"), "loses what comes after it");

    await actWhileDeciding({
      act: () => keepOwned(organizationId),
      decide: ({ db: client }) =>
        client
          .update(tables.teamsPeople)
          .set({ role: "learns" })
          .where(eq(tables.teamsPeople.name, "Kai")),
      organizationId,
    });

    await expect(read()).resolves.toMatchObject({
      isClosed: true,
      said: ["accountGone", "closeOwnerless"],
    });
  });

  it("never holds up the deletion, whoever is changing the company", async () => {
    const { getAccount, organizationId } = await makeTeam([ADA]);
    const holding = holdLock({ lock: (tx) => lockCompany(tx, organizationId) });
    await holding.pid;

    await expect(
      db.transaction((tx) => leaveTeams(tx, getAccount("Ada"))),
    ).resolves.toBeUndefined();

    holding.release();
    await holding.done;
  });

  it("changes nothing when the account stays after all", async () => {
    const { getAccount, read } = await makeTeam([
      ADA,
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
    ]);

    await deleteAccount(getAccount("Ada"), "fails");

    await expect(read()).resolves.toMatchObject({ isClosed: false, owners: ["Ada"], said: [] });
  });

  it("stays with an owner who's banned until a day, and not with one banned for good", async () => {
    const { getAccount, organizationId, read } = await makeTeam([
      ADA,
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
    ]);

    const ban = (banExpires: Date | null) =>
      db
        .update(tables.users)
        .set({ banExpires, banned: true })
        .where(eq(tables.users.id, getAccount("Ada")));

    await ban(new Date("2999-01-01"));
    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toMatchObject({ owners: ["Ada"], said: [] });

    await ban(null);
    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toMatchObject({ owners: ["Ada", "Kai"], said: ["handOver"] });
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

  it("closes within the hour when what comes after the deletion was lost", async () => {
    const { getAccount, organizationId, read } = await makeTeam([ADA]);
    await deleteAccount(getAccount("Ada"), "loses what comes after it");

    await expect(read()).resolves.toMatchObject({ isClosed: false });
    await expect(listBilledCompanies()).resolves.toContain(organizationId);

    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toMatchObject({
      isClosed: true,
      said: ["accountGone", "closeOwnerless"],
    });

    await expect(listBilledCompanies()).resolves.not.toContain(organizationId);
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
