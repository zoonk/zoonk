import { randomUUID } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { agreed } from "../../_test-utils/agreed-contract";
import { createFakeStripe } from "../../_test-utils/fake-stripe";
import { mockAdminSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { askForContract } from "../../contracts/ask-for-contract";
import { type ContractInput } from "../../contracts/contract-terms";
import { getRequestForStaff } from "../../contracts/get-request";
import { signInToSchool } from "../_test-utils/sign-in";
import { inSchools } from "../access/in-schools";
import { readSchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { findAiPayment } from "../ai/ai-payment";
import { joinSchool } from "../invitations/join-school";
import { askToJoin } from "../schools/ask-to-join";
import { getMySchools } from "../schools/my-schools";
import { openSchool } from "../schools/open-school";
import { seededEnrollmentId, seededId, seededPersonId } from "../seed/seeded-ids";
import { writeSchool } from "../seed/write-school";
import { settleSchoolAgreement } from "./confirm-school";
import { countSchoolsUse, listSchoolsToCount } from "./count-school-use";
import { extendTrial } from "./extend-trial";
import { getCustomerUse, getSchoolCustomer } from "./get-customer";
import { giveSchoolPlan } from "./give-school-plan";
import { inviteSchoolLeaders } from "./invite-leaders";
import { listSchoolCustomers } from "./list-customers";
import { openSchoolCustomer } from "./open-customer";
import { refuseJoin } from "./refuse-join";

vi.mock("@zoonk/auth/stripe/client", () => ({ stripeClient: createFakeStripe().client }));

const TIME_ZONE = "America/Sao_Paulo";

async function addOfficialSchools(town: string, count: number): Promise<string[]> {
  const rows = Array.from({ length: count }, (_, index) => ({
    authority: town,
    id: randomUUID(),
    name: `Escola ${index + 1}`,
    number: String(index),
    place: "BR-SC",
    searchName: `escola ${index + 1} ${town}`,
    town,
  }));

  await db.insert(tables.officialSchools).values(rows);
  return rows.map(({ id }) => id);
}

function dayFromNow(days: number): string {
  return getIsoDay({ now: new Date(Date.now() + days * MS_PER_DAY), timeZone: TIME_ZONE });
}

function accept(schoolId: string) {
  return db
    .insert(tables.schoolAgreements)
    .values({
      acceptedAs: "Diretora",
      acceptedAt: new Date(),
      acceptedById: randomUUID(),
      acceptedByName: "Beatriz Nunes",
      schoolId,
      version: "2026-12",
    })
    .returning()
    .then(foundRow);
}

function open(
  input: { name?: string; officialSchoolIds: string[]; requestId?: string },
  approval?: PasskeyAssertion,
) {
  const sent = { name: null, place: null, requestId: null, timeZone: TIME_ZONE, ...input };
  return openSchoolCustomer({ approval, sent });
}

const plan = (input: Partial<ContractInput> = {}) =>
  agreed({ terms: { endsOn: dayFromNow(364), people: 1200, startsOn: dayFromNow(0) }, ...input });

async function find(search: string) {
  const list = await listSchoolCustomers({ limit: 10, offset: 0, search, view: "all" });
  return list.status === "ready" ? list.customers : [];
}

describe("a school our team sells to", () => {
  let key: Awaited<ReturnType<typeof signInStaffWithPasskey>>["key"];

  beforeEach(async () => {
    ({ key } = await signInStaffWithPasskey());
  });

  function give(schoolId: string, sent: ContractInput) {
    return withApproval(key, (approval) => giveSchoolPlan({ approval, schoolId, sent }));
  }

  function settle(agreementId: string, isTheirs: boolean) {
    return withApproval(key, (approval) =>
      settleSchoolAgreement({ agreementId, approval, isTheirs, note: "Called the school" }),
    );
  }

  it("opens a trial that ended again, until its new last day", async () => {
    const seedKey = randomUUID();
    const schoolId = seededId(seedKey, "school");

    await writeSchool({
      classes: [],
      confirmed: true,
      contract: { endsOn: dayFromNow(-3), plan: "schoolAndLessons", startsOn: dayFromNow(-33) },
      key: seedKey,
      name: "Escola Farol",
      place: "BR-SC",
      staff: [],
      timeZone: TIME_ZONE,
      year: 2026,
    });

    const contractId = seededId(seedKey, "contract");
    const readState = async () => (await readSchoolFacts(schoolId))?.plan.state;

    const extend = (lastDay: string) =>
      withApproval(key, (approval) => extendTrial({ approval, contractId, lastDay, schoolId }));

    // Whoever opened it had their own trial with another school.
    await db
      .update(tables.organizationContracts)
      .set({ spendsFromId: randomUUID() })
      .where(eq(tables.organizationContracts.id, contractId));

    await expect(readState()).resolves.toBe("readOnly");
    await expect(extend(dayFromNow(-1))).resolves.toStrictEqual({ status: "invalid" });
    await expect(extend(dayFromNow(14))).resolves.toStrictEqual({ status: "done" });
    await expect(readState()).resolves.toBe("active");

    const school = foundRow(await readSchoolFacts(schoolId));

    await expect(findAiPayment({ now: new Date(), school })).resolves.toMatchObject({
      planId: school.plan.subscriptionId,
    });
  });

  it("goes from asking to talk to 14 open schools, and one that joins later opens too", async () => {
    const town = `Vale ${randomUUID().slice(0, 8)}`;
    const officialSchoolIds = await addOfficialSchools(town, 14);

    const { id: requestId } = await askForContract({
      asked: {
        askedFor: town,
        contactEmail: `${randomUUID()}@example.test`,
        contactName: "Rute Paiva",
        contactPhone: null,
        contactRole: null,
      },
      product: "schools",
    });

    await expect(find(town)).resolves.toMatchObject([
      { id: requestId, kind: null, needs: [{ kind: "asked" }] },
    ]);

    const opened = await open({ name: town, officialSchoolIds, requestId });

    const networkId = "schoolId" in opened ? opened.schoolId : "";

    // The team's email still links to the request.
    const settled = { organizationId: networkId, status: "opened" };

    await expect(getRequestForStaff(requestId, "schools")).resolves.toStrictEqual({
      ...settled,
      isWaiting: true,
    });

    await expect(give(networkId, plan({ requestId }))).resolves.toMatchObject({ status: "given" });

    await expect(getRequestForStaff(requestId, "schools")).resolves.toStrictEqual({
      ...settled,
      isWaiting: false,
    });

    await expect(find(town)).resolves.toMatchObject([
      { id: networkId, needs: [], plan: "schoolAndLessons", schoolCount: 14, stage: "active" },
    ]);

    // Twelve hold the 1,200 that were agreed. The other two are the town's, and nobody's to charge for.
    const members = await db.query.schools.findMany({ where: { parentId: networkId } });
    const coveredIds = members.slice(0, 12).map(({ id }) => id);
    const use = { attendance: 0, messages: 0, month: "2026-12", students: 100, work: 0 };

    await db
      .update(tables.schools)
      .set({ monthlyUse: [use] })
      .where(eq(tables.schools.parentId, networkId));

    const contract = { organizationId: networkId } satisfies Filter<"organizationContracts">;

    await db
      .update(tables.organizationContracts)
      .set({ coveredIds })
      .where(matching.organizationContracts(contract));

    await expect(find(town)).resolves.toMatchObject([{ needs: [], students: 1400 }]);

    await db
      .update(tables.organizationContracts)
      .set({ coveredIds: [] })
      .where(matching.organizationContracts(contract));

    await expect(find(town)).resolves.toMatchObject([{ needs: [{ kind: "over", people: 200 }] }]);

    const [late = ""] = await addOfficialSchools(`${town} 2`, 1);

    const joined = await open({ officialSchoolIds: [late] });

    await db
      .update(tables.schools)
      .set({ parentId: networkId })
      .where(matching.schools({ id: "schoolId" in joined ? joined.schoolId : "" }));

    const schools = await db.query.schools.findMany({ where: { parentId: networkId } });
    const facts = await Promise.all(schools.map(({ id }) => readSchoolFacts(id)));

    expect(facts.map((one) => one?.plan.state)).toStrictEqual(
      Array.from({ length: 15 }, () => "active"),
    );
  });

  it("opens the school somebody already has, and never takes one from another network", async () => {
    const town = `Serra ${randomUUID().slice(0, 8)}`;
    const officialSchoolIds = await addOfficialSchools(town, 2);
    const [one = ""] = officialSchoolIds;

    const first = await open({ officialSchoolIds: [one] });
    const again = await open({ officialSchoolIds: [one] });

    expect(again).toStrictEqual(first);

    const network = { name: town, officialSchoolIds };
    const join = () => withApproval(key, (approval) => open(network, approval));

    await expect(open(network)).resolves.toMatchObject({ status: "approvalNeeded" });
    await expect(join()).resolves.toMatchObject({ status: "opened" });

    const schoolId = "schoolId" in first ? first.schoolId : "";

    await expect(
      inSchools({ read: [schoolId] }, (client) => client.query.schoolHistories.findMany()),
    ).resolves.toMatchObject([{ actorName: "", capability: "joinNetwork" }]);

    await expect(join()).resolves.toMatchObject({ status: "inAnotherNetwork" });

    await expect(db.$count(tables.schools, eq(tables.schools.name, town))).resolves.toBe(1);
  });

  it("hears from whoever finds the school we opened, instead of opening theirs without its plan", async () => {
    const town = `Praia ${randomUUID().slice(0, 8)}`;
    const officialSchoolIds = await addOfficialSchools(town, 2);
    const [officialSchoolId = ""] = officialSchoolIds;
    const network = await open({ name: town, officialSchoolIds });
    const networkId = "schoolId" in network ? network.schoolId : "";

    const { id: schoolId } = foundRow(
      await db.query.schools.findFirst({ where: { officialSchoolId, parentId: networkId } }),
    );

    const principal = await userFixture({ name: "Rosa Lira" });
    await signInToSchool(principal);
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });

    await expect(
      openSchool({ from: "list", key: randomUUID(), officialSchoolId, timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({ canOpenApart: true, isEmpty: true, schoolId, status: "taken" });

    await expect(askToJoin({ schoolId })).resolves.toStrictEqual({ status: "asked" });

    await signInStaffWithPasskey();

    await expect(find(town)).resolves.toMatchObject([
      { id: networkId, needs: [{ kind: "wantsIn" }] },
    ]);

    await expect(getSchoolCustomer(networkId)).resolves.toMatchObject({
      joins: [{ email: principal.email, name: "Rosa Lira", school: { id: schoolId } }],
    });

    await expect(refuseJoin({ schoolId, userId: randomUUID() })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(refuseJoin({ schoolId, userId: principal.id })).resolves.toStrictEqual({
      status: "done",
    });

    await expect(find(town)).resolves.toMatchObject([{ needs: [] }]);
  });

  it("invites a town's office and its principals at once, again as the same people, and never over one who's in", async () => {
    vi.mocked(sendEmail).mockClear();
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });

    const town = `Monte ${randomUUID().slice(0, 8)}`;
    const officialSchoolIds = await addOfficialSchools(town, 2);
    const network = await open({ name: town, officialSchoolIds });
    const networkId = "schoolId" in network ? network.schoolId : "";

    const schools = await db.query.schools.findMany({
      orderBy: { name: "asc" },
      where: { parentId: networkId },
    });

    const [first = "", second = ""] = schools.map(({ id }) => id);

    await db
      .update(tables.schools)
      .set({ joinAskedAt: new Date(), joinAskedById: randomUUID() })
      .where(eq(tables.schools.id, first));

    const email = `${randomUUID()}@example.test`;

    const people = [
      { email, name: "Nair Bastos", schoolId: networkId },
      { email: `${randomUUID()}@example.test`, name: "Rosa Lira", schoolId: first },
      { email: null, name: "Davi Prado", schoolId: second },
    ];

    const invite = () =>
      withApproval(key, (approval) => inviteSchoolLeaders({ approval, sent: people }));

    await expect(inviteSchoolLeaders({ sent: people })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    const sent = await invite();
    const codes = sent.status === "invited" ? sent.invited.map(({ code }) => code) : [];

    expect(sent).toMatchObject({
      invited: [{ sent: "emailed" }, { sent: "emailed" }, { sent: "toPrint" }],
      skipped: [],
    });

    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: email }));

    await expect(getSchoolCustomer(networkId)).resolves.toMatchObject({
      joins: [],
      leaders: [
        { email, isIn: false, name: "Nair Bastos", schoolId: networkId },
        { isIn: false, name: "Rosa Lira", schoolId: first },
        { email: null, isIn: false, name: "Davi Prado", schoolId: second },
      ],
    });

    await expect(invite()).resolves.toMatchObject({ invited: codes.map((code) => ({ code })) });

    // Another address, the old one again, paper and another person each get their own code.
    const other = `${randomUUID()}@example.test`;

    const changes = [
      { email: other },
      { email: people[1]?.email },
      { email: `${randomUUID()}@example.test` },
      { email: null },
      { name: "Ivo Sampaio" },
    ];

    const dead = [codes[1]];

    for (const change of changes) {
      // oxlint-disable-next-line no-await-in-loop -- Each follows the last.
      const answer = await withApproval(key, (approval) =>
        inviteSchoolLeaders({ approval, sent: [{ ...people[1], ...change }] }),
      );

      dead.push("invited" in answer ? answer.invited[0]?.code : "");
    }

    const now = dead.pop();

    expect(new Set([...dead, now]).size).toBe(changes.length + 1);

    await signInToSchool(await userFixture());

    for (const code of dead) {
      // oxlint-disable-next-line no-await-in-loop -- One account, one try at a time.
      await expect(joinSchool({ code: code ?? "" })).resolves.toStrictEqual({ status: "ended" });
    }

    const office = await userFixture({ name: "Nair Bastos" });
    await signInToSchool(office);
    const [code = ""] = codes;

    await expect(joinSchool({ code })).resolves.toStrictEqual({
      schoolId: networkId,
      status: "ready",
    });

    // She reaches the town's schools, and is in none of their rolls.
    await expect(getMySchools()).resolves.toMatchObject({
      schools: [{ id: networkId, roles: [{ role: "townOffice" }] }],
    });

    ({ key } = await signInStaffWithPasskey());

    await expect(invite()).resolves.toMatchObject({
      invited: [{ name: "Rosa Lira" }, { name: "Davi Prado" }],
      skipped: [networkId],
    });
  });

  it("confirms who answers for a school once, and only one school of each official one", async () => {
    const town = `Lago ${randomUUID().slice(0, 8)}`;
    const [officialSchoolId = ""] = await addOfficialSchools(town, 1);

    const [first = "", second = ""] = await Promise.all(
      ["a", "b"].map((name) =>
        writeSchool({
          classes: [],
          confirmed: false,
          contract: null,
          key: `${town}-${name}`,
          name: `${town} ${name}`,
          place: "BR",
          staff: [],
          timeZone: TIME_ZONE,
          year: 2026,
        }),
      ),
    );

    await db
      .update(tables.schools)
      .set({ officialSchoolId })
      .where(matching.schools({ id: { in: [first, second] } }));

    const [mine, theirs] = await Promise.all([accept(first), accept(second)]);

    await expect(find(town)).resolves.toMatchObject([
      { needs: [{ kind: "confirm" }] },
      { needs: [{ kind: "confirm" }] },
    ]);

    await expect(settle(mine.id, true)).resolves.toStrictEqual({ status: "confirmed" });
    await expect(settle(mine.id, false)).resolves.toStrictEqual({ status: "notFound" });
    await expect(settle(theirs.id, true)).resolves.toStrictEqual({ status: "alreadyConfirmed" });

    await expect(readSchoolFacts(first)).resolves.toMatchObject({
      isConfirmed: true,
      plan: { state: "none" },
    });

    await expect(settle(theirs.id, false)).resolves.toStrictEqual({ status: "refused" });
    await expect(readSchoolFacts(second)).resolves.toMatchObject({ isConfirmed: false });
  });

  it("counts what a school did without showing whose it was", async () => {
    const seed = randomUUID();
    const ana = ["Ana", "Prado"] as const;

    const id = await writeSchool({
      classes: [{ grade: "6", name: "6A", students: [ana, ["Ben", "Ito"]], subjects: ["math"] }],
      confirmed: true,
      key: seed,
      name: `Counted ${seed}`,
      place: "US-TX",
      staff: [],
      timeZone: "America/Chicago",
      year: 2026,
    });

    await workInSchool(id, ({ db: client }) =>
      client
        .insert(tables.attendanceRolls)
        .values({
          classId: seededId(seed, "class", "6A"),
          day: new Date("2026-11-16"),
          expected: [seededEnrollmentId(seed, ana)],
          takenAt: new Date("2026-11-16T14:00:00Z"),
        })
        .returning()
        .then(foundRow),
    );

    // Past midnight in Chicago on the 1st, which still closes November.
    const now = new Date("2026-12-01T06:30:00Z");

    await expect(listSchoolsToCount(now)).resolves.toContain(id);

    await countSchoolsUse({ now, schoolIds: [id] });
    await countSchoolsUse({ now, schoolIds: [id] });

    const use = await getCustomerUse({ id, months: 12 });

    expect(use).toMatchObject({
      schools: [{ months: [{ attendance: 1, month: "2026-11", students: 2, work: 0 }] }],
    });

    const customer = await getSchoolCustomer(id);

    expect(customer).toMatchObject({ status: "ready", students: 2 });

    const shown = JSON.stringify([use, customer]);

    expect(shown).not.toContain("Prado");
    expect(shown).not.toContain(seededPersonId(seed, ana));
  });

  it("shows nothing to somebody who isn't staff", async () => {
    const learner = await userFixture();
    mockAdminSession(learner.id);

    await expect(
      Promise.all([
        listSchoolCustomers({ limit: 10, offset: 0, view: "all" }),
        getSchoolCustomer(randomUUID()),
        openSchoolCustomer({ sent: {} }),
      ]),
    ).resolves.toStrictEqual([
      { status: "forbidden" },
      { status: "forbidden" },
      { status: "forbidden" },
    ]);
  });
});
