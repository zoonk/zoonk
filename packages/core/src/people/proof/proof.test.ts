import { randomUUID } from "node:crypto";
import { sendWorkEmailCode } from "@zoonk/auth/brand-claim-emails";
import { type ProfileRole, db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { mockSession } from "../../_test-utils/mock-session";
import { finishLookup, takeLookup } from "../brands/matches";
import { savePageRole } from "../profile/roles";
import { getPublicPerson } from "../public/get-public-person";
import { PEOPLE_PAGE_SIZE } from "../public/list-people";
import { answerClaimedJob, listPeopleAtWork } from "./company-answers";
import { proveWorkEmail, requestWorkEmailCode } from "./work-email";

vi.mock("../../follow-ups/follow-up-starter", () => ({ startFollowUps: vi.fn() }));
vi.mock("@zoonk/auth/brand-claim-emails", () => ({ sendWorkEmailCode: vi.fn() }));

type Company = Awaited<ReturnType<typeof brandSiteFixture>>;

function addRole(attrs: Partial<ProfileRole> & Pick<ProfileRole, "userId">) {
  return db
    .insert(tables.profileRoles)
    .values({
      isCurrent: true,
      isShown: true,
      kind: "work",
      placeName: "Harbor Machines",
      startedMonth: 3,
      startedYear: 2022,
      title: "Application engineer",
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

async function worker(profile?: Parameters<typeof personFixture>[0]) {
  const [person, company] = await Promise.all([personFixture(profile), brandSiteFixture()]);
  const role = await addRole({ organizationId: company.organization.id, userId: person.id });
  mockSession(person.id);
  return { company, person, role };
}

function addressAt({ organization }: Company, name = "lena.brandt") {
  return `${name}@${organization.domain}`;
}

function lastCode(): string {
  return vi.mocked(sendWorkEmailCode).mock.calls.at(-1)?.[0].code ?? "";
}

function otherCode(): string {
  return lastCode() === "000000" ? "000001" : "000000";
}

async function sendCode({ email, roleId }: { email: string; roleId: string }) {
  const result = await requestWorkEmailCode({ email, roleId });

  if (result.status !== "sent") {
    throw new Error(`Not sent: ${result.status}`);
  }

  return { email, id: result.id, roleId };
}

function readRole(id: string) {
  return db.query.profileRoles.findFirst({ where: { id } }).then(foundRow);
}

describe("a job proved with a work email", () => {
  beforeEach(() => {
    vi.mocked(sendWorkEmailCode).mockReset();
  });

  it("proves the link on every job there without confirming a title", async () => {
    const { company, person, role } = await worker();
    const { id: organizationId, slug } = company.organization;

    const older = await addRole({
      isCurrent: false,
      organizationId,
      title: "Intern",
      userId: person.id,
    });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ brand: { slug } }],
    });

    const sent = await sendCode({ email: addressAt(company).toUpperCase(), roleId: role.id });

    await expect(proveWorkEmail({ ...sent, code: lastCode() })).resolves.toMatchObject({
      status: "saved",
    });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ brand: { slug }, roles: [{ isConfirmed: false }, { isConfirmed: false }] }],
    });

    await expect(readRole(older.id)).resolves.toMatchObject({ emailProvedAt: expect.any(Date) });
  });

  it("takes three tries at a code, once", async () => {
    const { company, role } = await worker();
    const sent = await sendCode({ email: addressAt(company), roleId: role.id });
    const wrong = { ...sent, code: otherCode() };

    await expect(proveWorkEmail(wrong)).resolves.toStrictEqual({ status: "wrong" });
    await expect(proveWorkEmail(wrong)).resolves.toStrictEqual({ status: "wrong" });
    await expect(proveWorkEmail(wrong)).resolves.toStrictEqual({ status: "wrong" });

    await expect(proveWorkEmail({ ...sent, code: lastCode() })).resolves.toStrictEqual({
      status: "expired",
    });

    const again = await sendCode({ email: addressAt(company), roleId: role.id });

    await expect(proveWorkEmail({ ...again, code: lastCode() })).resolves.toMatchObject({
      status: "saved",
    });

    await expect(proveWorkEmail({ ...again, code: lastCode() })).resolves.toStrictEqual({
      status: "expired",
    });
  });

  it("never sends one to another domain, a shared inbox, or for a company nobody runs", async () => {
    const { company, person, role } = await worker();
    const unclaimed = await brandSiteFixture({ site: { claimedAt: null } });
    const theirs = await addRole({ organizationId: unclaimed.organization.id, userId: person.id });
    const typed = await addRole({ userId: person.id });
    const roleId = role.id;

    const refused = await Promise.all([
      requestWorkEmailCode({ email: "lena@example.com", roleId }),
      requestWorkEmailCode({ email: addressAt(company, "support"), roleId }),
      requestWorkEmailCode({ email: `lena@mail.${company.organization.domain}`, roleId }),
      requestWorkEmailCode({ email: addressAt(unclaimed), roleId: theirs.id }),
      requestWorkEmailCode({ email: addressAt(company), roleId: typed.id }),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual([
      "address",
      "address",
      "address",
      "notFound",
      "notFound",
    ]);

    expect(sendWorkEmailCode).not.toHaveBeenCalled();
  });

  it("is worth nothing to somebody else, or at another company", async () => {
    const [mine, theirs] = [await worker(), await worker()];
    mockSession(mine.person.id);
    const sent = await sendCode({ email: addressAt(mine.company), roleId: mine.role.id });
    const code = lastCode();

    mockSession(theirs.person.id);

    await expect(proveWorkEmail({ ...sent, code })).resolves.toStrictEqual({ status: "notFound" });

    await expect(proveWorkEmail({ ...sent, code, roleId: theirs.role.id })).resolves.toStrictEqual({
      status: "expired",
    });

    await expect(readRole(theirs.role.id)).resolves.toMatchObject({ emailProvedAt: null });
  });

  it("stops mailing one address after a few codes in a day", async () => {
    const { company, role } = await worker();
    const ask = { email: addressAt(company), roleId: role.id };

    for (let count = 0; count < 5; count += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each code is asked for after the last one.
      await sendCode(ask);
    }

    await expect(requestWorkEmailCode(ask)).resolves.toStrictEqual({ status: "mailLimited" });
  });
});

