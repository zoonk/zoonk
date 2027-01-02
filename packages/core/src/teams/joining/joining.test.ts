import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { ask, get } from "../_test-utils/ask-teams";
import { invitePerson } from "../_test-utils/invite-person";
import { provenUser, signedInAs } from "../_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeTeams } from "../access/run-teams-capability";
import { getCompanyStart } from "../company/company-start";
import { getMyCompanies } from "../company/my-companies";
import { give } from "../giving/give";
import { changeBuddy } from "../path/change-buddy";
import { makePath } from "../path/make-path";
import { changeTraining } from "../trainings/change-training";
import { approvePeople, declinePeople } from "./answer-people";
import { joinWithLink, readJoinLink } from "./ask-to-join";
import { enterListed } from "./enter-listed";
import { acceptInvitation, readInvitation } from "./invitation";
import { listJoinLinks, makeJoinLink } from "./join-links";
import { digestToken, newToken } from "./tokens";

vi.mock("@zoonk/auth/proven-email-session", () => ({
  signInProvenEmail: async ({ email }: { email: string }) => {
    const user = await provenUser({ email });

    const { id } = foundRow(
      await db
        .insert(tables.sessions)
        .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId: user.id })
        .returning(),
    );

    return { sessionId: id, userId: user.id };
  },
}));

const givePlan = ({ organizationId }: TeamsWorld) => contractFixture({ organizationId });

async function makeLink(world: TeamsWorld, maxPeople = 20) {
  const made = await world.as("maya", () =>
    changeTeams(makeJoinLink, {
      company: world.address,
      input: { groupId: world.groupId("Support"), maxPeople },
    }),
  );

  if (made.status !== "ready") {
    throw new Error(`No link: ${made.status}`);
  }

  return made.data.path.slice("/j/".length);
}

const meet = (personId: string) => ({
  at: null,
  day: 1,
  kind: "meet",
  who: { kind: "person", personId },
  words: "Say hello",
});

const NOBODY = ["notFound", "notFound", "notFound", "notFound"];
const NAMES = ["Ana", "Bea", "Caio", "Dan", "Eva", "Fay", "Gil", "Hal", "Ida", "Jon"];

async function join(name: string, token: string): Promise<string> {
  const { id } = await provenUser({ name });
  await signedInAs(id, () => joinWithLink({ locale: "en", name, token }));
  return id;
}

async function joinTogether(names: readonly string[], token: string) {
  const users = await Promise.all(names.map((name) => provenUser({ name })));

  const joined = await Promise.all(
    users.map(({ id, name }) => signedInAs(id, () => joinWithLink({ locale: "en", name, token }))),
  );

  return { joined, users };
}

const listed = async () => (await getCompanyStart())?.listed.map(({ address }) => address);

