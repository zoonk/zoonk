import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { addPerson } from "../_test-utils/add-person";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool } from "../access/run-school-capability";
import { YEAR_ENDED } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { askAtFamilyDoor, passFamilyDoor, takesPhones } from "./family-door";
import { listChildren } from "./list-children";

// copied-on-purpose: the family's door and the student's are two, and each is tried whole in its own file.
const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const TRIES = 5;
const CODES_A_DAY = 10;

const seeChildren = async () => {
  const seen = await askSchool(listChildren, {});
  return seen.status === "ready" ? seen.data.map(({ id }) => id).toSorted() : seen.status;
};

const inside = <T>(schoolId: string, run: (client: SchoolsDb) => Promise<T>) =>
  workInSchool(schoolId, ({ db: client }) => run(client));

/** The adult who may see a child, at whichever school. */
async function findAdult({ personId, schoolId }: { personId: string; schoolId: string }) {
  const row = await inside(schoolId, (client) =>
    client.query.guardians.findFirst({ where: { childId: personId, maySee: true } }).then(foundRow),
  );

  return row?.adultId ?? "";
}

async function addAddress(
  child: { personId: string; schoolId: string },
  address: string,
  channel: "call" | "email" | "text" = "email",
) {
  const personId = await findAdult(child);

  await inside(child.schoolId, (client) =>
    client
      .insert(tables.contacts)
      .values({ address, channel, personId })
      .returning()
      .then(foundRow),
  );
}

/** Tries a code, and keeps what it opens as this device would. */
async function pass(sent: {
  address: string;
  attemptId: string;
  code: string;
  joinsAccount?: boolean;
}) {
  const answer = await passFamilyDoor({ joinsAccount: false, ...sent });

  if (answer.status === "ready") {
    vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: answer.token }));
  }

  return answer.status;
}

/** What a copy of the table says of one, with what's its own taken out. */
const readRows = ({ address, attemptId }: { address: string; attemptId: string }) => {
  const owner = digestSecret(`family-door:${address}`);

  return db.query.verifications
    .findMany({
      orderBy: { identifier: "asc" },
      where: {
        OR: [{ identifier: { like: `%${owner}%` } }, { identifier: { like: `%${attemptId}%` } }],
      },
    })
    .then((rows) =>
      rows
        .map(({ createdAt, expiresAt, identifier, value }) => ({
          identifier: identifier.replace(owner, "owner").replace(attemptId, "attempt"),
          minutes: Math.round((expiresAt.getTime() - createdAt.getTime()) / MS_PER_MINUTE),
          value: value.replaceAll(/[0-9a-f]/gu, "x"),
        }))
        .toSorted((a, b) => (a.identifier < b.identifier ? -1 : 1)),
    );
};

const wrongFor = (code: string) => (code === "111111" ? "222222" : "111111");

