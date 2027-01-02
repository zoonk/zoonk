import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addPerson } from "../_test-utils/add-person";
import { makeOneSchool } from "../_test-utils/one-school";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type Account, signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { joinPeople } from "../people/join-people";
import { saveStudentEmails } from "../people/student-emails";
import { saveRole, seeRoles } from "../roles/school-roles";
import { giveRole } from "../roles/staff-roles";
import { seeClassFamilies } from "./class-families";
import { inviteFamilies, inviteStaff, seeStaffToInvite } from "./invite";
import { joinSchool, seeInvitation } from "./join-school";

const DAY_MS = 86_400_000;

async function signInNew(name = "Someone"): Promise<Account> {
  const account = await userFixture({ name });
  await signInToSchool(account);
  return account;
}

describe("an invitation", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  }, 60_000);

  beforeEach(() => {
    signOutOfSchool();
  });

  async function inviteNewPerson({
    givenName,
    role = "teacher",
  }: {
    givenName: string;
    role?: string;
  }) {
    const { classId, schoolId } = world.home;

    return world.as("principal", async () => {
      const given = await changeSchool(giveRole, {
        places: role === "teacher" ? [{ classId, classSubjectId: null }] : [],
        role,
        schoolId,
        who: { familyName: "Vale", givenName },
      });

      const personIds = given.status === "ready" ? [given.data.personId] : [];
      const answer = await changeSchool(inviteStaff, { isNew: false, personIds, schoolId });
      const [invited] = answer.status === "ready" ? answer.data.invited : [];

      if (!invited) {
        throw new Error(`Nobody was invited: ${given.status}, ${answer.status}`);
      }

      return invited;
    });
  }

  it("says who it's for and where before anything is saved, then joins the account they have", async () => {
    const { schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Iris" });
    signOutOfSchool();

    await expect(seeInvitation({ link: invited.link })).resolves.toMatchObject({
      invitation: {
        children: [],
        isIn: false,
        jobs: [{ class: { name: "6A" }, role: "teacher", subject: null }],
        needsLogin: true,
        person: "Iris Vale",
        school: { name: "Riverside Middle School" },
      },
      status: "ready",
    });

    await expect(joinSchool({ link: invited.link })).resolves.toStrictEqual({
      status: "signedOut",
    });

    const iris = await signInNew();

    await expect(
      db.$count(tables.schoolLogins, eq(tables.schoolLogins.userId, iris.id)),
    ).resolves.toBe(0);

    await expect(joinSchool({ code: invited.code.toLowerCase() })).resolves.toMatchObject({
      schoolId,
      status: "ready",
    });

    await expect(
      db.query.schoolLogins.findMany({ where: { userId: iris.id } }),
    ).resolves.toMatchObject([{ personId: invited.personId, schoolId }]);
  });

  it("opens once, whoever holds it and however many try at once", async () => {
    const invited = await inviteNewPerson({ givenName: "Omar" });
    await signInNew();

    const tries = await Promise.all(
      Array.from({ length: 6 }, () => joinSchool({ link: invited.link })),
    );

    expect(tries.filter(({ status }) => status === "ready")).toHaveLength(1);

    await signInNew("Somebody else");

    await expect(joinSchool({ link: invited.link })).resolves.toStrictEqual({ status: "used" });
    await expect(seeInvitation({ code: invited.code })).resolves.toStrictEqual({ status: "used" });
  });

  it("ends after fourteen days, and when a new one is made", async () => {
    const { schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Nell" });
    const days = (new Date(invited.until).getTime() - Date.now()) / DAY_MS;

    expect(Math.round(days)).toBe(14);

    const again = await world.as("principal", () =>
      changeSchool(inviteStaff, { isNew: true, personIds: [invited.personId], schoolId }),
    );

    const next = again.status === "ready" ? again.data.invited[0] : undefined;

    expect(next?.link).toBeDefined();

    await signInNew();

    await expect(seeInvitation({ link: invited.link })).resolves.toStrictEqual({ status: "ended" });

    await db
      .update(tables.schoolKeys)
      .set({ endsAt: new Date("2026-01-01") })
      .where(matching.schoolKeys({ personId: invited.personId, stoppedAt: { isNull: true } }));

    await expect(joinSchool({ link: next?.link ?? "" })).resolves.toStrictEqual({
      status: "ended",
    });

    // One past its end makes room for the next.
    const third = await world.as("principal", () =>
      changeSchool(inviteStaff, { isNew: false, personIds: [invited.personId], schoolId }),
    );

    expect(third).toMatchObject({ data: { invited: [{ name: "Nell Vale" }] }, status: "ready" });
  });

  it("joins a teacher's own record when the school wrote their address on both, and keeps both", async () => {
    const { classId, personId, schoolId } = world.home;
    const account = world.accounts.mathTeacher;
    const teacherId = world.staffId("mathTeacher");

    const parent = await workInSchool(schoolId, ({ db: client }) =>
      addPerson(client, {
        children: [{ childId: personId, maySee: true, relation: "mother" }],
        contacts: [{ address: account.email.toLowerCase(), channel: "email" }],
        familyName: "Duarte",
        givenName: "Marina",
        searchName: "marina duarte",
      }),
    );

    const parentId = parent?.id ?? "";

    const letters = await world.as("office", async () => {
      const seen = await askSchool(seeClassFamilies, { classId });
      const ava = seen.status === "ready" && seen.data.find(({ name }) => name === "Ava Moss");

      expect(ava).toMatchObject({
        adults: expect.arrayContaining([
          expect.objectContaining({ isIn: false, personId: parentId, relation: "mother" }),
        ]),
      });

      return changeSchool(inviteFamilies, { classId, isNew: false, personIds: [parentId] });
    });

    const code = letters.status === "ready" ? (letters.data.invited[0]?.code ?? "") : "";
    await signInToSchool(account);

    await expect(seeInvitation({ code })).resolves.toMatchObject({
      invitation: { children: [{ name: "Ava", relation: "mother" }], isIn: false },
    });

    await expect(joinSchool({ code })).resolves.toMatchObject({ schoolId, status: "ready" });

    const rows = await workInSchool(schoolId, async ({ db: client }) => ({
      children: await client.$count(
        tables.guardians,
        matching.guardians({ adultId: teacherId, childId: personId }),
      ),
      merged: await client.query.schoolPeople.findFirst({ where: { id: parentId } }),
      roles: await client.$count(
        tables.schoolRoles,
        matching.schoolRoles({ endsAt: { isNull: true }, personId: teacherId }),
      ),
    }));

    expect(rows).toMatchObject({ children: 1, merged: { mergedIntoId: teacherId }, roles: 1 });

    // The child's own history says who became their adult, where custody is read.
    const moved = await workInSchool(schoolId, ({ db: client }) =>
      client.query.schoolHistories.findFirst({
        where: { area: "custody", capability: "joinSchool", personId },
      }),
    );

    expect(moved).toMatchObject({ actorId: teacherId });

    await expect(
      db.$count(tables.schoolLogins, matching.schoolLogins({ schoolId, userId: account.id })),
    ).resolves.toBe(1);
  });

  it("gives nobody already there somebody else's children, and stays open for whom it's for", async () => {
    const { classId, personId, schoolId } = world.home;

    const mother = await workInSchool(schoolId, ({ db: client }) =>
      addPerson(client, {
        children: [{ childId: personId, maySee: true, relation: "mother" }],
        givenName: "Hana",
        searchName: "hana",
      }),
    );

    const motherId = mother?.id ?? "";

    const letters = await world.as("office", () =>
      changeSchool(inviteFamilies, {
        classId,
        inPerson: true,
        isNew: false,
        personIds: [motherId],
      }),
    );

    const link = letters.status === "ready" ? (letters.data.invited[0]?.link ?? "") : "";

    // Her letter, opened by a teacher who found it.
    await signInToSchool(world.accounts.mathTeacher);

    await expect(seeInvitation({ link })).resolves.toStrictEqual({ status: "otherPerson" });
    await expect(joinSchool({ link })).resolves.toStrictEqual({ status: "otherPerson" });

    const rows = await workInSchool(schoolId, async ({ db: client }) => ({
      adults: await client.$count(
        tables.guardians,
        matching.guardians({ adultId: motherId, childId: personId }),
      ),
      person: await client.query.schoolPeople.findFirst({ where: { id: motherId } }),
    }));

    expect(rows).toMatchObject({ adults: 1, person: { mergedIntoId: null } });

    const hana = await signInNew();

    await expect(joinSchool({ link })).resolves.toMatchObject({ schoolId, status: "ready" });

    await expect(
      db.query.schoolLogins.findMany({ where: { userId: hana.id } }),
    ).resolves.toMatchObject([{ personId: motherId }]);
  });

  it("moves nothing to the other parent when the address the school wrote is also theirs", async () => {
    const { classId, personId, schoolId } = world.home;
    const address = `home-${randomUUID()}@example.com`;

    const father = foundRow(
      await db
        .update(tables.users)
        .set({ email: address })
        .where(eq(tables.users.id, world.accounts.father.id))
        .returning(),
    );

    const mother = await workInSchool(schoolId, ({ db: client }) =>
      addPerson(client, {
        children: [{ childId: personId, maySee: true, relation: "mother" }],
        contacts: [{ address, channel: "email" }],
        familyName: "Moss",
        givenName: "Nora",
        searchName: "nora moss",
      }),
    );

    const motherId = mother?.id ?? "";

    const letters = await world.as("office", () =>
      changeSchool(inviteFamilies, { classId, isNew: false, personIds: [motherId] }),
    );

    const link = letters.status === "ready" ? (letters.data.invited[0]?.link ?? "") : "";
    await signInToSchool(father);

    await expect(seeInvitation({ link })).resolves.toStrictEqual({ status: "otherPerson" });
    await expect(joinSchool({ link })).resolves.toStrictEqual({ status: "otherPerson" });

    await expect(
      workInSchool(schoolId, ({ db: client }) =>
        client.query.schoolPeople.findFirst({
          columns: { mergedIntoId: true },
          where: { id: motherId },
          with: {
            children: { columns: { childId: true } },
            contacts: { columns: { address: true } },
          },
        }),
      ),
    ).resolves.toStrictEqual({
      children: [{ childId: personId }],
      contacts: [{ address }],
      mergedIntoId: null,
    });
  });

  it("for a parent who works there is made only by someone who may change families", async () => {
    const { personId, schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Pat", role: "finance" });

    await workInSchool(schoolId, ({ db: client }) =>
      client
        .insert(tables.guardians)
        .values({ adultId: invited.personId, childId: personId, maySee: true, relation: "father" })
        .returning()
        .then(foundRow),
    );

    const access = {
      exports: "change",
      money: "change",
      roles: "change",
      settings: "see",
    } as const;

    await world.as("principal", () =>
      changeSchool(saveRole, { access, own: null, role: "finance", schoolId }),
    );

    const invite = () =>
      changeSchool(inviteStaff, { isNew: true, personIds: [invited.personId], schoolId });

    await expect(world.as("finance", invite)).resolves.toStrictEqual({
      reason: "notYours",
      status: "refused",
    });

    await expect(world.as("principal", invite)).resolves.toMatchObject({ status: "ready" });
  });

  it("never goes to the email a child logs in with, for a parent who works there", async () => {
    const theo = ["Theo", "Park"] as const;
    const ava = ["Ava", "Park"] as const;

    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ava], subjects: ["math"] }],
      families: [{ children: [{ maySee: true, name: ava }], name: theo, relation: "father" }],
      staff: [{ name: theo, place: { inClass: "6A" }, role: "teacher" }],
    });

    const email = `ava-${school.schoolId}@example.com`;

    await ready(changeSchool(saveStudentEmails, { emails: email, personId: school.personId(ava) }));

    await school.signInAgain();

    await expect(
      changeSchool(inviteStaff, {
        emails: { [school.personId(theo)]: email },
        isNew: false,
        personIds: [school.personId(theo)],
        schoolId: school.schoolId,
      }),
    ).resolves.toStrictEqual({ reason: "studentEmail", status: "refused" });
  });

  it("gives nobody back a child they may not see, through another record of that child", async () => {
    const theo = ["Theo", "Park"] as const;
    const ava = ["Ava", "Park"] as const;
    const again = ["Ava J.", "Park"] as const;
    const account = await userFixture({ name: theo.join(" ") });

    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ava, again], subjects: ["math"] }],
      families: [{ children: [{ maySee: false, name: ava }], name: theo, relation: "father" }],
      staff: [{ email: account.email, name: theo, place: { inClass: "6A" }, role: "teacher" }],
    });

    // The office typed both of them in twice.
    const typedAgain = await school.within((client) =>
      addPerson(client, {
        children: [{ childId: school.personId(again), maySee: true, relation: "father" }],
        contacts: [{ address: account.email.toLowerCase(), channel: "email" }],
        familyName: theo[1],
        givenName: theo[0],
        searchName: theo.join(" ").toLowerCase(),
      }),
    );

    await ready(
      changeSchool(joinPeople, { otherId: school.personId(again), personId: school.personId(ava) }),
    );

    const { invited } = await ready(
      changeSchool(inviteFamilies, {
        classId: school.classId("6A"),
        isNew: false,
        personIds: [typedAgain.id],
      }),
    );

    await signInToSchool(account);

    await expect(joinSchool({ code: invited[0]?.code ?? "" })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      school.within((client) =>
        client.query.guardians.findMany({
          columns: { childId: true, maySee: true },
          where: { adultId: school.personId(theo) },
        }),
      ),
    ).resolves.toStrictEqual([{ childId: school.personId(ava), maySee: false }]);
  });

  it("typed wrong too often in a day opens nothing for that account, right or not", async () => {
    const invited = await inviteNewPerson({ givenName: "Teo" });
    signOutOfSchool();

    await expect(seeInvitation({ code: "BBBBBB" })).resolves.toStrictEqual({ status: "signedOut" });

    await signInNew();

    const wrong = await Promise.all(
      Array.from({ length: 14 }, () => seeInvitation({ code: "BBBBBB" })),
    );

    expect(wrong.map(({ status }) => status).toSorted()).toStrictEqual([
      ...Array.from({ length: 10 }, () => "notFound"),
      ...Array.from({ length: 4 }, () => "tooMany"),
    ]);

    await expect(seeInvitation({ code: invited.code })).resolves.toStrictEqual({
      status: "tooMany",
    });

    // What the email or the square holds can't be guessed, so it still opens.
    await expect(seeInvitation({ link: invited.link })).resolves.toMatchObject({ status: "ready" });
  });

  it("opens only the roles it was made for, so one given since needs a new code", async () => {
    const { schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Rui", role: "finance" });

    await world.as("principal", () =>
      changeSchool(giveRole, { role: "principal", schoolId, who: { personId: invited.personId } }),
    );

    await signInNew();

    await expect(seeInvitation({ link: invited.link })).resolves.toStrictEqual({ status: "ended" });
    await expect(joinSchool({ code: invited.code })).resolves.toStrictEqual({ status: "ended" });

    const next = await world.as("principal", () =>
      changeSchool(inviteStaff, { isNew: false, personIds: [invited.personId], schoolId }),
    );

    const code = next.status === "ready" ? (next.data.invited[0]?.code ?? "") : "";

    expect(code).not.toBe(invited.code);

    await signInNew();

    await expect(joinSchool({ code })).resolves.toMatchObject({ schoolId, status: "ready" });
  });

  it("is only for the staff who can't sign in yet, and made up for nobody", async () => {
    const { schoolId } = world.home;
    const waiting = await inviteNewPerson({ givenName: "Wren" });

    const staff = await world.as("principal", () => askSchool(seeStaffToInvite, { schoolId }));
    const people = staff.status === "ready" ? staff.data : [];

    expect(people.find(({ personId }) => personId === waiting.personId)).toMatchObject({
      jobs: [{ class: { name: "6A" }, role: "teacher" }],
      name: "Wren Vale",
      until: waiting.until,
    });

    expect(people.map(({ personId }) => personId)).not.toContain(world.staffId("homeroom"));

    const others = await world.as("principal", () =>
      changeSchool(inviteStaff, {
        isNew: false,
        personIds: [world.staffId("homeroom"), world.home.personId, randomUUID()],
        schoolId,
      }),
    );

    expect(others).toMatchObject({ data: { invited: [] }, status: "ready" });

    const roles = await world.as("principal", () => askSchool(seeRoles, { schoolId }));
    const teachers = roles.status === "ready" ? roles.data.roles[0] : undefined;

    expect(teachers?.people.find(({ name }) => name === "Wren Vale")).toMatchObject({
      hasLogin: false,
    });
  });
});
