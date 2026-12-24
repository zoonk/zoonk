import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { inviteFamilies, seeFamiliesToInvite } from "./invite";
import { joinSchool, seeInvitation } from "./join-school";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const countLogins = (personId: string) => prisma.schoolLogin.count({ where: { personId } });

describe("a letter that goes home in a child's bag", () => {
  let world: SchoolWorld;
  let texts: FakeChannel;

  const atHome = async <T>(run: (db: SchoolsDb) => Promise<T>) => {
    const done = await workInSchool(world.home.schoolId, async ({ db }) => ({
      row: await run(db),
    }));

    if (!done) {
      throw new Error("No school");
    }

    return done.row;
  };

  /** Another adult of Ava's, whose father may not see her. */
  async function addAdult(phone: string | null, childId = world.home.personId): Promise<string> {
    const name = `Nia${randomUUID()}`;

    const { id } = await atHome((db) =>
      db.schoolPerson.create({
        data: {
          children: { create: { childId, maySee: true, relation: "grandmother" } },
          ...(phone && { contacts: { create: { address: phone, channel: "text" } } }),
          givenName: name,
          searchName: name.toLowerCase(),
        },
      }),
    );

    return id;
  }

  const print = (personId: string, { classId = world.home.classId, inPerson = false } = {}) =>
    world.as("office", async () => {
      const answer = await changeSchool(inviteFamilies, {
        classId,
        inPerson,
        isNew: false,
        personIds: [personId],
      });

      return answer.status === "ready" ? answer.data.invited : [];
    });

  const codeIn = (phone: string) => /\d{6}/u.exec(texts.to(phone).at(-1)?.title ?? "")?.[0] ?? "";

  beforeAll(async () => {
    world = await makeSchoolWorld();
  }, 60_000);

  beforeEach(() => {
    texts = makeFakeChannel("text");
    channels.open = new Map([["text", texts.channel]]);
    signOutOfSchool();
  });

  it("opens nothing for whoever found it without the code sent to the adult's own phone", async () => {
    const phone = "+15125550161";
    const personId = await addAdult(phone);
    const [letter] = await print(personId);
    const link = letter?.link ?? "";

    await signInToSchool(await userFixture({ name: "Whoever opened the bag" }));

    const asked = await joinSchool({ link });

    expect(asked).toStrictEqual({ sentTo: "•••• 61", status: "codeNeeded" });

    const right = codeIn(phone);
    const wrong = right === "000000" ? "000001" : "000000";

    await expect(joinSchool({ link }, wrong)).resolves.toStrictEqual({ status: "codeWrong" });
    await expect(countLogins(personId)).resolves.toBe(0);

    // The adult's own account, with what came to their phone.
    await signInToSchool(await userFixture({ name: "Nia" }));

    await expect(joinSchool({ link }, right)).resolves.toMatchObject({ status: "ready" });
    await expect(countLogins(personId)).resolves.toBe(1);
  });

  it("is over once the phone it was made for stops, and the office makes another", async () => {
    const phone = "+15125550164";
    const personId = await addAdult(phone);
    const [letter] = await print(personId);
    const link = letter?.link ?? "";

    await atHome((db) =>
      db.contact.updateMany({ data: { stoppedAt: new Date() }, where: { address: phone } }),
    );

    await signInToSchool(await userFixture({ name: "Whoever opened the bag" }));

    await expect(joinSchool({ link })).resolves.toStrictEqual({ status: "ended" });
    await expect(seeInvitation({ link })).resolves.toStrictEqual({ status: "ended" });

    // Nor does another phone of hers bring the old one back.
    const other = "+15125550165";

    await atHome((db) =>
      db.contact.create({ data: { address: other, channel: "text", personId } }),
    );

    await expect(joinSchool({ link })).resolves.toStrictEqual({ status: "ended" });

    const [next] = await print(personId);

    expect(next?.link).not.toBe(link);

    await signInToSchool(await userFixture({ name: "Nia" }));

    await expect(joinSchool({ link: next?.link ?? "" })).resolves.toStrictEqual({
      sentTo: "•••• 65",
      status: "codeNeeded",
    });
  });

  it("joins a teacher's own record once a code reached its phone, and nobody else's at that phone", async () => {
    const phone = "+15125550162";
    const personId = await addAdult(phone);
    const [letter] = await print(personId);
    const link = letter?.link ?? "";

    await signInToSchool(world.accounts.mathTeacher);

    await expect(seeInvitation({ link })).resolves.toStrictEqual({ status: "otherPerson" });
    await expect(joinSchool({ link })).resolves.toMatchObject({ status: "codeNeeded" });

    await expect(joinSchool({ link }, codeIn(phone))).resolves.toStrictEqual({
      status: "otherPerson",
    });

    // The school has the same name on both.
    await atHome((db) =>
      db.schoolPerson.update({
        data: { familyName: "Duarte", givenName: "Marina" },
        where: { id: personId },
      }),
    );

    await expect(seeInvitation({ link })).resolves.toMatchObject({ status: "ready" });
    await expect(joinSchool({ link })).resolves.toMatchObject({ status: "codeNeeded" });
    await expect(joinSchool({ link }, codeIn(phone))).resolves.toMatchObject({ status: "ready" });

    await expect(
      atHome((db) => db.schoolPerson.findUnique({ where: { id: personId } })),
    ).resolves.toMatchObject({ mergedIntoId: world.staffId("mathTeacher") });
  });

  it("isn't printed for the bag when nothing reaches them and another adult may not see the child", async () => {
    const reached = await addAdult("+15125550163");
    const unreached = await addAdult(null);
    // Nobody is kept from Noah.
    const elsewhere = await addAdult(null, world.homeElsewhere.personId);

    const list = (classId: string) =>
      world.as("office", async () => {
        const seen = await askSchool(seeFamiliesToInvite, { classId });
        const people = seen.status === "ready" ? seen.data : [];
        return new Map(people.map(({ goesHome, personId }) => [personId, goesHome]));
      });

    const [sixth, seventh] = [
      await list(world.home.classId),
      await list(world.homeElsewhere.classId),
    ];

    expect(sixth.get(reached)).toBe(true);
    expect(sixth.get(unreached)).toBe(false);
    expect(seventh.get(elsewhere)).toBe(true);

    await expect(print(unreached)).resolves.toStrictEqual([]);
    await expect(print(unreached, { inPerson: true })).resolves.toHaveLength(1);

    await expect(print(elsewhere, { classId: world.homeElsewhere.classId })).resolves.toHaveLength(
      1,
    );
  });

  it("looks at every child it opens, not only the one in this class", async () => {
    const personId = await addAdult(null, world.homeElsewhere.personId);
    const { classId } = world.homeElsewhere;

    await expect(print(personId, { classId })).resolves.toHaveLength(1);

    // Her other grandchild is Ava, whose father may not see her.
    await atHome((db) =>
      db.guardian.create({
        data: {
          adultId: personId,
          childId: world.home.personId,
          maySee: true,
          relation: "grandmother",
        },
      }),
    );

    await expect(print(personId, { classId })).resolves.toStrictEqual([]);
  });

  it("opens as it is when nothing the school has reaches that adult", async () => {
    const personId = await addAdult(null);
    const [letter] = await print(personId, { inPerson: true });

    await signInToSchool(await userFixture({ name: "Nia" }));

    await expect(joinSchool({ link: letter?.link ?? "" })).resolves.toMatchObject({
      status: "ready",
    });
  });
});