describe("a family that types the phone or email their school has", { timeout: 60_000 }, () => {
  let world: SchoolWorld;
  let mail: FakeChannel;
  let texts: FakeChannel;
  let mother: string;
  let flush: () => Promise<void>;

  const ask = async (address: string, attemptId: string) => {
    const { status } = await askAtFamilyDoor({ address, attemptId });
    await flush();
    return status;
  };

  beforeEach(async () => {
    world = await makeSchoolWorld();
    mother = world.accounts.mother.email.toLowerCase();
    mail = makeFakeChannel("email");
    texts = makeFakeChannel("text");

    channels.open = new Map([
      ["email", mail.channel],
      ["text", texts.channel],
    ]);

    flush = runDeferredWork();
    signOutOfSchool();
  }, 60_000);

  it("gets one code, which opens their children at every school that has it", async () => {
    await addAddress(world.stranger, mother);
    const attemptId = randomUUID();

    await expect(ask(` ${mother.toUpperCase()} `, attemptId)).resolves.toBe("sent");

    // copied-on-purpose: the student's door says the same of its own letter.
    expect(mail.sent).toHaveLength(1);
    expect(JSON.stringify(mail.sent)).not.toContain("Ava");

    const code = mail.codeTo(mother);
    const sent = { address: mother, attemptId, code };

    // Tapped twice, it opens once.
    const both = await Promise.all([pass(sent), pass(sent)]);

    expect(both.toSorted()).toStrictEqual(["gone", "ready"]);

    await expect(seeChildren()).resolves.toStrictEqual(
      [world.home.personId, world.stranger.personId].toSorted(),
    );
  });

  it("answers an address nobody has as it does one a school has, before it looks", async () => {
    const nobody = `${randomUUID()}@example.com`;

    const walk = async (address: string) => {
      const attemptId = randomUUID();
      const guess = { address, attemptId, code: "123456" };
      const early = await pass(guess);
      const asked = await askAtFamilyDoor({ address, attemptId });
      const said: string[] = [early, asked.status];

      // What takes longer for an address a school has only starts once the answer left.
      expect(mail.to(address)).toStrictEqual([]);

      await flush();
      const wrong = wrongFor(mail.codeTo(address));

      for (let turn = 0; turn <= TRIES; turn += 1) {
        // oxlint-disable-next-line no-await-in-loop -- One guess after another, as somebody types them.
        said.push(await pass({ ...guess, code: wrong }));
      }

      for (let turn = 0; turn < CODES_A_DAY; turn += 1) {
        // oxlint-disable-next-line no-await-in-loop -- Each uses up one of the day's.
        said.push(await ask(address, randomUUID()));
      }

      return said;
    };

    const known = await walk(mother);

    expect(known).toStrictEqual([
      "gone",
      "sent",
      "wrong",
      "wrong",
      "wrong",
      "wrong",
      "gone",
      "gone",
      ...Array.from({ length: CODES_A_DAY - 1 }, () => "sent"),
      "tooMany",
    ]);

    await expect(walk(nobody)).resolves.toStrictEqual(known);

    expect(mail.to(nobody)).toStrictEqual([]);
    expect(mail.to(mother)).toHaveLength(CODES_A_DAY);

    // No address, a family's or a made-up one, is kept where codes are.
    await expect(
      db.$count(
        tables.verifications,
        matching.verifications({
          OR: [mother, nobody].map((address) => ({ identifier: { like: `%${address}%` } })),
        }),
      ),
    ).resolves.toBe(0);
  });

  it("keeps their own code while somebody else guesses at the same address", async () => {
    const [theirs, other] = [randomUUID(), randomUUID()];
    await ask(mother, theirs);
    const right = mail.codeTo(mother);
    await ask(mother, other);

    const stranger = { address: mother, attemptId: other };

    await expect(pass({ ...stranger, code: right })).resolves.toBe("wrong");

    await Promise.all(
      Array.from({ length: TRIES + 2 }, () => pass({ ...stranger, code: wrongFor(right) })),
    );

    await expect(pass({ ...stranger, code: mail.codeTo(mother) })).resolves.toBe("gone");
    await expect(pass({ address: mother, attemptId: theirs, code: right })).resolves.toBe("ready");
  });

  it("types a phone the way people there write it", async () => {
    await addAddress(world.home, "+15035550142", "text");
    await addAddress(world.stranger, "+441134960123", "call");
    const attemptId = randomUUID();

    await expect(ask("(503) 555-0142", attemptId)).resolves.toBe("sent");

    const code = texts.codeTo("+15035550142");

    // The same phone, with its country this time.
    await expect(pass({ address: "+1 503 555 0142", attemptId, code })).resolves.toBe("ready");
    await expect(seeChildren()).resolves.toStrictEqual([world.home.personId]);

    // Nothing written arrives at one on a wall, a school's or anybody's.
    await expect(ask("+44 113 496 0123", attemptId)).resolves.toBe("cantReach");
    await expect(ask("+44 113 496 0124", attemptId)).resolves.toBe("cantReach");
    await expect(ask("Maya", attemptId)).resolves.toBe("unreadable");

    expect(takesPhones()).toBe(true);

    channels.open = new Map([["email", mail.channel]]);

    expect(takesPhones()).toBe(false);

    await expect(ask("(503) 555-0142", randomUUID())).resolves.toBe("cantReach");
    await expect(ask("(503) 555-0143", randomUUID())).resolves.toBe("cantReach");
  });

  it("gets nothing at an address that said stop, or for a child they may not see", async () => {
    const father = world.accounts.father.email.toLowerCase();

    await expect(ask(father, randomUUID())).resolves.toBe("sent");

    const attemptId = randomUUID();
    await ask(mother, attemptId);
    const code = mail.codeTo(mother);

    await inside(world.home.schoolId, (client) =>
      client
        .update(tables.contacts)
        .set({ stoppedAt: new Date() })
        .where(eq(tables.contacts.address, mother)),
    );

    // Stopped between the code and typing it, it opens nothing either.
    await expect(pass({ address: mother, attemptId, code })).resolves.toBe("gone");
    await expect(ask(mother, randomUUID())).resolves.toBe("sent");

    expect(mail.sent.map(({ address }) => address)).toStrictEqual([mother]);
  });

  it("opens nothing once they're no longer a guardian, or their child left, though the school still has it", async () => {
    const { enrollmentId, personId: childId, schoolId } = world.home;
    const ended = { endsOn: new Date("2026-01-01") };

    const changes = [
      (client: SchoolsDb) =>
        client
          .update(tables.enrollments)
          .set(ended)
          .where(eq(tables.enrollments.id, enrollmentId))
          .returning()
          .then(foundRow),
      // The year ended long ago, and they never came back for the next.
      (client: SchoolsDb) =>
        client
          .update(tables.enrollments)
          .set({ ...ended, whyEnded: YEAR_ENDED })
          .where(eq(tables.enrollments.id, enrollmentId))
          .returning()
          .then(foundRow),
      (client: SchoolsDb) =>
        client.delete(tables.guardians).where(eq(tables.guardians.childId, childId)),
    ];

    for (const change of changes) {
      const attemptId = randomUUID();
      // oxlint-disable-next-line no-await-in-loop -- Each is somebody's way in, on another day.
      await ask(mother, attemptId);
      const sent = { address: mother, attemptId, code: mail.codeTo(mother) };
      mail.sent.length = 0;
      // oxlint-disable-next-line no-await-in-loop -- It changes between the code and typing it.
      await inside(schoolId, async (client) => change(client));

      // oxlint-disable-next-line no-await-in-loop -- The same one after another.
      await expect(pass(sent)).resolves.toBe("gone");
      // oxlint-disable-next-line no-await-in-loop -- The same one after another.
      await expect(ask(mother, randomUUID())).resolves.toBe("sent");

      expect(mail.sent).toStrictEqual([]);

      // oxlint-disable-next-line no-await-in-loop -- Back at school for the next one.
      await inside(schoolId, (client) =>
        client
          .update(tables.enrollments)
          .set({ endsOn: null, whyEnded: null })
          .where(eq(tables.enrollments.id, enrollmentId))
          .returning()
          .then(foundRow),
      );
    }

    await expect(
      inside(schoolId, (client) =>
        client.$count(tables.contacts, eq(tables.contacts.address, mother)),
      ),
    ).resolves.toBe(1);
  });

  it("leaves the same rows behind for both when they ask at the same second", async () => {
    const asked = [mother, `${randomUUID()}@example.com`].map((address) => ({
      address,
      attemptId: randomUUID(),
    }));

    const readBoth = () => Promise.all(asked.map((one) => readRows(one)));

    await Promise.all(asked.map((one) => askAtFamilyDoor(one)));
    const [known, unknown] = await readBoth();

    expect(known).toHaveLength(3);
    expect(unknown).toStrictEqual(known);

    await flush();

    expect(mail.sent.map(({ address }) => address)).toStrictEqual([mother]);
    await expect(readBoth()).resolves.toStrictEqual([known, known]);
  });

  /** Two adults at one address, and what the school has of each. */
  async function shareAddress() {
    const { personId: childId, schoolId } = world.home;
    const shared = `home-${randomUUID()}@example.com`;
    await addAddress(world.home, shared);

    const readRecords = () =>
      inside(schoolId, async (client) => ({
        contacts: await client.query.contacts.findMany({ orderBy: { id: "asc" } }),
        guardians: await client.query.guardians.findMany({ orderBy: { id: "asc" } }),
        people: await client.query.schoolPeople.findMany({
          columns: { id: true, mergedIntoId: true },
          orderBy: { id: "asc" },
        }),
      }));

    return { childId, readRecords, schoolId, shared };
  }

  it("never makes one person of two parents who share it, and still opens the page", async () => {
    const { childId, readRecords, shared } = await shareAddress();
    const attemptId = randomUUID();
    await ask(shared, attemptId);

    // It may even be the address of the father's own account.
    const father = foundRow(
      await db
        .update(tables.users)
        .set({ email: shared })
        .where(eq(tables.users.id, world.accounts.father.id))
        .returning(),
    );

    await signInToSchool(father);
    const sent = { address: shared, attemptId, code: mail.codeTo(shared) };

    await expect(pass(sent)).resolves.toBe("adultSignedIn");

    const before = await readRecords();

    // Nobody hears who is there before the code is right.
    await expect(pass({ ...sent, code: wrongFor(sent.code), joinsAccount: true })).resolves.toBe(
      "wrong",
    );

    await expect(passFamilyDoor({ ...sent, joinsAccount: true })).resolves.toStrictEqual({
      name: "Frank Moss",
      status: "otherPerson",
    });

    const after = await readRecords();

    expect(after?.guardians).toStrictEqual(before?.guardians);
    expect(after?.people).toStrictEqual(before?.people);

    expect(after?.contacts.map(({ id, personId }) => [id, personId])).toStrictEqual(
      before?.contacts.map(({ id, personId }) => [id, personId]),
    );

    await expect(seeChildren()).resolves.toStrictEqual([]);

    // The same code, once that account is out.
    signOutOfSchool();

    await expect(pass(sent)).resolves.toBe("ready");
    await expect(seeChildren()).resolves.toStrictEqual([childId]);
    await expect(pass(sent)).resolves.toBe("gone");
  });

  it("makes a new account the parent it's named after, not the first one at that address", async () => {
    const { schoolId, shared } = await shareAddress();

    const fatherId = await inside(schoolId, async (client) => {
      const row = foundRow(
        await client.query.guardians.findFirst({
          where: { childId: world.home.personId, maySee: false },
        }),
      );

      await client
        .update(tables.guardians)
        .set({ maySee: true })
        .where(eq(tables.guardians.id, row.id));

      await client
        .insert(tables.contacts)
        .values({ address: shared, channel: "email", personId: row.adultId });

      return row.adultId;
    });

    await db.delete(tables.schoolLogins).where(eq(tables.schoolLogins.personId, fatherId ?? ""));

    const attemptId = randomUUID();
    await ask(shared, attemptId);
    const account = await userFixture({ name: "frank moss" });
    await signInToSchool(account);
    const sent = { address: shared, attemptId, code: mail.codeTo(shared), joinsAccount: true };

    await expect(pass(sent)).resolves.toBe("joined");

    await expect(
      db.query.schoolLogins.findMany({
        columns: { personId: true },
        where: { userId: account.id },
      }),
    ).resolves.toStrictEqual([{ personId: fatherId }]);
  });

  it("joins a teacher's account to their own record as a parent, whoever else is at that address", async () => {
    const { childId, readRecords, schoolId, shared } = await shareAddress();

    const parentId = await inside(schoolId, async (client) => {
      const row = await addPerson(client, {
        children: [{ childId, maySee: true, relation: "father" }],
        contacts: [{ address: shared, channel: "email" }],
        familyName: "DUARTE",
        givenName: "Marina",
        searchName: "marina duarte",
      });

      return row.id;
    });

    const attemptId = randomUUID();
    await ask(shared, attemptId);
    await signInToSchool(world.accounts.mathTeacher);
    const sent = { address: shared, attemptId, code: mail.codeTo(shared), joinsAccount: true };

    await expect(pass(sent)).resolves.toBe("joined");
    await expect(seeChildren()).resolves.toStrictEqual([childId]);

    const after = await readRecords();
    const merged = after?.people.filter(({ mergedIntoId }) => mergedIntoId !== null);

    expect(merged).toStrictEqual([{ id: parentId, mergedIntoId: world.staffId("mathTeacher") }]);
  });
});
