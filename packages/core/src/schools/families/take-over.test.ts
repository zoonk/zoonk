import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type z } from "zod";
import { addPerson } from "../_test-utils/add-person";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signOutOfSchool } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { startFamilySession } from "../sessions/start-school-session";
import { answerFamilyRequest, askForAdult, seeFamily, seeFamilyRequests } from "./family-people";
import { listChildren } from "./list-children";
import { addOwnContact, askNewContact, passNewContact, removeOwnContact } from "./own-contacts";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

describe("what somebody would do to take over a family's page", { timeout: 60_000 }, () => {
  let world: SchoolWorld;
  let mail: FakeChannel;
  let childId: string;
  let schoolId: string;
  let motherId: string;
  let old: string;

  const work = () => runSchoolWork(schoolId);

  const codeAt = (address: string) =>
    /\d{6}/u.exec(mail.to(address).at(-1)?.title ?? "")?.[0] ?? "";

  const listContacts = () =>
    world.within((client) =>
      client.query.contacts.findMany({
        orderBy: { createdAt: "asc" },
        where: { personId: motherId },
      }),
    );

  /** No more messages go to the address they had. */
  const turnOffOld = () =>
    world.within((client) =>
      client
        .update(tables.contacts)
        .set({ stoppedAt: new Date() })
        .where(eq(tables.contacts.address, old)),
    );

  const asMother = <T>(act: () => Promise<T>) => world.as("mother", act);

  const ask = (wanted: z.input<typeof askForAdult.input>["ask"]) =>
    world.as("mother", () => changeSchool(askForAdult, { ask: wanted, personId: childId }));

  const readRequest = async () => {
    const seen = await world.as("office", () => askSchool(seeFamilyRequests, { schoolId }));
    return seen.status === "ready" ? (seen.data[0]?.id ?? "") : seen.status;
  };

  const answer = (who: "homeroom" | "mother" | "office", requestId: string, isYes: boolean) =>
    world.as(who, () => changeSchool(answerFamilyRequest, { isYes, personId: childId, requestId }));

  const listAdults = () =>
    world.within((client) =>
      client.query.guardians.findMany({
        orderBy: { createdAt: "asc" },
        where: { childId },
        with: { adult: { with: { logins: true } } },
      }),
    );

  beforeEach(async () => {
    world = await makeSchoolWorld();
    ({ personId: childId, schoolId } = world.home);
    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);
    old = world.accounts.mother.email.toLowerCase();

    const guardian = await world.within((client) =>
      client.query.guardians.findFirst({ where: { childId, maySee: true } }).then(foundRow),
    );

    motherId = guardian.adultId;
  }, 60_000);

  describe("with another phone or email", () => {
    const NEW = "new-one@example.com";
    const to = () => ({ address: NEW, personId: childId });

    it("changes nothing before the code that only the new one got", async () => {
      await expect(asMother(() => askNewContact(to()))).resolves.toStrictEqual({
        sentTo: "n•••@example.com",
        status: "sent",
      });

      // The code is at the new one alone, and nothing is written by asking.
      expect(mail.sent.map(({ address }) => address)).toStrictEqual([NEW]);
      // Whose child it is says which school, and nobody's page does.
      expect(mail.sent).toMatchObject([{ school: "Riverside Middle School" }]);
      await expect(listContacts()).resolves.toMatchObject([{ address: old }]);

      const right = codeAt(NEW);
      const wrong = right === "000000" ? "000001" : "000000";

      const pass = (changes: { address?: string; code?: string }) =>
        asMother(() => passNewContact({ ...to(), code: right, ...changes }));

      await expect(pass({ code: wrong })).resolves.toStrictEqual({ status: "wrong" });

      // A code for one address opens no other.
      await expect(pass({ address: "other@example.com" })).resolves.toStrictEqual({
        status: "gone",
      });

      // Nor does saying it was proved.
      const forged = await Promise.all(
        [null, "", randomUUID()].map((proof) =>
          asMother(() => changeSchool(addOwnContact, { address: NEW, personId: childId, proof })),
        ),
      );

      expect(forged).toStrictEqual(
        Array.from({ length: 3 }, () => ({ reason: "notProven", status: "refused" })),
      );

      await expect(listContacts()).resolves.toMatchObject([{ address: old }]);

      // Their child reads the inbox of their own email, and would open this page with it.
      const childs = "ava@uni.example";

      await world.within((client) =>
        client.insert(tables.studentEmails).values({ address: childs, personId: childId }),
      );

      await asMother(() => askNewContact({ ...to(), address: childs }));

      await expect(pass({ address: childs, code: codeAt(childs) })).resolves.toMatchObject({
        reason: "studentEmail",
        status: "refused",
      });

      await expect(pass({})).resolves.toMatchObject({ status: "ready" });

      await expect(listContacts()).resolves.toMatchObject([
        { address: old },
        { address: NEW, verifiedAt: expect.any(Date) },
      ]);

      // Used once.
      await expect(pass({})).resolves.toStrictEqual({ status: "gone" });
    });

    it("lets the one they had hear of it before it can be taken out, even when our worker dies", async () => {
      await asMother(() => askNewContact(to()));
      await asMother(() => passNewContact({ ...to(), code: codeAt(NEW) }));
      const [first] = await listContacts();

      const removeOld = () =>
        asMother(() =>
          changeSchool(removeOwnContact, { contactId: first?.id ?? "", personId: childId }),
        );

      await expect(removeOld()).resolves.toStrictEqual({
        reason: "tellingThem",
        status: "refused",
      });

      mail.next(old, "diesBefore");
      const { died } = await work();

      expect(died).toHaveLength(1);
      await expect(removeOld()).resolves.toMatchObject({ reason: "tellingThem" });

      await world.within((client) => client.update(tables.schoolDues).set({ dueAt: new Date() }));
      await work();

      const heard = mail.to(old);

      expect(heard).toHaveLength(1);
      expect(heard[0]?.title).toContain("n•••@example.com");
      expect(JSON.stringify(heard)).not.toContain("Ava");
      // The new one got its code and nothing else.
      expect(mail.to(NEW)).toHaveLength(1);

      // A device let in by the old one is out with it.
      const session = await startFamilySession([{ contactId: first?.id ?? "", schoolId }]);
      const token = session.status === "ready" ? session.token : "";

      const seeWithIt = async () => {
        vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));
        const seen = await askSchool(listChildren, {});
        return seen.status === "ready" ? seen.data.length : seen.status;
      };

      await expect(seeWithIt()).resolves.toBe(1);
      await expect(removeOld()).resolves.toMatchObject({ status: "ready" });
      await expect(seeWithIt()).resolves.not.toBe(1);

      await expect(
        db.$count(tables.schoolSessions, eq(tables.schoolSessions.schoolId, schoolId)),
      ).resolves.toBe(0);
    });

    it("reaches the one they had though its messages were turned off right after", async () => {
      await asMother(() => askNewContact(to()));
      await asMother(() => passNewContact({ ...to(), code: codeAt(NEW) }));

      await turnOffOld();

      // Nor can another one be added over it.
      await asMother(() => askNewContact({ ...to(), address: "second@example.com" }));

      await expect(
        asMother(() =>
          passNewContact({
            ...to(),
            address: "second@example.com",
            code: codeAt("second@example.com"),
          }),
        ),
      ).resolves.toStrictEqual({ reason: "tellingThem", status: "refused" });

      await work();

      expect(mail.to(old)).toHaveLength(1);
    });

    it("reaches the one they had though its messages were turned off before", async () => {
      await turnOffOld();

      await asMother(() => askNewContact(to()));
      await asMother(() => passNewContact({ ...to(), code: codeAt(NEW) }));
      const [first, second] = await listContacts();

      // Somebody signs in with the old one meanwhile, and the words still name the new one.
      await world.within((client) =>
        client
          .update(tables.contacts)
          .set({ verifiedAt: new Date("2099-01-01") })
          .where(eq(tables.contacts.id, first?.id ?? ""))
          .returning()
          .then(foundRow),
      );

      await work();

      expect(second?.address).toBe(NEW);
      expect(mail.to(old)).toMatchObject([{ title: expect.stringContaining("n•••@example.com") }]);
      expect(mail.to(NEW)).toHaveLength(1);
    });

    it("keeps one of two that are taken out at the same moment", async () => {
      await asMother(() => askNewContact(to()));
      await asMother(() => passNewContact({ ...to(), code: codeAt(NEW) }));
      await work();

      const contacts = await listContacts();

      const both = await Promise.all(
        contacts.map(({ id }) =>
          asMother(() => changeSchool(removeOwnContact, { contactId: id, personId: childId })),
        ),
      );

      expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);
      await expect(listContacts()).resolves.toHaveLength(1);
    });

    it("never leaves the school with nowhere to write", async () => {
      const [only] = await listContacts();

      // Nothing sends a text here, so this one can't stand in for the email.
      await world.within((client) =>
        client
          .insert(tables.contacts)
          .values({ address: "+15125550190", channel: "text", personId: motherId })
          .returning()
          .then(foundRow),
      );

      await expect(
        asMother(() =>
          changeSchool(removeOwnContact, { contactId: only?.id ?? "", personId: childId }),
        ),
      ).resolves.toStrictEqual({ reason: "lastOne", status: "refused" });
    });

    it("isn't for an adult who may not see the child, or for anybody else's child", async () => {
      await expect(world.as("father", () => askNewContact(to()))).resolves.toMatchObject({
        status: "notFound",
      });

      await expect(
        asMother(() => askNewContact({ ...to(), personId: world.homeElsewhere.personId })),
      ).resolves.toMatchObject({ status: "notFound" });

      expect(mail.sent).toStrictEqual([]);
    });
  });

  describe("with another adult", () => {
    it("adds nobody until the office says yes, once, and then only to pick the child up", async () => {
      const before = await listAdults();

      await ask({ familyName: "Vale", givenName: "Nora", relation: "aunt" });

      await expect(listAdults()).resolves.toHaveLength(before.length);

      const requestId = await readRequest();

      // Neither whoever asked nor a teacher can say yes.
      await expect(answer("mother", requestId, true)).resolves.toMatchObject({
        status: "notFound",
      });

      await expect(answer("homeroom", requestId, true)).resolves.toMatchObject({
        status: "notFound",
      });

      await expect(listAdults()).resolves.toHaveLength(before.length);

      // Two people in the office press it at once.
      const both = await Promise.all([
        answer("office", requestId, true),
        answer("office", requestId, true),
      ]);

      expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

      const after = await listAdults();
      const nora = after.at(-1);

      expect(after).toHaveLength(before.length + 1);

      expect(nora).toMatchObject({
        adult: { givenName: "Nora", logins: [] },
        getsMessages: false,
        mayPickUp: true,
        maySee: false,
      });
    });

    it("takes nobody off until the office says yes, and then they see nothing", async () => {
      const contactId = randomUUID();

      const grandmother = await world.within((client) =>
        addPerson(client, {
          children: [
            { childId, getsMessages: true, mayPickUp: true, maySee: true, relation: "grandmother" },
          ],
          contacts: [{ address: "nora@example.com", channel: "email", id: contactId }],
          givenName: "Nora",
          searchName: "nora",
        }),
      );

      signOutOfSchool();

      const started = await startFamilySession([{ contactId, schoolId }]);

      const token = started.status === "ready" ? started.token : "";

      const seeAsHer = async () => {
        vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));
        const seen = await askSchool(listChildren, {});
        return seen.status === "ready" ? seen.data.map(({ id }) => id) : seen.status;
      };

      await expect(seeAsHer()).resolves.toStrictEqual([childId]);

      await ask({ adultId: grandmother.id });

      await expect(seeAsHer()).resolves.toStrictEqual([childId]);

      // No, then asked again and yes.
      await answer("office", await readRequest(), false);

      await expect(seeAsHer()).resolves.toStrictEqual([childId]);

      await ask({ adultId: grandmother.id });
      await answer("office", await readRequest(), true);

      await expect(seeAsHer()).resolves.not.toContain(childId);

      const family = await world.as("mother", () => askSchool(seeFamily, { personId: childId }));

      expect(family.status === "ready" && family.data.adults.map(({ name }) => name)).toStrictEqual(
        ["Maya Moss"],
      );
    });
  });
});