describe("a link in a group chat", () => {
  it("says how many came by it, to whoever runs the company, and never who", async () => {
    const [world, other] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);
    await Promise.all([givePlan(world), givePlan(other)]);
    const [token, elsewhere] = [await makeLink(world), await makeLink(other)];
    await makeLink(world);

    const gone = await join("Ana", token);
    await join("Bea", token);
    await join("Caio", token);
    await join("Dan", elsewhere);

    await world.db
      .update(tables.teamsPeople)
      .set({ leftOn: new Date("2026-03-02") })
      .where(eq(tables.teamsPeople.userId, gone));

    const list = await get(world, { capability: listJoinLinks, sent: {} });

    expect(list.map(({ joined }) => joined)).toStrictEqual([0, 2]);
    expect(JSON.stringify(list)).not.toMatch(/Ana|Bea|Caio|Dan/u);
  });

  it("brings ten people in the same second, who all wait for one yes", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const token = await makeLink(world);
    const { joined, users } = await joinTogether(NAMES, token);

    expect(new Set(joined.map(({ status }) => status))).toStrictEqual(new Set(["waits"]));

    const waiting = await world.db.query.teamsPeople.findMany({
      where: { approvedAt: { isNull: true }, linkId: { isNotNull: true } },
    });

    expect(waiting.map(({ email, name }) => ({ email, name }))).toStrictEqual(
      expect.arrayContaining(users.map(({ email, name }) => ({ email, name }))),
    );

    const messages = await world.db.query.teamsMessages.findMany({ where: { kind: "asked" } });
    const { leo, maya, victor } = world.people;

    expect(messages.map(({ personId }) => personId).toSorted()).toStrictEqual(
      [leo.id, maya.id, victor.id].toSorted(),
    );

    const answer = await world.as("leo", () =>
      changeTeams(approvePeople, {
        company: world.address,
        input: { personIds: waiting.map(({ id }) => id) },
      }),
    );

    expect(answer).toStrictEqual({ data: { in: 10, needsPlan: 0 }, status: "ready" });

    const mine = await signedInAs(users[0]?.id ?? "", () => getMyCompanies());

    expect(mine?.companies.map(({ address }) => address)).toStrictEqual([world.address]);
  });

  it("tells a stranger the company's name and nothing else, and nobody gets in without a yes", async () => {
    const world = await makeTeamsWorld();
    const token = await makeLink(world);
    const stranger = await provenUser();

    await expect(readJoinLink(token)).resolves.toStrictEqual({
      company: { color: null, logo: null, name: "Finch Home" },
      emailDomain: null,
      isKnown: false,
      otherDomain: null,
    });

    await expect(readJoinLink(newToken())).resolves.toBeNull();

    await signedInAs(stranger.id, async () => {
      await expect(joinWithLink({ locale: "en", name: " ", token })).resolves.toStrictEqual({
        status: "nameNeeded",
      });

      await expect(joinWithLink({ locale: "en", name: "Sam", token })).resolves.toStrictEqual({
        companyId: world.organizationId,
        status: "waits",
      });

      await expect(joinWithLink({ locale: "en", name: "Sam", token })).resolves.toStrictEqual({
        companyId: world.organizationId,
        status: "waits",
      });

      await expect(getMyCompanies()).resolves.toMatchObject({ companies: [] });
    });

    const asked = await world.db.query.teamsPeople.findMany({ where: { userId: stranger.id } });

    expect(asked).toHaveLength(1);

    await world.as("maya", () =>
      changeTeams(declinePeople, {
        company: world.address,
        input: { personIds: asked.map(({ id }) => id) },
      }),
    );

    await expect(
      world.db.$count(tables.teamsPeople, eq(tables.teamsPeople.userId, stranger.id)),
    ).resolves.toBe(0);
  });

  it("is nobody a company can count on before a yes, nor after they left", async () => {
    const world = await makeTeamsWorld({ hasOwnThings: true });
    const { groupId, people, refunds } = world;
    const { trainingId } = refunds;

    const tryAll = async (personId: string) => {
      const answers = await Promise.all([
        ask(world, { capability: changeTraining, sent: { keeperId: personId, trainingId } }),
        ask(world, {
          capability: changeBuddy,
          sent: { buddy: { id: personId, until: "2099-01-08" }, personId: people.nina.id },
        }),
        ask(world, {
          capability: makePath,
          sent: { from: { kind: "rows", things: [meet(personId)], title: "First month" } },
        }),
        ask(world, {
          capability: give,
          sent: {
            by: null,
            to: { groupIds: [groupId("Support")], kind: "some" },
            what: { checkerId: personId, kind: "task", words: "Show your notes" },
            whoeverJoins: false,
          },
        }),
      ]);

      return answers.map(({ status }) => status);
    };

    await expect(tryAll(people.waiting.id)).resolves.toStrictEqual(NOBODY);
    await expect(tryAll(people.former.id)).resolves.toStrictEqual(NOBODY);
    await expect(tryAll(people.leo.id)).resolves.toStrictEqual(NOBODY.map(() => "ready"));

    await expect(
      get(world, { capability: declinePeople, sent: { personIds: [people.waiting.id] } }),
    ).resolves.toStrictEqual({ declined: 1 });
  });

  it("stops at as many people as whoever made it said, at its day and when it's stopped", async () => {
    const world = await makeTeamsWorld();
    const token = await makeLink(world, 2);
    const { joined } = await joinTogether(["Ana", "Bea", "Caio"], token);

    expect(joined.filter(({ status }) => status === "ended")).toHaveLength(1);

    await world.db
      .update(tables.teamsLinks)
      .set({ endsAt: new Date("2026-01-01") })
      .where(eq(tables.teamsLinks.digest, digestToken(token)));

    await expect(readJoinLink(token)).resolves.toBeNull();
  });

  it("lets in at once somebody the company had already put on its list", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const token = await makeLink(world);
    const email = `noah-${randomUUID()}@finch.example`;

    await world.db
      .insert(tables.teamsPeople)
      .values({ approvedAt: new Date(), email, name: "Noah Fischer" });

    const [noah, pretender] = await Promise.all([provenUser({ email }), provenUser()]);
    const knows = (userId: string) => signedInAs(userId, () => readJoinLink(token));

    await expect(knows(noah.id)).resolves.toMatchObject({ isKnown: true });
    await expect(knows(pretender.id)).resolves.toMatchObject({ isKnown: false });

    await expect(
      signedInAs(noah.id, () => joinWithLink({ locale: "en", name: "Noah", token })),
    ).resolves.toStrictEqual({ address: world.address, status: "in" });

    await expect(
      signedInAs(pretender.id, () => joinWithLink({ locale: "en", name: "Noah Fischer", token })),
    ).resolves.toStrictEqual({ companyId: world.organizationId, status: "waits" });
  });

  it("opens for whoever logs in with an email on its list, and no link at all", async () => {
    const world = await makeTeamsWorld();
    const email = `noah-${randomUUID()}@finch.example`;
    await invitePerson(world, { email });

    const enter = () => enterListed({ address: world.address, locale: "en" });
    const [noah, typed] = await Promise.all([provenUser({ email }), provenUser()]);

    await expect(signedInAs(typed.id, enter)).resolves.toStrictEqual({ status: "ended" });
    await expect(signedInAs(typed.id, listed)).resolves.toStrictEqual([]);
    await expect(signedInAs(noah.id, listed)).resolves.toStrictEqual([world.address]);

    await expect(signedInAs(noah.id, enter)).resolves.toStrictEqual({
      address: world.address,
      status: "in",
    });
  });

  it("lets whoever leads a team answer for that team alone", async () => {
    const world = await makeTeamsWorld();

    const answer = await world.as("elena", () =>
      changeTeams(approvePeople, {
        company: world.address,
        input: { personIds: [world.people.waiting.id] },
      }),
    );

    expect(answer).toStrictEqual({ reason: "answered", status: "refused" });

    await expect(
      world.as("elena", () =>
        changeTeams(makeJoinLink, {
          company: world.address,
          input: { groupId: world.groupId("Support"), maxPeople: 5 },
        }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe("an invitation", () => {
  it("survives a mail scanner that opens it, signs one person in by a press, and works once", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const { person, token } = await invitePerson(world);

    const opened = await signedInAs(null, () =>
      Promise.all([readInvitation(token), readInvitation(token)]),
    );

    expect(opened[1]).toStrictEqual({
      company: { color: null, logo: null, name: "Finch Home" },
      name: "Noah Fischer",
      otherAccount: null,
      startsOn: null,
      status: "ready",
      waits: [],
      who: { by: null, team: null },
    });

    const email = `lender-${randomUUID()}@home.example`;
    const lender = await provenUser({ email });

    await expect(signedInAs(lender.id, () => readInvitation(token))).resolves.toMatchObject({
      otherAccount: { isFor: person.email, signedInAs: email },
    });

    // Whoever it isn't for never comes in by it, and it goes on waiting for who it is.
    await expect(signedInAs(lender.id, () => acceptInvitation(token, "en"))).resolves.toStrictEqual(
      { status: "signIn" },
    );

    await expect(
      signedInAs(null, () => acceptInvitation(token, "en", "juniper")),
    ).resolves.toStrictEqual({ address: world.address, status: "in" });

    await expect(signedInAs(null, () => readInvitation(token))).resolves.toStrictEqual({
      status: "ended",
    });

    const { drawnFace, userId } = foundRow(
      await world.db.query.teamsPeople.findFirst({ where: { id: person.id } }),
    );

    expect(drawnFace).toBe("juniper");

    const forwarded = await provenUser();

    await expect(signedInAs(userId, () => readInvitation(token))).resolves.toStrictEqual({
      address: world.address,
      status: "in",
    });

    await expect(signedInAs(forwarded.id, () => readInvitation(token))).resolves.toStrictEqual({
      status: "ended",
    });

    await expect(
      signedInAs(forwarded.id, () => acceptInvitation(token, "en")),
    ).resolves.toStrictEqual({ status: "ended" });

    const user = await db.query.users.findFirst({ where: { email: person.email } });

    expect(user).toMatchObject({ name: "Noah Fischer" });
  });

  it("shows the first courses that wait for them, and nothing a colleague typed", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);

    const forWhoeverJoins = {
      forEveryone: true,
      givenById: world.people.maya.id,
      whoeverJoins: true,
    };

    await world.db.insert(tables.teamsAssignments).values([
      { ...forWhoeverJoins, dueInDays: 1, kind: "task", words: "Get your headset from Ruth" },
      { ...forWhoeverJoins, dueInDays: 5, kind: "training", trainingId: world.refunds.trainingId },
    ]);

    const { person, token } = await invitePerson(world);
    const opened = await signedInAs(null, () => readInvitation(token));

    expect(opened).toMatchObject({
      waits: [{ kind: "training", title: "Refunds after 30 days" }],
      who: null,
    });

    await expect(
      world.db.$count(tables.teamsWorks, eq(tables.teamsWorks.personId, person.id)),
    ).resolves.toBe(0);
  });

  it("never opens an account its email already has, only its own sign-in does", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const { person, token } = await invitePerson(world);
    const noah = await provenUser({ email: person.email });

    await expect(signedInAs(null, () => acceptInvitation(token, "en"))).resolves.toStrictEqual({
      status: "signIn",
    });

    await expect(signedInAs(noah.id, () => acceptInvitation(token, "en"))).resolves.toStrictEqual({
      address: world.address,
      status: "in",
    });
  });

  it("answers late ones, ones taken back and invented ones the same", async () => {
    const world = await makeTeamsWorld();

    const late = await invitePerson(world, { inviteEndsAt: new Date("2026-01-01") });
    const gone = await invitePerson(world, { leftOn: new Date("2026-01-01") });

    const answers = await signedInAs(null, () =>
      Promise.all(
        [late.token, gone.token, newToken()].map((token) => acceptInvitation(token, "en")),
      ),
    );

    expect(answers).toStrictEqual([{ status: "ended" }, { status: "ended" }, { status: "ended" }]);
  });

  it("waits for the first day of somebody who starts later", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const { person, token } = await invitePerson(world, { firstDay: new Date("2099-01-04") });
    const noah = await provenUser({ email: person.email });

    const waits = { companyId: world.organizationId, status: "waits" };

    await expect(signedInAs(noah.id, () => acceptInvitation(token, "en"))).resolves.toStrictEqual(
      waits,
    );

    // Opened again, the same invitation still leads to the wait, never into a company that's closed to them.
    await expect(signedInAs(noah.id, () => readInvitation(token))).resolves.toStrictEqual(waits);

    await expect(signedInAs(noah.id, () => getMyCompanies())).resolves.toMatchObject({
      companies: [],
      waiting: [{ id: world.organizationId, waitsFor: { for: "day" } }],
    });
  });
});
