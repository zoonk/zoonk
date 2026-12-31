import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { reconcileCompanyBill } from "../../brands/billing/handle-company-event";
import { anEmail } from "../_test-utils/an-email";
import { deleteAccount } from "../_test-utils/delete-account";
import { provenUser, signedInAs } from "../_test-utils/sign-in";
import { askTeams, changeTeams } from "../access/run-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { joinByDomain } from "../joining/ask-to-join";
import { authorizePayer } from "../money/change-plan";
import { changeCompanySettings, readCompanySettings } from "./change-company";
import { getCompanyStart } from "./company-start";
import { seeDayOne } from "./day-one";
import { getMyCompanies } from "./my-companies";
import { type NewCompany, openCompany } from "./open-company";

function finch(attrs: Partial<NewCompany> = {}): NewCompany {
  return {
    city: "New York",
    color: "#1f6f54",
    country: "US",
    domain: null,
    languages: ["en", "es"],
    name: `Finch ${randomUUID()}`,
    need: null,
    pageId: null,
    personName: "Maya Torres",
    region: "NY",
    timeZone: "America/New_York",
    work: ["retail"],
    ...attrs,
  };
}

function atWork(domain: string) {
  return { email: `w-${randomUUID()}@${domain}`, name: "Maya Torres" };
}

function startAs(userId: string) {
  return signedInAs(userId, () => getCompanyStart());
}

/** One of three with an email of their work opened the company. */
async function openWithColleagues(domain: string) {
  const work = atWork(domain);

  const [owner, ...others] = await Promise.all([
    provenUser(work),
    provenUser(atWork(domain)),
    provenUser(atWork(domain)),
  ]);

  const opened = await signedInAs(owner.id, () => openCompany(finch()));
  return { address: opened.status === "opened" ? opened.address : "", others, owner, work };
}