const ANSWER = {
  ended: null,
  isCurrent: true,
  started: { month: 3, year: 2022 },
  title: "Application engineer",
} as const;

async function signInTeam({ organization }: Company, role: "admin" | "member" = "admin") {
  const { user } = await brandMemberFixture({ organizationId: organization.id, role });
  await signInAs(user);
  return user;
}

describe("a job its company answers", () => {
  it("lists only what someone shows on a public page, to an admin of that company", async () => {
    const { company, person, role } = await worker();
    const organizationId = company.organization.id;
    const hidden = await personFixture({ profile: { publishedAt: null } });

    await Promise.all([
      addRole({ isShown: false, organizationId, title: "Hidden job", userId: person.id }),
      addRole({ organizationId, title: "Private person's job", userId: hidden.id }),
      addRole({ kind: "school", organizationId, title: "A course", userId: person.id }),
    ]);

    await signInTeam(company);

    await expect(listPeopleAtWork({ organizationId })).resolves.toMatchObject({
      jobs: [{ id: role.id, title: role.title, username: person.username }],
      status: "ready",
    });

    await signInTeam(company, "member");

    await expect(listPeopleAtWork({ organizationId })).resolves.toMatchObject({
      status: "forbidden",
    });

    await signInTeam(await brandSiteFixture());

    await expect(listPeopleAtWork({ organizationId })).resolves.toMatchObject({
      status: "notFound",
    });
  });

  it("counts everyone who works there once, past what one page lists", async () => {
    const { company, person } = await worker();
    const organizationId = company.organization.id;

    const others = await Promise.all(
      Array.from({ length: PEOPLE_PAGE_SIZE + 1 }, async () => {
        const other = await personFixture();
        await addRole({ confirmedAt: new Date(), organizationId, userId: other.id });
        return other.username;
      }),
    );

    // Proved with a work email, so they're listed while their title still waits for an answer.
    await addRole({ emailProvedAt: new Date(), organizationId, userId: person.id });
    await signInTeam(company);

    const [first, second] = await Promise.all([
      listPeopleAtWork({ organizationId }),
      listPeopleAtWork({ organizationId, page: 2 }),
    ]);

    const everyone = [person.username, ...others].toSorted();

    expect(first).toMatchObject({ count: everyone.length, pages: 2 });

    expect(
      [first, second]
        .flatMap((list) => ("onPage" in list ? list.onPage : []))
        .map(({ username }) => username)
        .toSorted(),
    ).toStrictEqual(everyone);
  });

  it("gets the company's check for the title and dates the team read, and asks no more", async () => {
    const { company, person, role } = await worker();
    const organizationId = company.organization.id;
    const admin = await signInTeam(company);
    const input = { answer: { ...ANSWER, didIt: true }, id: role.id, organizationId };

    await db
      .update(tables.profileRoles)
      .set({ title: "Chief executive" })
      .where(eq(tables.profileRoles.id, role.id));

    await expect(answerClaimedJob(input)).resolves.toStrictEqual({ status: "changed" });
    await expect(readRole(role.id)).resolves.toMatchObject({ confirmedAt: null });

    await db
      .update(tables.profileRoles)
      .set({ title: ANSWER.title })
      .where(eq(tables.profileRoles.id, role.id));

    await expect(answerClaimedJob(input)).resolves.toStrictEqual({ status: "done" });
    await expect(answerClaimedJob(input)).resolves.toMatchObject({ status: "notFound" });
    await expect(readRole(role.id)).resolves.toMatchObject({ confirmedById: admin.id });
    await expect(listPeopleAtWork({ organizationId })).resolves.toMatchObject({ jobs: [] });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ roles: [{ isConfirmed: true }] }],
    });
  });

  it("loses the company after a no, and keeps its owner's words", async () => {
    const { company, person, role } = await worker();
    const organizationId = company.organization.id;

    await db
      .update(tables.profileRoles)
      .set({ emailProvedAt: new Date() })
      .where(eq(tables.profileRoles.id, role.id));

    await signInTeam(company);

    await expect(
      answerClaimedJob({ answer: { ...ANSWER, didIt: false }, id: role.id, organizationId }),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ brand: null, name: "Harbor Machines", roles: [{ title: ANSWER.title }] }],
    });

    await expect(listPeopleAtWork({ organizationId })).resolves.toMatchObject({ jobs: [] });

    mockSession(person.id);

    const input = {
      ...ANSWER,
      kind: "work" as const,
      line: null,
      organizationId,
      placeName: role.placeName,
    };

    const id = role.id;
    await savePageRole({ id, input: { ...input, organizationId: null, placeName: randomUUID() } });
    const lookup = { key: foundRow((await readRole(id)).lookupKey), runId: randomUUID() };
    await takeLookup({ ...lookup, userId: person.id });
    await finishLookup({ ...lookup, organizationId });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ brand: null }],
    });

    await savePageRole({ id, input });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ brand: null }],
    });

    const sent = await sendCode({ email: addressAt(company), roleId: id });
    await proveWorkEmail({ ...sent, code: lastCode() });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ brand: { slug: company.organization.slug }, roles: [{ isConfirmed: false }] }],
    });
  });

  it("can't be answered by another company, or for a job nobody shows", async () => {
    const { company, role } = await worker();
    const other = await brandSiteFixture();
    await signInTeam(other);
    const answer = { ...ANSWER, didIt: true };

    await expect(
      answerClaimedJob({ answer, id: role.id, organizationId: other.organization.id }),
    ).resolves.toMatchObject({ status: "notFound" });

    await signInTeam(company);

    await expect(
      answerClaimedJob({ answer, id: randomUUID(), organizationId: company.organization.id }),
    ).resolves.toMatchObject({ status: "notFound" });
  });
});
