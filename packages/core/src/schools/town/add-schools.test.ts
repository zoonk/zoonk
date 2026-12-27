import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Account, asAccount, signInToSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { withinSchool } from "../_test-utils/within-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { joinSchool } from "../invitations/join-school";
import { seeTownResults } from "../results/see-town";
import { askToJoin } from "../schools/ask-to-join";
import { openSchool } from "../schools/open-school";
import { writeSchool } from "../seed/write-school";
import { addTownSchools } from "./add-schools";
import { addSchoolsToTown, answerTownAsk, leaveOwnTown, letGoOfSchool } from "./change-town";
import { findTownSchools } from "./find-schools";
import { inviteTownLeaders } from "./invite-leaders";
import { listTownSchools } from "./list-town-schools";
import { seeTown } from "./see-town";
import { seeTownSchool } from "./see-town-school";
import { seeTownStart } from "./town-start";

const PLACE = { place: "US-TX", timeZone: "America/Chicago", year: 2026 } as const;

/** The official list of a town of its own, so no other test's schools are in it. */
async function addList(count: number, place = "US-TX") {
  const town = `Vale ${randomUUID().slice(0, 8)}`;

  const rows = Array.from({ length: count }, (_, index) => ({
    authority: town,
    id: randomUUID(),
    isPublic: true,
    name: `School ${index + 1}`,
    number: String(index),
    place,
    searchName: `school ${index + 1} ${town.toLowerCase()} tx`,
    town: `${town}, TX`,
  }));

  await db.insert(tables.officialSchools).values(rows);
  return { ids: rows.map(({ id }) => id), town };
}

async function makeOffice({
  confirmed = true,
  hasPlan = false,
  name = "Vale schools",
}: { confirmed?: boolean; hasPlan?: boolean; name?: string } = {}) {
  const key = randomUUID();
  const account = await userFixture({ name: "Tess Moreau" });

  const townId = await writeSchool({
    ...PLACE,
    classes: [],
    confirmed,
    contract: hasPlan ? undefined : null,
    key,
    kind: "network",
    name,
    staff: [
      {
        email: account.email,
        name: ["Tess", "Moreau"],
        place: { network: true },
        role: "townOffice",
      },
    ],
  });

  const act = <T>(run: () => Promise<T>) => asAccount(account, run);

  return {
    act,
    add: (officialSchoolIds: readonly string[], names: readonly string[] = []) =>
      act(() =>
        addSchoolsToTown({
          names: [...names],
          officialSchoolIds: [...officialSchoolIds],
          schoolId: townId,
        }),
      ),
    email: account.email,
    key,
    letGo: (insideId: string) => act(() => letGoOfSchool({ insideId, schoolId: townId })),
    list: () => act(() => ready(askSchool(listTownSchools, { schoolId: townId }))),
    start: () => act(() => ready(askSchool(seeTownStart, { schoolId: townId }))),
    townId,
  };
}

/** A town with one school nobody is in yet. */
async function addOne() {
  const { ids } = await addList(1);
  const office = await makeOffice();
  await office.add(ids);
  const { waiting } = await office.start();
  return { id: waiting[0]?.id ?? "", ids, office };
}

/** Somebody who opened the school on their own, as anybody can. */
async function openAlone(officialSchoolId: string, { apart = false } = {}) {
  const account = await userFixture({ name: "Rosa Lira" });

  const opened = await asAccount(account, () =>
    openSchool({
      apart,
      from: "list",
      key: randomUUID(),
      officialSchoolId,
      timeZone: PLACE.timeZone,
    }),
  );

  if (opened.status !== "opened") {
    throw new Error(`The school didn't open: ${opened.status}`);
  }

  return { account, schoolId: opened.schoolId };
}

const answer = (account: Account, input: Parameters<typeof answerTownAsk>[0]) =>
  asAccount(account, () => answerTownAsk(input));

const findSchool = (id: string) => db.query.schools.findFirst({ where: { id } });

const historyOf = (schoolId: string) =>
  withinSchool(schoolId, async (client) => {
    const rows = await client.query.schoolHistories.findMany({ orderBy: { createdAt: "asc" } });
    return rows.map(({ capability }) => capability);
  });

const sentTo = (email: string) =>
  vi
    .mocked(sendEmail)
    .mock.calls.map(([mail]) => mail)
    .filter(({ to }) => to === email);