describe("opening a company", () => {
  it("opens one for a press that arrives twice, with whoever pressed as its owner", async () => {
    const domain = `${randomUUID()}.com`;
    const user = await provenUser(atWork(domain));
    const company = finch();

    const answers = await signedInAs(user.id, () =>
      Promise.all([1, 2, 3].map(() => openCompany(company))),
    );

    const [first] = answers;

    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);
    expect(first).toMatchObject({ status: "opened" });

    const mine = await signedInAs(user.id, () => getMyCompanies());

    expect(mine?.companies).toMatchObject([
      {
        address: first?.status === "opened" ? first.address : "",
        color: "#1f6f54",
        hasReadNotice: false,
        isClosed: false,
        leads: false,
        logo: null,
        name: company.name,
        personName: "Maya Torres",
        role: "owns",
      },
    ]);

    await expect(
      db.$count(tables.teamsCompanies, eq(tables.teamsCompanies.emailDomain, domain)),
    ).resolves.toBe(1);
  });

  it("gives two companies with one name an address each", async () => {
    const [ana, bea] = await Promise.all([provenUser(), provenUser()]);
    const company = finch();

    const [first, second] = await Promise.all([
      signedInAs(ana.id, () => openCompany(company)),
      signedInAs(bea.id, () => openCompany(company)),
    ]);

    expect(first.status).toBe("opened");
    expect(second.status).toBe("opened");
    expect(first).not.toStrictEqual(second);
  });

  it("opens only so many a day, and nothing from facts that make no sense", async () => {
    const user = await provenUser();
    const open = (company: NewCompany) => signedInAs(user.id, () => openCompany(company));

    await expect(open(finch({ timeZone: "Mars/Base" }))).resolves.toStrictEqual({
      status: "invalid",
    });

    const answers = await Promise.all(Array.from({ length: 7 }, () => open(finch())));

    expect(answers.filter(({ status }) => status === "opened")).toHaveLength(5);
    expect(answers.filter(({ status }) => status === "limited")).toHaveLength(2);

    await expect(signedInAs(null, () => openCompany(finch()))).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("offers the company of an email's domain only to whoever proved that email", async () => {
    const domain = `${randomUUID()}.com`;
    const owner = await provenUser(atWork(domain));
    const company = finch();
    await signedInAs(owner.id, () => openCompany(company));

    const [colleague, pretender] = await Promise.all([
      provenUser(atWork(domain)),
      userFixture(atWork(domain)),
    ]);

    await expect(startAs(colleague.id)).resolves.toMatchObject({
      opened: [{ name: company.name }],
    });

    await expect(startAs(pretender.id)).resolves.toBeNull();
  });

  it("opens again for whoever has its domain only once nobody's left to run it", async () => {
    const domain = `${randomUUID()}.com`;

    const {
      address,
      others: [colleague, former],
      owner,
    } = await openWithColleagues(domain);

    const { query } = everyCompanyDb(db);

    const { organizationId } = foundRow(
      await query.teamsCompanies.findFirst({ where: { address } }),
    );

    const client = systemDb(db, organizationId);

    await client
      .insert(tables.teamsPeople)
      .values({
        email: former.email,
        leftOn: new Date("2026-01-01"),
        name: "Paula Reyes",
        userId: former.id,
      });

    const ask = (userId: string) =>
      signedInAs(userId, () => joinByDomain({ address, locale: "en", name: "Victor Hale" }));

    const pay = (userId: string) =>
      signedInAs(userId, () => askTeams(authorizePayer, { company: address, input: {} }));

    // An account stopped for a while is still its owner's.
    await db
      .update(tables.users)
      .set({ banExpires: new Date("2999-01-01"), banned: true })
      .where(eq(tables.users.id, owner.id));

    await expect(ask(colleague.id)).resolves.toStrictEqual({
      companyId: organizationId,
      status: "waits",
    });

    // Closed, since nobody else ran it.
    await deleteAccount(owner.id);

    await expect(ask(former.id)).resolves.toStrictEqual({ status: "ended" });
    await expect(startAs(colleague.id)).resolves.toMatchObject({ opened: [{ address }] });

    await expect(ask(colleague.id)).resolves.toStrictEqual({ address, status: "in" });

    // What only an owner who's in can do, also once our job looked at it again.
    await reconcileCompanyBill(organizationId);

    await expect(pay(colleague.id)).resolves.toMatchObject({ status: "ready" });

    await expect(signedInAs(colleague.id, () => getMyCompanies())).resolves.toMatchObject({
      companies: [{ address, isClosed: false, role: "owns" }],
      waiting: [],
    });

    await expect(client.query.teamsCompanies.findFirst()).resolves.toMatchObject({
      closedAt: null,
      closings: [expect.any(Date), expect.any(Date)],
    });

    await expect(ask(former.id)).resolves.toStrictEqual({
      companyId: organizationId,
      status: "waits",
    });

    const asked = await query.teamsPeople.findMany({
      columns: { role: true, userId: true },
      orderBy: { createdAt: "asc" },
      where: { leftOn: { isNull: true }, organizationId, userId: { isNotNull: true } },
    });

    expect(asked).toStrictEqual([
      { role: "owns", userId: colleague.id },
      { role: "learns", userId: former.id },
    ]);
  });

  it("goes to one of two who ask for it at once, and to whoever had it when they come back", async () => {
    const domain = `${randomUUID()}.com`;
    const { address, others, owner, work } = await openWithColleagues(domain);

    const ask = (userId: string) =>
      signedInAs(userId, () => joinByDomain({ address, locale: "en", name: "Victor Hale" }));

    await deleteAccount(owner.id);
    const asked = await Promise.all(others.map(({ id }) => ask(id)));

    expect(asked).toHaveLength(2);
    expect(asked).toContainEqual({ address, status: "in" });

    const { closings, organizationId } = foundRow(
      await everyCompanyDb(db).query.teamsCompanies.findFirst({ where: { address } }),
    );

    expect(asked).toContainEqual({ companyId: organizationId, status: "waits" });

    expect(closings).toHaveLength(2);

    // The one who had it left a day there, and no place.
    const people = await systemDb(db, organizationId).query.teamsPeople.findMany({
      orderBy: { createdAt: "asc" },
      with: { stays: true },
    });

    expect(people[0]).toMatchObject({ role: "learns", stays: [{ toDay: expect.any(Date) }] });

    // Nothing told the company this time, so it's still open, and one place in it is taken.
    await Promise.all(others.map(({ id }) => deleteAccount(id, "loses what comes after it")));
    const again = await provenUser(work);

    await expect(ask(again.id)).resolves.toStrictEqual({ address, status: "in" });

    await expect(
      systemDb(db, organizationId).query.teamsStays.findMany({
        where: { toDay: { isNull: true } },
        with: { person: { columns: { userId: true } } },
      }),
    ).resolves.toMatchObject([{ person: { userId: again.id } }]);
  });

  it("starts from what the team needs, as it was typed, until somebody gets their first thing", async () => {
    const user = await provenUser({ name: "Maya Torres" });
    const need = "to calm angry customers";

    const opened = await signedInAs(user.id, () =>
      openCompany(finch({ need: `  ${need} ${" ".repeat(600)}` })),
    );

    const company = opened.status === "opened" ? opened.address : "";
    const see = () => signedInAs(user.id, () => askTeams(seeDayOne, { company, input: {} }));

    const { organizationId } = foundRow(
      await everyCompanyDb(db).query.teamsCompanies.findFirst({ where: { address: company } }),
    );

    const client = systemDb(db, organizationId);

    await client.insert(tables.teamsPeople).values([
      { approvedAt: new Date(), email: anEmail(), name: "Noah Reyes" },
      { email: anEmail(), name: "Somebody who asked" },
    ]);

    await expect(see()).resolves.toMatchObject({
      data: { course: null, need, others: { names: ["Noah Reyes"], total: 1 } },
    });

    await client
      .insert(tables.teamsAssignments)
      .values({ kind: "task", words: "Bring your badge" });

    await expect(see()).resolves.toMatchObject({ data: null, status: "ready" });
  });

  it("keeps each setting changed, who changed it, and what it was", async () => {
    const user = await provenUser({ name: "Maya Torres" });
    const opened = await signedInAs(user.id, () => openCompany(finch()));
    const company = opened.status === "opened" ? opened.address : "";

    await signedInAs(user.id, async () => {
      await expect(
        changeTeams(changeCompanySettings, {
          company,
          input: { city: "Buffalo", name: "Finch Home", wordsItUses: ["guests"] },
        }),
      ).resolves.toMatchObject({ status: "ready" });

      await expect(askTeams(readCompanySettings, { company, input: {} })).resolves.toMatchObject({
        data: { city: "Buffalo", country: "US", name: "Finch Home", wordsItUses: ["guests"] },
      });
    });

    // Bills count their days by it, the ones already sent too.
    const moved = { company, input: { timeZone: "Europe/London" } as object };

    await expect(
      signedInAs(user.id, () => changeTeams(changeCompanySettings, moved)),
    ).resolves.toMatchObject({ status: "invalid" });

    const history = await everyCompanyDb(db).query.teamsHistories.findFirst({
      orderBy: { createdAt: "desc" },
      where: { company: { address: company }, what: "changeCompanySettings" },
    });

    expect(history).toMatchObject({
      after: { city: "Buffalo", name: "Finch Home", wordsItUses: ["guests"] },
      before: { wordsItUses: [] },
      by: "person",
      personName: "Maya Torres",
    });
  });
});
