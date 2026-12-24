import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { askFamilyCode, passFamilyCode } from "./family-code";
import { listChildren } from "./list-children";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const seeChildren = async () => {
  const seen = await askSchool(listChildren, {});
  return seen.status === "ready" ? seen.data.map(({ id }) => id) : seen.status;
};

describe("the code that opens a family's page", () => {
  let world: SchoolWorld;
  let mail: FakeChannel;

  const atHome = (run: (db: SchoolsDb) => Promise<unknown>) =>
    workInSchool(world.home.schoolId, ({ db }) => run(db));

  async function findMother() {
    const contact = await workInSchool(world.home.schoolId, ({ db }) =>
      db.contact.findFirst({ where: { address: world.accounts.mother.email.toLowerCase() } }),
    );

    return { adultId: contact?.personId ?? "", contactId: contact?.id ?? "" };
  }

  const codeSent = () =>
    /\d{6}/u.exec(mail.to(world.accounts.mother.email.toLowerCase()).at(-1)?.title ?? "")?.[0] ??
    "";

  const pass = (code: string, joinsAccount = false) =>
    passFamilyCode({ code, joinsAccount, link: world.link });

  beforeAll(async () => {
    world = await makeSchoolWorld();
  }, 60_000);

  beforeEach(async () => {
    const { adultId, contactId } = await findMother();

    await prisma.verification.deleteMany({ where: { identifier: { endsWith: contactId } } });

    await atHome(async (db) => {
      await db.contact.update({ data: { stoppedAt: null }, where: { id: contactId } });
      await db.guardian.updateMany({ data: { maySee: true }, where: { adultId } });
    });

    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);
    signOutOfSchool();
  });

  it("goes to the family's own address, and opens every child they may see", async () => {
    const asked = await askFamilyCode(world.link);

    expect(asked).toMatchObject({ status: "sent" });
    expect(JSON.stringify(asked)).not.toContain(world.accounts.mother.email);
    expect(JSON.stringify(mail.sent)).not.toContain("Ava");

    const passed = await pass(codeSent());

    if (passed.status !== "ready") {
      throw new Error(passed.status);
    }

    vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: passed.token }));

    await expect(seeChildren()).resolves.toStrictEqual([world.home.personId]);

    // Taken from her an hour ago, the same phone shows nothing.
    await atHome((db) =>
      db.guardian.updateMany({ data: { maySee: false }, where: { childId: world.home.personId } }),
    );

    await expect(seeChildren()).resolves.not.toContain(world.home.personId);

    signOutOfSchool();

    await expect(askFamilyCode(world.link)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("can't be guessed: five wrong end it, however many try at once", async () => {
    await askFamilyCode(world.link);
    const right = codeSent();
    const wrong = right === "111111" ? "222222" : "111111";
    const tries = await Promise.all(Array.from({ length: 8 }, () => pass(wrong)));

    expect(tries.every(({ status }) => status === "gone" || status === "wrong")).toBe(true);

    await expect(pass(right)).resolves.toStrictEqual({ status: "gone" });
  });

  it("isn't sent to an address that said stop, even to whoever kept the link", async () => {
    await atHome((db) => db.contact.updateMany({ data: { stoppedAt: new Date() } }));

    await expect(askFamilyCode(world.link)).resolves.toStrictEqual({ status: "notFound" });

    expect(mail.sent).toStrictEqual([]);
  });

  it("asks a signed-in adult whether that's them before any child goes to their account", async () => {
    await askFamilyCode(world.link);
    const code = codeSent();
    const account = await userFixture({ name: "Maya M." });
    await signInToSchool(account);

    // Whoever adds a phone to a principal who's also a mother doesn't become the principal with it.
    const { adultId, contactId } = await findMother();

    const role = await workInSchool(world.home.schoolId, ({ db }) =>
      db.schoolRole.create({
        data: { personId: adultId, reach: "school", role: "principal", startsAt: new Date(0) },
      }),
    );

    await expect(pass(code, true)).resolves.toStrictEqual({ status: "notFound" });
    await expect(seeChildren()).resolves.toStrictEqual([]);

    await atHome((db) => db.schoolRole.delete({ where: { id: role?.id ?? "" } }));

    await prisma.verification.deleteMany({ where: { identifier: { contains: contactId } } });

    await askFamilyCode(world.link);

    const again = codeSent();

    await expect(pass(again)).resolves.toStrictEqual({
      name: account.name,
      status: "adultSignedIn",
    });

    await expect(seeChildren()).resolves.toStrictEqual([]);
    await expect(pass(again, true)).resolves.toStrictEqual({ status: "joined" });
    await expect(seeChildren()).resolves.toStrictEqual([world.home.personId]);
  });

  it("never gives another adult of the family the record of whom the message went to", async () => {
    const { adultId } = await findMother();
    await askFamilyCode(world.link);
    const code = codeSent();
    await signInToSchool(world.accounts.father);

    await expect(pass(code, true)).resolves.toStrictEqual({
      name: "Frank Moss",
      status: "otherPerson",
    });

    await expect(seeChildren()).resolves.toStrictEqual([]);

    const mother = await workInSchool(world.home.schoolId, ({ db }) =>
      db.schoolPerson.findUnique({ include: { children: true }, where: { id: adultId } }),
    );

    expect(mother).toMatchObject({
      children: [{ childId: world.home.personId }],
      mergedIntoId: null,
    });

    signOutOfSchool();

    await expect(pass(code)).resolves.toMatchObject({ status: "ready" });
  });
});
