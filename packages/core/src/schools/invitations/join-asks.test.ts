import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool } from "../_test-utils/term-marks";
import { changeSchool } from "../access/run-school-capability";
import { askToJoin } from "../schools/ask-to-join";
import { getJoinAsks } from "./get-join-asks";
import { inviteWhoAsked } from "./invite-who-asked";
import { closeJoinAsk, takeInWhoAsked } from "./join-asks";

const { sendEmail } = vi.hoisted(() => ({
  sendEmail: vi.fn(async () => ({ data: new Response(), error: null })),
}));

vi.mock("@zoonk/mailer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  sendEmail,
}));

const TOMORROW = 25 * 60 * 60 * 1000;

describe("asking to join a school", () => {
  let school: OneSchool;

  beforeAll(async () => {
    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
      staff: [{ name: ["Omar", "Haddad"], role: "coordinator" }],
    });

    const official = foundRow(
      await db
        .insert(tables.officialSchools)
        .values({
          authority: "test",
          name: "Riverside School",
          number: school.schoolId,
          place: "US-TX",
          searchName: "riverside school",
        })
        .returning(),
    );

    await db
      .update(tables.schools)
      .set({ officialSchoolId: official.id })
      .where(eq(tables.schools.id, school.schoolId));
  });

  beforeEach(() => sendEmail.mockClear());

  afterEach(() => vi.useRealTimers());

  async function ask(name: string): Promise<Account> {
    const account = await userFixture({ name });
    await signInToSchool(account);
    await askToJoin({ schoolId: school.schoolId });
    return account;
  }

  /** What the principal sees waiting. */
  async function see() {
    await school.signInAgain();
    return getJoinAsks({ schoolId: school.schoolId });
  }

  it("waits for whoever may invite, with their account's own name and address", async () => {
    const { email } = await ask("Rita Prado");
    const [asked] = await see();

    expect(asked).toMatchObject({ alike: [], email, known: null, name: "Rita Prado" });
  });

  it("counts once a day, however often it's pressed, and again after that", async () => {
    const account = await ask("Bea Lin");
    const { schoolId } = school;
    const again = () => Promise.all([askToJoin({ schoolId }), askToJoin({ schoolId })]);
    await again();

    expect(sendEmail).toHaveBeenCalledOnce();

    vi.useFakeTimers({ now: Date.now() + TOMORROW, toFake: ["Date"] });
    await signInToSchool(account);
    await again();

    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it("never takes a name for the person: only an address the school wrote down", async () => {
    await ask("omar haddad");
    const omarId = school.personId(["Omar", "Haddad"]);
    const byName = await see();

    expect(byName.find(({ name }) => name === "omar haddad")).toMatchObject({
      alike: [{ personId: omarId }],
      known: null,
    });

    const { email } = await ask("Somebody Else");

    // Beside another address of theirs that was there before.
    await school.within((client) =>
      client
        .insert(tables.contacts)
        .values(
          ["omar@school.example", email].map((address) => ({
            address,
            channel: "email" as const,
            personId: omarId,
          })),
        ),
    );

    const byAddress = await see();

    expect(byAddress.find((one) => one.email === email)).toMatchObject({
      alike: [],
      known: { personId: omarId },
    });
  });

  it("invites nobody but whom the screen said, and only as somebody it offered", async () => {
    const account = await ask("Ines Prado");
    const { schoolId } = school;
    const asks = await see();
    const found = asks.find(({ name }) => name === "Ines Prado");
    const seen = { email: account.email, name: "Ines Prado" };
    const asked = { askId: found?.id ?? "", schoolId, seen };

    const job = {
      places: [{ classId: school.classId("6A"), classSubjectId: null }],
      role: "teacher",
    };

    const omarId = school.personId(["Omar", "Haddad"]);

    await expect(
      inviteWhoAsked({ ...asked, as: { email: account.email, personId: omarId } }),
    ).resolves.toStrictEqual({ reason: "changed", status: "refused" });

    await db
      .update(tables.users)
      .set({ name: "Paula Nadar" })
      .where(eq(tables.users.id, account.id));

    await expect(inviteWhoAsked({ ...asked, as: job })).resolves.toStrictEqual({
      reason: "changed",
      status: "refused",
    });

    await db.update(tables.users).set({ name: seen.name }).where(eq(tables.users.id, account.id));

    await expect(inviteWhoAsked({ ...asked, as: job })).resolves.toStrictEqual({
      data: { sent: true },
      status: "ready",
    });

    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: account.email }));
  });

  it("sends a listed person's invitation where the school knows them, whoever has their name", async () => {
    const account = await ask("Omar Haddad");
    const { schoolId } = school;
    const asks = await see();
    const askId = asks.find(({ email }) => email === account.email)?.id ?? "";
    const personId = school.personId(["Omar", "Haddad"]);
    const seen = { email: account.email, name: "Omar Haddad" };
    const known = "omar@riverside.example";

    const invite = (email: string | null) =>
      inviteWhoAsked({ as: { email, personId }, askId, schoolId, seen });

    sendEmail.mockClear();

    await expect(invite(null)).resolves.toStrictEqual({ reason: "changed", status: "refused" });

    await expect(invite(account.email.toUpperCase())).resolves.toStrictEqual({
      reason: "changed",
      status: "refused",
    });

    expect(sendEmail).not.toHaveBeenCalled();

    await expect(invite(known)).resolves.toStrictEqual({ data: { sent: true }, status: "ready" });

    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: known }));

    const left = await see();

    expect(left.map(({ id }) => id)).not.toContain(askId);
  });

  it("takes each in once, and leaves the list", async () => {
    await ask("Lena Vale");
    const { schoolId } = school;
    const asks = await see();
    const askId = asks.find(({ name }) => name === "Lena Vale")?.id ?? "";

    const takeIn = () =>
      changeSchool(takeInWhoAsked, {
        askId,
        places: [{ classId: school.classId("6A"), classSubjectId: null }],
        role: "teacher",
        schoolId,
        who: { familyName: "Vale", givenName: "Lena" },
      });

    const answers = await Promise.all([takeIn(), takeIn()]);

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

    const people = await school.within((client) =>
      client.$count(tables.schoolPeople, eq(tables.schoolPeople.givenName, "Lena")),
    );

    expect(people).toBe(1);

    const left = await see();

    expect(left.map(({ id }) => id)).not.toContain(askId);
  });

  it("can be turned down, and put back", async () => {
    await ask("Max Stray");
    const { schoolId } = school;
    const asks = await see();
    const askId = asks.find(({ name }) => name === "Max Stray")?.id ?? "";
    await changeSchool(closeJoinAsk, { askId, isClosed: true, schoolId });
    const closed = await see();

    expect(closed.map(({ id }) => id)).not.toContain(askId);

    await changeSchool(closeJoinAsk, { askId, isClosed: false, schoolId });
    const back = await see();

    expect(back.map(({ id }) => id)).toContain(askId);
  });
});
