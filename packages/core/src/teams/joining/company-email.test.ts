import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { anEmail } from "../_test-utils/an-email";
import { ask, get } from "../_test-utils/ask-teams";
import { deleteAccount } from "../_test-utils/delete-account";
import { invitePerson } from "../_test-utils/invite-person";
import { readPeopleText } from "../_test-utils/read-people-text";
import { provenUser, signedInAs } from "../_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeEmail } from "../people/change-email";
import { takeOutPerson } from "../people/take-out";
import { approvePeople, listWaitingPeople } from "./answer-people";
import { joinByDomain, joinWithLink, readJoinLink } from "./ask-to-join";
import { enterListed } from "./enter-listed";
import { addPeopleFromList, undoPeopleFromList } from "./import-people";
import { acceptInvitation, readInvitation } from "./invitation";
import { makeJoinLink } from "./join-links";

/** A company with a plan, a link in its group chat and, when it's said, a domain of its own. */
async function openDoor({ hasDomain = false } = {}) {
  const world = await makeTeamsWorld();
  const { address, db: client, organizationId } = world;
  const domain = `${randomUUID()}.example`;
  await contractFixture({ organizationId });

  if (hasDomain) {
    await client.update(tables.teamsCompanies).set({ emailDomain: domain });
  }

  const { path } = await get(world, { capability: makeJoinLink, sent: { maxPeople: 50 } });
  const token = path.slice("/j/".length);

  const placesOf = (email: string) =>
    client.query.teamsPeople.findMany({
      columns: { approvedAt: true, email: true, leftOn: true, name: true, userId: true },
      orderBy: { createdAt: "asc" },
      where: { email },
    });

  return {
    ...world,
    byLink: (userId: string, name = "Nina") =>
      signedInAs(userId, () => joinWithLink({ locale: "en", name, token })),
    domain,
    enter: (userId: string) => signedInAs(userId, () => enterListed({ address, locale: "en" })),
    look: (userId: string) => signedInAs(userId, () => readJoinLink(token)),
    placesOf,
    waits: { companyId: organizationId, status: "waits" },
  };
}

async function bring({ address, as }: Pick<TeamsWorld, "address" | "as">, text: string) {
  return as("maya", async () => {
    const listId = await readPeopleText({ company: address, text });
    await addPeopleFromList({ answers: {}, company: address, left: [], listId });
    return listId;
  });
}

