import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { readContracts } from "../../contracts/read-contracts";
import { makeCompany } from "../_test-utils/teams-world";
import { everyCompanyDb } from "../access/system-db";
import { leaveCompanies } from "./leave-with-account";

type Person = {
  fromDay: string;
  hasAccount?: boolean;
  isWaiting?: boolean;
  name: string;
  role: "learns" | "owns" | "runs";
};

async function makeTeam(people: readonly Person[]) {
  const { db: client, organizationId } = await makeCompany({});
  const accounts = new Map<string, string>();

  for (const { fromDay, hasAccount = true, isWaiting = false, name, role } of people) {
    // oxlint-disable-next-line no-await-in-loop -- One after the other, as they came.
    const userId = hasAccount ? (await userFixture()).id : null;

    // oxlint-disable-next-line no-await-in-loop -- The same.
    const { id: personId } = foundRow(
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await client
        .insert(tables.teamsPeople)
        .values({ approvedAt: isWaiting ? null : new Date(), name, role, userId })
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
      everyCompanyDb(db).query.teamsHistories.findMany({ where: { organizationId } }),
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

  return { leave, organizationId, read };
}

const ADA = { fromDay: "2026-01-01", name: "Ada", role: "owns" } as const;

describe("a company whose owner deletes their account", () => {
  it("goes to who has run it for the longest, and tells them", async () => {
    const { leave, read } = await makeTeam([
      ADA,
      { fromDay: "2026-03-01", name: "Jo", role: "runs" },
      { fromDay: "2026-02-01", name: "Kai", role: "runs" },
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

    await expect(read()).resolves.toMatchObject({
      isClosed: false,
      owners: ["Ada", "Kai"],
      said: [],
    });
  });
});