/** What opens each invitation somebody got by email. */
const linksTo = (email: string) =>
  sentTo(email).flatMap(
    ({ htmlBody }) => /\/join#(?<link>[\w-]+)/u.exec(htmlBody ?? "")?.groups?.link ?? [],
  );

const refused = (reason: string) => ({ reason, status: "refused" });

describe("a town brings its own schools", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockReset();
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("adds a list's schools and typed ones once, however many times and at once it's sent", async () => {
    const { ids } = await addList(12);
    const office = await makeOffice();

    const answers = await Promise.all([
      office.add(ids, ["Hill Road School"]),
      office.add(ids, ["hill road school "]),
    ]);

    const added = answers.map((one) => (one.status === "ready" ? one.data.added : null));

    expect(new Set(added)).toStrictEqual(new Set([0, 13]));

    await expect(office.add(ids, ["Hill Road School"])).resolves.toStrictEqual({
      data: { added: 0, asked: 0 },
      status: "ready",
    });

    // A town with no plan still sees them all, waiting for somebody to run them.
    const { waiting } = await office.start();

    expect(waiting).toHaveLength(13);
  });

  it("is only for a town our team confirmed, in its own country, by its own office", async () => {
    const { ids } = await addList(2);
    const abroad = await addList(1, "BR-SC");
    const unconfirmed = await makeOffice({ confirmed: false });
    const office = await makeOffice();
    const other = await makeOffice();

    await expect(unconfirmed.add(ids)).resolves.toStrictEqual(refused("notConfirmed"));
    await expect(unconfirmed.add([], ["Hill"])).resolves.toStrictEqual(refused("notConfirmed"));
    await expect(office.add(abroad.ids)).resolves.toStrictEqual(refused("notFound"));
    await expect(office.add([randomUUID()])).resolves.toStrictEqual(refused("notFound"));

    await expect(
      other.act(() =>
        addSchoolsToTown({ names: [], officialSchoolIds: ids, schoolId: office.townId }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      db.$count(tables.schools, eq(tables.schools.parentId, unconfirmed.townId)),
    ).resolves.toBe(0);
  });

  it("finds the town's own public schools by the office's name, and says which are taken", async () => {
    const { ids, town } = await addList(4);
    const [first = "", second = "", third = ""] = ids;
    const office = await makeOffice({ name: `${town} schools` });
    const other = await makeOffice();
    await office.add([first]);
    await openAlone(second);
    await other.add([third]);

    const find = (typed: string) =>
      office.act(() =>
        ready(askSchool(findTownSchools, { inTown: null, schoolId: office.townId, typed })),
      );

    await expect(find("")).resolves.toMatchObject({
      hasList: true,
      inTown: `${town}, TX`,
      schools: [
        { name: "School 1", state: "here" },
        { name: "School 2", state: "opened" },
        { name: "School 3", state: "elsewhere" },
        { name: "School 4", state: "free" },
      ],
    });

    // Somebody looks for one in the next town.
    const next = await addList(1);

    await expect(find(`school ${next.town}`)).resolves.toMatchObject({
      inTown: null,
      schools: [{ id: next.ids[0], state: "free" }],
    });

    await expect(find(next.town)).resolves.toMatchObject({
      towns: [{ count: 1, name: `${next.town}, TX` }],
    });
  });

  it("only asks a school that somebody opened, and reads nothing of it until its yes", async () => {
    const { ids } = await addList(1);
    const [lineId = ""] = ids;
    const office = await makeOffice();
    const { account, schoolId } = await openAlone(lineId);

    const asked = { data: { added: 0, asked: 1 }, status: "ready" };
    const nothing = { data: { added: 0, asked: 0 }, status: "ready" };
    const answers = await Promise.all([office.add(ids), office.add(ids)]);

    expect(answers).toStrictEqual(expect.arrayContaining([asked, nothing]));
    expect(sentTo(account.email)).toHaveLength(1);

    await expect(office.start()).resolves.toMatchObject({
      asks: [{ name: "School 1", saidNo: false }],
      hasSchools: false,
    });

    await expect(
      office.act(() => askSchool(seeTownSchool, { insideId: schoolId, schoolId: office.townId })),
    ).resolves.not.toHaveProperty("data.name");

    await expect(findSchool(schoolId)).resolves.toMatchObject({ parentId: null });

    // Nobody but whoever leads the school answers, and only a town that asked.
    const yes = { isYes: true, schoolId, townId: office.townId };

    await expect(office.act(() => answerTownAsk(yes))).resolves.toStrictEqual({
      status: "notFound",
    });

    const stranger = await makeOffice();

    await expect(answer(account, { ...yes, townId: stranger.townId })).resolves.toStrictEqual({
      reason: "answered",
      status: "refused",
    });

    const said = await Promise.all([answer(account, yes), answer(account, yes)]);

    expect(said.map(({ status }) => status)).toStrictEqual(["ready", "ready"]);

    await expect(findSchool(schoolId)).resolves.toMatchObject({ parentId: office.townId });
    await expect(office.list()).resolves.toMatchObject({ schools: [{ id: schoolId }] });
    await expect(office.start()).resolves.toMatchObject({ asks: [], hasSchools: true });

    // The town has no plan, and still opens the results of a school that tries for itself.
    await expect(
      office.act(() =>
        askSchool(seeTownResults, { insideId: schoolId, schoolId: office.townId, source: null }),
      ),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(historyOf(schoolId)).resolves.toStrictEqual(
      expect.arrayContaining(["askedByTown", "answerTown"]),
    );

    await expect(historyOf(office.townId)).resolves.toStrictEqual(
      expect.arrayContaining(["addTownSchools", "schoolJoinedTown"]),
    );
  });

  it("never asks again after a no, and the school can still say yes", async () => {
    const { ids } = await addList(1);
    const [lineId = ""] = ids;
    const office = await makeOffice();
    const { account, schoolId } = await openAlone(lineId);
    const pair = { schoolId, townId: office.townId };
    await office.add(ids);

    await expect(answer(account, { isYes: false, ...pair })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(office.add(ids)).resolves.toMatchObject({ data: { added: 0, asked: 0 } });
    expect(sentTo(account.email)).toHaveLength(1);

    await expect(office.start()).resolves.toMatchObject({ asks: [{ saidNo: true }] });

    await expect(
      asAccount(account, () => ready(askSchool(seeTown, { schoolId }))),
    ).resolves.toMatchObject({ asks: [{ askedByName: "Tess Moreau", saidNo: true }], town: null });

    await expect(answer(account, { isYes: true, ...pair })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(findSchool(schoolId)).resolves.toMatchObject({ parentId: office.townId });
  });

  it("gives a school to one of two towns that asked", async () => {
    const { ids } = await addList(1);
    const [lineId = ""] = ids;
    const [one, two] = await Promise.all([makeOffice(), makeOffice()]);
    const { account, schoolId } = await openAlone(lineId);
    await one.add(ids);
    await two.add(ids);

    const said = await Promise.all(
      [one, two].map(({ townId }) => answer(account, { isYes: true, schoolId, townId })),
    );

    expect(said.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

    const school = foundRow(await findSchool(schoolId));

    expect([one.townId, two.townId]).toContain(school.parentId);

    await expect(db.query.schoolTownAsks.findMany({ where: { schoolId } })).resolves.toHaveLength(
      0,
    );
  });

  it("keeps a no it said to one town after it joins another and leaves", async () => {
    const { ids } = await addList(1);
    const [no, yes] = await Promise.all([makeOffice(), makeOffice()]);
    const { account, schoolId } = await openAlone(ids[0] ?? "");
    await no.add(ids);
    await answer(account, { isYes: false, schoolId, townId: no.townId });
    await yes.add(ids);
    await answer(account, { isYes: true, schoolId, townId: yes.townId });
    await asAccount(account, () => leaveOwnTown({ schoolId, townId: yes.townId }));

    await expect(no.add(ids)).resolves.toMatchObject({ data: { added: 0, asked: 0 } });
    await expect(yes.add(ids)).resolves.toMatchObject({ data: { added: 0, asked: 0 } });
  });

  it("lets nobody who is in the office only for a while name a principal", async () => {
    const { id, office } = await addOne();

    await withinSchool(office.townId, (client) =>
      client.update(tables.schoolRoles).set({ endsAt: new Date("2099-01-01") }),
    );

    await expect(
      office.act(() => inviteTownLeaders([{ email: null, name: "Rosa Lira", schoolId: id }])),
    ).resolves.toStrictEqual({ data: { invited: [], skipped: [id] }, status: "ready" });
  });

  it("invites a principal who comes in and runs the school, and nobody after them", async () => {
    const { ids } = await addList(3);
    const office = await makeOffice();
    await office.add(ids);
    const { waiting } = await office.start();
    const [first, second] = waiting;
    const principal = await userFixture({ name: "Rosa Lira" });

    const invite = (name = "Rosa Lira") =>
      office.act(() =>
        inviteTownLeaders([
          { email: principal.email, name, schoolId: first?.id ?? "" },
          { email: null, name: "Davi Prado", schoolId: second?.id ?? "" },
        ]),
      );

    const sent = await ready(invite());

    expect(sent).toMatchObject({
      // What was emailed is only in that email.
      invited: [
        { paper: null, sent: "emailed" },
        { paper: { code: expect.any(String) }, sent: "toPrint" },
      ],
      skipped: [],
    });

    expect(sentTo(principal.email)).toHaveLength(1);

    // Sent twice, each keeps the same code.
    const again = await ready(invite());

    expect(again).toStrictEqual(sent);

    const links = linksTo(principal.email);

    expect(new Set(links).size).toBe(1);

    await expect(office.start()).resolves.toMatchObject({
      waiting: [
        { invited: { email: principal.email, name: "Rosa Lira" } },
        { invited: { email: null, name: "Davi Prado" } },
        { invited: null },
      ],
    });

    await expect(
      asAccount(principal, () => joinSchool({ link: links[0] ?? "" })),
    ).resolves.toStrictEqual({ schoolId: first?.id, status: "ready" });

    await expect(ready(invite("Somebody Else"))).resolves.toMatchObject({
      invited: [{ name: "Davi Prado" }],
      skipped: [first?.id],
    });

    // The town has no plan to lend, so the school tries for itself.
    await expect(
      db.query.subscriptions.findMany({ where: { referenceId: first?.id ?? "" } }),
    ).resolves.toMatchObject([{ status: "trialing" }]);

    await expect(historyOf(first?.id ?? "")).resolves.toStrictEqual(
      expect.arrayContaining(["inviteTownLeader", "joinSchool"]),
    );
  });

  it("invites nobody to a town's own office, another town's school or one that left", async () => {
    const { ids } = await addList(2);
    const [one, other] = await Promise.all([makeOffice(), makeOffice()]);
    await one.add(ids);
    const { waiting } = await one.start();
    const schoolId = waiting[0]?.id ?? "";

    const invite = (from: typeof one, id: string) =>
      from.act(() => inviteTownLeaders([{ email: null, name: "Rosa Lira", schoolId: id }]));

    await expect(invite(one, one.townId)).resolves.toMatchObject({ data: { invited: [] } });
    await expect(invite(other, schoolId)).resolves.toMatchObject({ data: { invited: [] } });

    await one.letGo(schoolId);

    await expect(invite(one, schoolId)).resolves.toMatchObject({ data: { invited: [] } });
  });

  it("holds nobody back: a real principal opens their own, and the town's empty one gives its place", async () => {
    const { ids } = await addList(1);
    const [lineId = ""] = ids;
    const office = await makeOffice();
    await office.add(ids);
    const [empty] = (await office.start()).waiting;

    const { account, schoolId } = await openAlone(lineId, { apart: true });

    await expect(office.start()).resolves.toMatchObject({
      waiting: [{ id: empty?.id, openedApart: lineId }],
    });

    await expect(office.add(ids)).resolves.toMatchObject({ data: { added: 0, asked: 1 } });

    await expect(
      answer(account, { isYes: true, schoolId, townId: office.townId }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(findSchool(empty?.id ?? "")).resolves.toBeUndefined();
    await expect(office.list()).resolves.toMatchObject({ schools: [{ id: schoolId }] });
  });

  it("hears from whoever says they work at a school it added", async () => {
    const { id, office } = await addOne();
    const somebody = await userFixture({ name: "Rosa Lira" });

    await asAccount(somebody, () => askToJoin({ schoolId: id }));

    expect(sentTo(office.email)).toHaveLength(1);

    await expect(office.start()).resolves.toMatchObject({
      waiting: [{ asked: { email: somebody.email, name: "Rosa Lira" } }],
    });
  });

  it("lets go of one nobody was ever in, unless somebody comes in at that very moment", async () => {
    const { id, office } = await addOne();

    const { invited } = await ready(
      office.act(() => inviteTownLeaders([{ email: null, name: "Rosa Lira", schoolId: id }])),
    );

    const principal = await userFixture({ name: "Rosa Lira" });
    const code = invited[0]?.paper?.code ?? "";

    // Whichever comes first, nobody is left in a school that's gone.
    const [ended, joined] = await Promise.all([
      office.letGo(id),
      asAccount(principal, () => joinSchool({ code })),
    ]);

    expect(ended.status).toBe("ready");

    const left = await findSchool(id);

    expect(Boolean(left)).toBe(joined.status === "ready");
    expect(left?.parentId ?? null).toBeNull();
  });

  it("leaves a school added by mistake free for whoever runs it", async () => {
    const { id, ids, office } = await addOne();
    await office.letGo(id);

    await expect(office.start()).resolves.toMatchObject({ hasSchools: false, waiting: [] });
    await expect(openAlone(ids[0] ?? "")).resolves.toHaveProperty("schoolId");
  });

  it("is held to it by the database too: a town asks only for itself, and can't undo a no", async () => {
    const { ids } = await addList(1);

    const [town, other, unconfirmed] = await Promise.all([
      makeOffice(),
      makeOffice(),
      makeOffice({ confirmed: false }),
    ]);

    const { account, schoolId } = await openAlone(ids[0] ?? "");
    const ask = { askedByName: "Tess Moreau", schoolId };

    const write = (asId: string, townId: string) =>
      withinSchool(asId, (client) =>
        client.insert(tables.schoolTownAsks).values({ ...ask, townId }),
      );

    await expect(write(town.townId, other.townId)).rejects.toThrow();
    await expect(write(unconfirmed.townId, unconfirmed.townId)).rejects.toThrow();
    await expect(write(schoolId, town.townId)).rejects.toThrow();

    await town.add(ids);
    await answer(account, { isYes: false, schoolId, townId: town.townId });

    await withinSchool(town.townId, async (client) => {
      await client.delete(tables.schoolTownAsks);
      await client.update(tables.schoolTownAsks).set({ refusedAt: null });
    });

    await expect(db.query.schoolTownAsks.findMany({ where: { schoolId } })).resolves.toMatchObject([
      { refusedAt: expect.any(Date), townId: town.townId },
    ]);
  });

  it("leaves a school that was let go, or left, with everything it had and days to pick a plan", async () => {
    const office = await makeOffice({ hasPlan: true });
    const principal = await userFixture({ name: "Paula Nadar" });

    const write = (name: string) =>
      writeSchool({
        ...PLACE,
        classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
        confirmed: false,
        key: randomUUID(),
        name,
        parentKey: office.key,
        staff: [{ email: principal.email, name: ["Paula", "Nadar"], role: "principal" }],
      });

    const [first, second] = [await write("Riverside"), await write("Hilltop")];
    const act = <T>(run: () => Promise<T>) => asAccount(principal, run);

    await expect(act(() => ready(askSchool(seeTown, { schoolId: first })))).resolves.toMatchObject({
      town: { confirms: true, id: office.townId, lendsPlan: true },
    });

    const leave = { schoolId: first, townId: office.townId };

    await expect(act(() => leaveOwnTown(leave))).resolves.toMatchObject({ status: "ready" });
    await expect(act(() => leaveOwnTown(leave))).resolves.toMatchObject({ reason: "answered" });
    await expect(office.letGo(second)).resolves.toMatchObject({ status: "ready" });

    await expect(office.list()).resolves.toMatchObject({ schools: [] });

    for (const schoolId of [first, second]) {
      // oxlint-disable-next-line no-await-in-loop -- One school after another.
      await expect(
        db.query.subscriptions.findMany({ where: { referenceId: schoolId } }),
      ).resolves.toMatchObject([{ status: "trialing" }]);

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(
        withinSchool(schoolId, (client) => client.$count(tables.enrollments)),
      ).resolves.toBe(1);
    }

    // One that left isn't asked again, and one the town let go of may be.
    const asks = await db.query.schoolTownAsks.findMany({ where: { townId: office.townId } });

    expect(asks).toMatchObject([{ schoolId: first }]);
  });

  it("asks for a second step before a town's schools change", async () => {
    const office = await makeOffice();

    const account = foundRow(
      await db.query.users.findFirst({ where: { schoolLogins: { schoolId: office.townId } } }),
    );

    await signInToSchool(account);

    await expect(
      changeSchool(addTownSchools, {
        names: ["Hill Road School"],
        officialSchoolIds: [],
        schoolId: office.townId,
      }),
    ).resolves.toStrictEqual({ status: "secondStepNeeded" });
  });
});