describe("the email somebody logs in with", () => {
  it("is at the company's own domain for whoever nobody named, and any for whoever it did", async () => {
    const { address, byLink, domain, enter, look, placesOf, waits, ...world } = await openDoor({
      hasDomain: true,
    });

    const outside = await Promise.all(
      [anEmail(), `nina@${domain}.home.example`, `nina@eu.${domain}`, `nina@x${domain}`].map(
        (email) => provenUser({ email }),
      ),
    );

    await expect(Promise.all(outside.map(({ id }) => byLink(id)))).resolves.toStrictEqual(
      outside.map(() => ({ domain, status: "workEmail" })),
    );

    const byDomain = (userId: string) =>
      signedInAs(userId, () => joinByDomain({ address, locale: "en", name: "Nina" }));

    await expect(byDomain(outside[1]?.id ?? "")).resolves.toStrictEqual({ status: "ended" });

    await expect(
      world.db.$count(tables.teamsPeople, eq(tables.teamsPeople.userId, outside[0]?.id ?? "")),
    ).resolves.toBe(0);

    const helper = await provenUser();
    await invitePerson({ ...world, address }, { email: helper.email });

    await expect(look(helper.id)).resolves.toMatchObject({ isKnown: true, otherDomain: null });
    await expect(enter(helper.id)).resolves.toStrictEqual({ address, status: "in" });

    await expect(look(outside[0]?.id ?? "")).resolves.toMatchObject({
      emailDomain: domain,
      isKnown: false,
      otherDomain: domain,
    });

    const nina = await provenUser({ email: `Nina@${domain.toUpperCase()}` });

    await expect(byLink(nina.id)).resolves.toStrictEqual(waits);
    await expect(placesOf(`nina@${domain}`)).resolves.toMatchObject([{ userId: nina.id }]);
  });

  it("is what the company sees of whoever asks, and says yes to", async () => {
    const { byLink, waits, ...world } = await openDoor();
    const nina = await provenUser();

    await expect(byLink(nina.id, "Nina Park")).resolves.toStrictEqual(waits);

    const asked = await get(world, { capability: listWaitingPeople });

    expect(asked.find(({ email }) => email === nina.email)).toMatchObject({ name: "Nina Park" });
  });

  it("opens nothing before it's proved", async () => {
    const { address, byLink, enter, placesOf, ...world } = await openDoor();
    const { person, token } = await invitePerson({ ...world, address });
    const claims = await provenUser({ email: person.email });

    await db
      .update(tables.users)
      .set({ emailVerified: false })
      .where(eq(tables.users.id, claims.id));

    await expect(byLink(claims.id)).resolves.toStrictEqual({ status: "unauthorized" });
    await expect(enter(claims.id)).resolves.toStrictEqual({ status: "unauthorized" });

    // The press goes to the login of that email, where a code proves it.
    await expect(signedInAs(claims.id, () => acceptInvitation(token, "en"))).resolves.toStrictEqual(
      { status: "signIn" },
    );

    await expect(placesOf(person.email)).resolves.toMatchObject([{ userId: null }]);
  });

  it("is one person, and one with a tag in it is another", async () => {
    const { address, byLink, enter, placesOf, waits, ...world } = await openDoor();
    const id = randomUUID();
    const { person } = await invitePerson({ ...world, address }, { email: `nina-${id}@a.example` });
    const tagged = await provenUser({ email: `nina-${id}+work@a.example` });

    await expect(enter(tagged.id)).resolves.toStrictEqual({ status: "ended" });
    await expect(byLink(tagged.id)).resolves.toStrictEqual(waits);
    await expect(placesOf(person.email)).resolves.toMatchObject([{ userId: null }]);
  });

  it("gives them one place, whichever of several presses comes first", async () => {
    const { address, byLink, enter, placesOf, ...world } = await openDoor();
    const { person, token } = await invitePerson({ ...world, address });
    const noah = await provenUser({ email: person.email });
    const leo = await provenUser();

    const pressed = await Promise.all([
      byLink(noah.id),
      enter(noah.id),
      signedInAs(noah.id, () => acceptInvitation(token, "en")),
      byLink(noah.id),
      byLink(leo.id),
      byLink(leo.id),
    ]);

    expect(pressed.map(({ status }) => status)).toStrictEqual([
      "in",
      "in",
      "in",
      "in",
      "waits",
      "waits",
    ]);

    await expect(placesOf(noah.email)).resolves.toMatchObject([{ userId: noah.id }]);
    await expect(placesOf(leo.email)).resolves.toMatchObject([{ userId: leo.id }]);
  });

  it("is a yes once a list has it, for whoever asked before", async () => {
    const { byLink, placesOf, waits, ...world } = await openDoor();
    const nina = await provenUser();

    await expect(byLink(nina.id, "Nina")).resolves.toStrictEqual(waits);

    const listId = await bring(world, `Name,Email\nNina Park,${nina.email.toUpperCase()}`);

    await expect(placesOf(nina.email)).resolves.toStrictEqual([
      {
        approvedAt: expect.any(Date),
        email: nina.email,
        leftOn: null,
        name: "Nina Park",
        userId: nina.id,
      },
    ]);

    await expect(byLink(nina.id)).resolves.toStrictEqual({ address: world.address, status: "in" });

    await expect(
      world.db.query.teamsMessages.findMany({
        columns: { kind: true },
        where: { person: { email: nina.email } },
      }),
    ).resolves.toStrictEqual([{ kind: "approved" }]);

    await world.as("maya", () => undoPeopleFromList({ company: world.address, listId }));

    await expect(placesOf(nina.email)).resolves.toMatchObject([{ leftOn: expect.any(Date) }]);
  });

  it("brings nobody back who was taken out, by an old link or an old invitation", async () => {
    const { address, byLink, enter, placesOf, waits, ...world } = await openDoor();
    const { person, token } = await invitePerson({ ...world, address });
    const noah = await provenUser({ email: person.email });

    await get({ ...world, address }, { capability: takeOutPerson, sent: { personId: person.id } });

    await expect(signedInAs(noah.id, () => readInvitation(token))).resolves.toStrictEqual({
      status: "ended",
    });

    await expect(signedInAs(noah.id, () => acceptInvitation(token, "en"))).resolves.toStrictEqual({
      status: "ended",
    });

    await expect(enter(noah.id)).resolves.toStrictEqual({ status: "ended" });
    await expect(byLink(noah.id)).resolves.toStrictEqual(waits);

    await expect(placesOf(noah.email)).resolves.toMatchObject([
      { leftOn: expect.any(Date), userId: null },
      { approvedAt: null, leftOn: null, userId: noah.id },
    ]);
  });

  it("finds their place again with a new account, still waiting for the yes it waited for", async () => {
    const { address, byLink, placesOf, waits, ...world } = await openDoor();
    const { email, id } = await provenUser();
    await byLink(id);
    await deleteAccount(id);

    const again = await provenUser({ email });

    await expect(byLink(again.id)).resolves.toStrictEqual(waits);
    await expect(placesOf(email)).resolves.toMatchObject([{ userId: again.id }]);

    const waiting = await get({ ...world, address }, { capability: listWaitingPeople });
    const asked = waiting.find((one) => one.email === email);

    await get(
      { ...world, address },
      { capability: approvePeople, sent: { personIds: [asked?.id] } },
    );

    await expect(byLink(again.id)).resolves.toStrictEqual({ address, status: "in" });
  });
});

describe("an email put right by hand", () => {
  it("ends the way in that went to the wrong one, and is nobody else's", async () => {
    const { address, enter, placesOf, ...world } = await openDoor();
    const company = { ...world, address };
    const { person, token } = await invitePerson(company);
    const right = await provenUser();

    const put = (email: string, personId = person.id) =>
      ask(company, { capability: changeEmail, sent: { email, personId } });

    await expect(put("noah@finch")).resolves.toStrictEqual({
      reason: "notEmail",
      status: "refused",
    });

    await expect(put(world.people.marcus.email)).resolves.toStrictEqual({
      reason: "taken",
      status: "refused",
    });

    await expect(put(` ${right.email.toUpperCase()} `)).resolves.toMatchObject({ status: "ready" });

    const wrong = await provenUser({ email: person.email });

    await expect(signedInAs(wrong.id, () => acceptInvitation(token, "en"))).resolves.toStrictEqual({
      status: "ended",
    });

    await expect(enter(right.id)).resolves.toStrictEqual({ address, status: "in" });
    await expect(placesOf(right.email)).resolves.toMatchObject([{ userId: right.id }]);

    await expect(put(anEmail())).resolves.toStrictEqual({ reason: "alreadyIn", status: "refused" });
  });
});
