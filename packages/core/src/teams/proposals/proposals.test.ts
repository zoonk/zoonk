import { randomUUID } from "node:crypto";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import {
  passkeyFixture,
  signApproval,
} from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import {
  approveBrandChanges,
  withdrawBrandChanges,
} from "../../brands/changes/decide-brand-changes";
import { makeProposedMedia } from "../../brands/changes/make-proposed-media";
import { proposeBrandChanges } from "../../brands/changes/propose-brand-changes";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { ask, get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { actWhileDeciding } from "../_test-utils/while-deciding";
import { give } from "../giving/give";
import { stopGiving } from "../giving/stop-giving";
import { seeHome } from "../results/see-home";
import { approveProposal, resumeProposal } from "./approve-proposal";
import { proposalInput } from "./proposal-contract";
import { proposeToTeam } from "./propose";
import { declineProposal, openProposalPart, seeProposal } from "./see-proposals";

const CHECK = {
  content: {
    context: "It arrived 40 days ago.",
    options: ["Store credit", "Money back"].map((text, index) => ({
      id: `option ${text}`,
      isCorrect: index === 0,
      reason: `${text}, by the day it arrived`,
      text,
    })),
    question: "What do you offer?",
  },
  kind: "check",
};

const LESSONS = ["The day decides", "Say no and still help"];

function toCourse({
  isWhole = true,
  ...attrs
}: Record<string, unknown> & { isWhole?: boolean } = {}) {
  return {
    create: {
      chapters: [
        {
          description: "What to offer, by day.",
          lessons: LESSONS.map((title) => ({
            description: "Which day counts.",
            title,
            ...(isWhole && {
              screens: [
                { content: { text: "Count from the delivery.", title }, kind: "explanation" },
                CHECK,
              ],
            }),
          })),
          title: "Refunds",
        },
      ],
      description: "Give a refund the way we do.",
      language: "en",
      title: "Refund a late order",
      ...attrs,
    },
    model: "Course",
  };
}

async function payingWorld() {
  const world = await makeTeamsWorld();
  await startPaying(world);
  return world;
}

function callerOf(world: TeamsWorld, persona: Persona = "victor") {
  const { organizationId } = world;
  return { clientId: "their-ai", organizationId, userId: world.people[persona].userId ?? "" };
}

/** What their AI sends through `propose_changes`. */
async function sendLessons(world: TeamsWorld, course: object = toCourse()) {
  const { organizationId } = world;

  const sent = await world.as("victor", () =>
    proposeBrandChanges({
      input: { fixes: [{ changes: [course] }], reason: "The policy changed" },
      organizationId,
    }),
  );

  if (sent.status !== "proposed") {
    throw new Error(JSON.stringify(sent));
  }

  // A person's own login stands for their tool's here.
  await prisma.contentFix.updateMany({
    data: { proposerClientId: "their-ai" },
    where: { batchId: sent.batchId },
  });

  return sent;
}

function askFor(world: TeamsWorld, input: Record<string, unknown>, persona?: Persona) {
  return proposeToTeam({
    caller: callerOf(world, persona),
    input: proposalInput.parse({ reason: "They asked", requestKey: randomUUID(), ...input }),
  });
}

function toSupport(world: TeamsWorld, what: object) {
  return { to: { groupIds: [world.groupId("Support")], kind: "teams" }, what };
}

/** A new person's first month, as their AI sends it. */
const month = (trainingId: string | null) => ({
  path: {
    things: [
      { day: 1, kind: "learn", trainingId },
      { day: 1, kind: "meet", who: { kind: "buddy" }, words: "Coffee together" },
    ],
    title: "First month in Support",
  },
});

/** A course their AI wrote, to give to Support, waiting on one page. */
async function waitingCourse(course?: object) {
  const world = await payingWorld();
  const { batchId, reviewUrl } = await sendLessons(world, course);

  const asked = await askFor(world, { batchId, give: toSupport(world, { kind: "newCourse" }) });

  const proposalId = asked.status === "proposed" ? asked.proposalId : "";
  const see = () => get(world, { as: "victor", capability: seeProposal, sent: { proposalId } });

  const openAll = async () => {
    const { parts } = await see();

    for (const { id: partId } of parts) {
      // oxlint-disable-next-line no-await-in-loop -- Each one adds to what was opened before it.
      await get(world, {
        as: "victor",
        capability: openProposalPart,
        sent: { partId, proposalId },
      });
    }
  };

  return { asked, batchId, openAll, proposalId, reviewUrl, see, world };
}

type Waiting = Pick<Awaited<ReturnType<typeof waitingCourse>>, "proposalId" | "see" | "world">;

function approve({ proposalId, world }: Waiting, reviewed: string, persona: Persona = "victor") {
  return world.as(persona, () => approveProposal({ company: world.address, proposalId, reviewed }));
}

/** Signs what the page shows with this person's own passkey. */
async function sign(waiting: Waiting, persona: Persona = "victor") {
  const { proposalId, see, world } = waiting;
  const key = await passkeyFixture(world.people[persona].userId ?? "");
  const { reviewed } = await see();
  const held = await approve(waiting, reviewed, persona);

  if (held.status !== "approvalNeeded") {
    throw new Error(JSON.stringify(held));
  }

  const approval = signApproval({
    challenge: held.options.challenge,
    key,
    origin: PASSKEY_REGISTRATION_ORIGIN,
  });

  return () =>
    world.as(persona, () =>
      approveProposal({ approval, company: world.address, proposalId, reviewed }),
    );
}

function findTraining({ db }: TeamsWorld) {
  return db.teamsTraining.findFirst({
    include: { works: true },
    where: { title: "Refund a late order" },
  });
}

describe("what a company's AI asks for", () => {
  it("is read on one page, and reaches people once everything was opened and one passkey said yes", async () => {
    const waiting = await waitingCourse();
    const { openAll, proposalId, reviewUrl, see, world } = waiting;
    const shown = await see();

    expect(reviewUrl).toContain(`/c/${world.address}/approve/`);
    expect(shown.parts.map(({ title }) => title)).toStrictEqual(LESSONS);
    expect(shown.give?.groups?.map(({ name }) => name)).toStrictEqual(["Support"]);

    await prisma.teamsProposal.deleteMany({
      where: { id: { not: proposalId }, organizationId: world.organizationId },
    });

    const { decisions } = await get(world, { capability: seeHome });

    expect(decisions).toContainEqual(
      expect.objectContaining({
        kind: "proposals",
        one: { id: proposalId, kind: "course", title: "Refund a late order" },
      }),
    );

    await expect(approve(waiting, shown.reviewed)).resolves.toStrictEqual({
      reason: "unread",
      status: "notYet",
    });

    await openAll();
    const signed = await sign(waiting);

    await expect(findTraining(world)).resolves.toBeNull();
    await expect(signed()).resolves.toStrictEqual({ status: "applied" });

    const training = await findTraining(world);

    expect(training?.state).toBe("ready");
    expect(training?.works.length).toBeGreaterThan(0);

    // The same signature again gives nothing twice.
    await expect(signed()).resolves.toMatchObject({ reason: "closed", status: "notYet" });

    await expect(
      world.as("victor", () => resumeProposal({ company: world.address, proposalId })),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(findTraining(world)).resolves.toMatchObject({
      works: training?.works.map(({ id }) => ({ id })),
    });
  });

  it("has its pictures made for whoever may approve it, and for nobody else", async () => {
    const world = await payingWorld();
    const { batchId } = await sendLessons(world);
    const { organizationId } = world;
    const waits = { mediaUnconfirmed: true };
    await prisma.contentFix.updateMany({ data: waits, where: { batchId } });

    const make = (persona: Persona) =>
      world.as(persona, () => makeProposedMedia({ batchId, organizationId }));

    await expect(make("nina")).resolves.toMatchObject({ status: "forbidden" });
    await expect(make("writer")).resolves.toStrictEqual({ status: "started" });

    // Asked together with giving them to people, it's the yes of whoever runs the company.
    await prisma.contentFix.updateMany({ data: waits, where: { batchId } });
    await askFor(world, { batchId, give: toSupport(world, { kind: "newCourse" }) });

    await expect(make("writer")).resolves.toStrictEqual({ status: "forbidden" });
    await expect(prisma.contentFix.count({ where: { batchId, ...waits } })).resolves.toBe(1);
    await expect(make("victor")).resolves.toStrictEqual({ status: "started" });
  });

  it("isn't approved by an old page, once its AI added something to it", async () => {
    const waiting = await waitingCourse();
    const { batchId, openAll, proposalId, world } = waiting;
    await openAll();
    const signed = await sign(waiting);

    // The same request, now for everybody and with a conversation nobody saw.
    await askFor(world, {
      batchId,
      give: { to: { kind: "everyone" }, what: { kind: "newCourse" } },
      situation: { page: READY_SITUATIONS[0]?.page },
    });

    await expect(signed()).resolves.toMatchObject({ status: "notYet" });

    const added = { partId: proposalId, proposalId };
    await get(world, { as: "victor", capability: openProposalPart, sent: added });

    await expect(signed()).resolves.toStrictEqual({ status: "changed" });
    await expect(findTraining(world)).resolves.toBeNull();
  });

  it("isn't approved by somebody who stops running the company as they press", async () => {
    const waiting = await waitingCourse();
    const { openAll, world } = waiting;
    await openAll();
    const signed = await sign(waiting);

    await expect(
      actWhileDeciding({
        act: signed,
        decide: ({ db }) =>
          db.teamsPerson.updateMany({
            data: { role: "learns" },
            where: { id: world.people.victor.id },
          }),
        organizationId: world.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "changed" });

    await expect(findTraining(world)).resolves.toBeNull();
  });

  it("isn't approved on a public page's way in, by whoever only writes, or by somebody from outside", async () => {
    const waiting = await waitingCourse();
    const { batchId, openAll, see, world } = waiting;
    const other = await payingWorld();
    await openAll();
    const { reviewed } = await see();
    const { organizationId } = world;
    const fixes = await prisma.contentFix.findMany({ where: { batchId } });

    await expect(
      world.as("victor", () =>
        approveBrandChanges({
          batchId,
          fixIds: fixes.map(({ id }) => id),
          organizationId,
          reviewed,
        }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(approve(waiting, reviewed, "writer")).resolves.toStrictEqual({
      status: "forbidden",
    });

    await expect(approve(waiting, reviewed, "nina")).resolves.toMatchObject({
      status: "forbidden",
    });

    await expect(
      other.as("victor", () =>
        approveProposal({ company: world.address, proposalId: waiting.proposalId, reviewed }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(findTraining(world)).resolves.toBeNull();
  });

  it("can't give a course whose lessons aren't there, somebody by name, or another company's", async () => {
    const [world, other] = await Promise.all([payingWorld(), payingWorld()]);
    const { batchId } = await sendLessons(world, toCourse({ isWhole: false }));
    const { trainingId } = other.refunds;

    const refused = await Promise.all([
      askFor(world, { batchId, give: toSupport(world, { kind: "newCourse" }) }),
      askFor(world, { give: toSupport(world, { kind: "training", trainingId }) }),
      askFor(world, {
        give: toSupport(other, { kind: "training", trainingId: world.refunds.trainingId }),
      }),
      askFor(other, { batchId, give: toSupport(other, { kind: "newCourse" }) }),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual([
      "invalid",
      "invalid",
      "invalid",
      "invalid",
    ]);

    const byName = { kind: "teams", personIds: [world.people.nina.id] };

    expect(
      proposalInput.safeParse({
        give: { to: byName, what: { kind: "newCourse" } },
        reason: "For Nina",
        requestKey: "nina",
      }).success,
    ).toBe(false);
  });

  it("saves a first month once somebody says yes, and gives it to nobody", async () => {
    const [world, other] = await Promise.all([payingWorld(), payingWorld()]);

    await expect(askFor(world, month(other.refunds.trainingId))).resolves.toMatchObject({
      status: "invalid",
    });

    const asked = await askFor(world, month(null));
    const proposalId = asked.status === "proposed" ? asked.proposalId : "";
    const see = () => get(world, { as: "victor", capability: seeProposal, sent: { proposalId } });

    const { path } = await see();

    expect(path).toMatchObject({
      rows: [{ picked: null }, { thing: { words: "Coffee together" } }],
      title: "First month in Support",
    });

    await expect(world.db.teamsPath.count({ where: {} })).resolves.toBe(0);

    const signed = await sign({ proposalId, see, world });

    await expect(signed()).resolves.toMatchObject({ status: "applied" });

    await expect(world.db.teamsPath.findMany({ where: {} })).resolves.toMatchObject([
      { title: "First month in Support" },
    ]);

    await expect(
      world.db.teamsAssignment.count({ where: { pathId: { not: null } } }),
    ).resolves.toBe(0);
  });

  it("tells their AI why somebody said no, and nothing of it is left to approve", async () => {
    const waiting = await waitingCourse();
    const { openAll, proposalId, see, world } = waiting;
    await openAll();
    const signed = await sign(waiting);
    const sent = { proposalId, why: "The policy changes again in March" };

    await expect(
      ask(world, { as: "writer", capability: declineProposal, sent }),
    ).resolves.toMatchObject({ reason: "notYours" });

    await get(world, { as: "victor", capability: declineProposal, sent });

    await expect(signed()).resolves.toMatchObject({ reason: "closed" });
    await expect(see()).resolves.toMatchObject({ state: "declined", why: sent.why });
    await expect(findTraining(world)).resolves.toBeNull();
  });

  it("goes with its lessons when their AI takes them back", async () => {
    const { batchId, see, world } = await waitingCourse();
    const { organizationId } = world;
    await world.as("victor", () => withdrawBrandChanges({ batchId, organizationId }));

    await expect(see()).resolves.toMatchObject({ problem: "closed", state: "withdrawn" });
  });

  it("goes on from where it stopped, and gives nobody the same thing twice", async () => {
    const world = await payingWorld();
    const { trainingId } = world.refunds;

    await world.db.teamsAssignment.updateMany({
      data: { stoppedAt: new Date() },
      where: { trainingId },
    });

    const asked = await askFor(world, {
      give: {
        ...toSupport(world, { kind: "training", trainingId: world.draft.trainingId }),
        by: { day: "2099-01-08", kind: "day" },
      },
    });

    const proposalId = asked.status === "proposed" ? asked.proposalId : "";
    const see = () => get(world, { as: "victor", capability: seeProposal, sent: { proposalId } });

    const waiting = {
      asked,
      batchId: "",
      openAll: async () => {},
      proposalId,
      reviewUrl: "",
      see,
      world,
    };

    // Nobody said yes to that course, and a passkey on giving it isn't that yes.
    const signed = await sign(waiting);

    await expect(signed()).resolves.toMatchObject({ reason: "notReady", status: "stopped" });
    await expect(see()).resolves.toMatchObject({ state: "approved" });

    const count = () =>
      world.db.teamsAssignment.count({ where: { trainingId: world.draft.trainingId } });

    await expect(count()).resolves.toBe(0);

    await world.db.teamsPoint.deleteMany({ where: { trainingId: world.draft.trainingId } });

    await world.db.teamsTraining.updateMany({
      data: { brief: {}, state: "ready" },
      where: { id: world.draft.trainingId },
    });

    await world.db.teamsEdition.updateMany({
      data: { readyAt: new Date() },
      where: { trainingId: world.draft.trainingId },
    });

    const resume = () =>
      world.as("victor", () => resumeProposal({ company: world.address, proposalId }));

    await expect(resume()).resolves.toStrictEqual({ status: "applied" });
    await expect(resume()).resolves.toStrictEqual({ status: "notFound" });
    await expect(count()).resolves.toBe(1);
  });
});

describe("a course nobody said yes to", () => {
  it("can't be given by hand either, and what was undone doesn't bring it back", async () => {
    const world = await payingWorld();
    const { trainingId } = world.draft;

    const sent = {
      by: null,
      everyMonths: null,
      to: { kind: "everyone" },
      what: { kind: "training", trainingId },
      whoeverJoins: true,
    };

    await expect(ask(world, { as: "victor", capability: give, sent })).resolves.toMatchObject({
      reason: "notReady",
    });

    await world.db.teamsTraining.updateMany({
      data: { state: "ready" },
      where: { id: trainingId },
    });

    await world.db.teamsEdition.updateMany({
      data: { readyAt: new Date() },
      where: { trainingId },
    });

    // It says it's ready, though something its document says is still open.
    await expect(ask(world, { as: "victor", capability: give, sent })).resolves.toMatchObject({
      reason: "openPoints",
    });

    await expect(world.db.teamsWork.count({ where: { trainingId } })).resolves.toBe(0);
    expect(stopGiving.tool).toBe(false);
  });
});
