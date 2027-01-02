import { randomUUID } from "node:crypto";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { type Filter, db, eq, matching, tables } from "@zoonk/db";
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
import { actWhileDeciding } from "../_test-utils/act-while";
import { ask, get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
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
  await db
    .update(tables.contentFixes)
    .set({ proposerClientId: "their-ai" })
    .where(eq(tables.contentFixes.batchId, sent.batchId));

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

const month = (trainingId: string | null) => ({
  path: {
    things: [
      { day: 1, kind: "learn", trainingId },
      { day: 1, kind: "meet", who: { kind: "buddy" }, words: "Coffee together" },
    ],
    title: "First month in Support",
  },
});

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

function findTraining({ db: client }: TeamsWorld) {
  return client.query.teamsTrainings.findFirst({
    where: { title: "Refund a late order" },
    with: { works: true },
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

    await db
      .delete(tables.teamsProposals)
      .where(
        matching.teamsProposals({ id: { ne: proposalId }, organizationId: world.organizationId }),
      );

    const { decisions } = await get(world, { capability: seeHome });

    expect(decisions).toContainEqual(
      expect.objectContaining({
        id: proposalId,
        kind: "proposal",
        title: "Refund a late order",
        what: "course",
      }),
    );

    await expect(approve(waiting, shown.reviewed)).resolves.toStrictEqual({
      reason: "unread",
      status: "notYet",
    });

    await openAll();
    const signed = await sign(waiting);

    await expect(findTraining(world)).resolves.toBeUndefined();
    await expect(signed()).resolves.toStrictEqual({ status: "applied" });

    const training = await findTraining(world);

    expect(training?.state).toBe("ready");
    expect(training?.works.length).toBeGreaterThan(0);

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
    const waits = { mediaUnconfirmed: true } satisfies Filter<"contentFixes">;
    await db.update(tables.contentFixes).set(waits).where(eq(tables.contentFixes.batchId, batchId));

    const make = (persona: Persona) =>
      world.as(persona, () => makeProposedMedia({ batchId, organizationId }));

    await expect(make("nina")).resolves.toMatchObject({ status: "forbidden" });
    await expect(make("writer")).resolves.toStrictEqual({ status: "started" });

    await db.update(tables.contentFixes).set(waits).where(eq(tables.contentFixes.batchId, batchId));
    await askFor(world, { batchId, give: toSupport(world, { kind: "newCourse" }) });

    await expect(make("writer")).resolves.toStrictEqual({ status: "forbidden" });

    await expect(
      db.$count(tables.contentFixes, matching.contentFixes({ batchId, ...waits })),
    ).resolves.toBe(1);

    await expect(make("victor")).resolves.toStrictEqual({ status: "started" });
  });

  it("isn't approved by an old page, once its AI added something to it", async () => {
    const waiting = await waitingCourse();
    const { batchId, openAll, proposalId, world } = waiting;
    await openAll();
    const signed = await sign(waiting);

    await askFor(world, {
      batchId,
      give: { to: { kind: "everyone" }, what: { kind: "newCourse" } },
      situation: { page: READY_SITUATIONS[0]?.page },
    });

    await expect(signed()).resolves.toMatchObject({ status: "notYet" });

    const added = { partId: proposalId, proposalId };
    await get(world, { as: "victor", capability: openProposalPart, sent: added });

    await expect(signed()).resolves.toStrictEqual({ status: "changed" });
    await expect(findTraining(world)).resolves.toBeUndefined();
  });

  it("isn't approved by somebody who stops running the company as they press", async () => {
    const waiting = await waitingCourse();
    const { openAll, world } = waiting;
    await openAll();
    const signed = await sign(waiting);

    await expect(
      actWhileDeciding({
        act: signed,
        decide: ({ db: client }) =>
          client
            .update(tables.teamsPeople)
            .set({ role: "learns" })
            .where(eq(tables.teamsPeople.id, world.people.victor.id)),
        organizationId: world.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "changed" });

    await expect(findTraining(world)).resolves.toBeUndefined();
  });

  it("isn't approved on a public page's way in, by whoever only writes, or by somebody from outside", async () => {
    const waiting = await waitingCourse();
    const { batchId, openAll, see, world } = waiting;
    const other = await payingWorld();
    await openAll();
    const { reviewed } = await see();
    const { organizationId } = world;
    const fixes = await db.query.contentFixes.findMany({ where: { batchId } });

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

    await expect(findTraining(world)).resolves.toBeUndefined();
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

    await expect(world.db.$count(tables.teamsPaths)).resolves.toBe(0);

    const signed = await sign({ proposalId, see, world });

    await expect(signed()).resolves.toMatchObject({ status: "applied" });

    await expect(world.db.query.teamsPaths.findMany()).resolves.toMatchObject([
      { title: "First month in Support" },
    ]);

    await expect(
      world.db.$count(
        tables.teamsAssignments,
        matching.teamsAssignments({ pathId: { isNotNull: true } }),
      ),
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
    await expect(findTraining(world)).resolves.toBeUndefined();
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

    await world.db
      .update(tables.teamsAssignments)
      .set({ stoppedAt: new Date() })
      .where(eq(tables.teamsAssignments.trainingId, trainingId));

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
      world.db.$count(
        tables.teamsAssignments,
        eq(tables.teamsAssignments.trainingId, world.draft.trainingId),
      );

    await expect(count()).resolves.toBe(0);

    await world.db
      .delete(tables.teamsPoints)
      .where(eq(tables.teamsPoints.trainingId, world.draft.trainingId));

    await world.db
      .update(tables.teamsTrainings)
      .set({ brief: {}, state: "ready" })
      .where(eq(tables.teamsTrainings.id, world.draft.trainingId));

    await world.db
      .update(tables.teamsEditions)
      .set({ readyAt: new Date() })
      .where(eq(tables.teamsEditions.trainingId, world.draft.trainingId));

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

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await world.db
      .update(tables.teamsEditions)
      .set({ readyAt: new Date() })
      .where(eq(tables.teamsEditions.trainingId, trainingId));

    await expect(ask(world, { as: "victor", capability: give, sent })).resolves.toMatchObject({
      reason: "openPoints",
    });

    await expect(
      world.db.$count(tables.teamsWorks, eq(tables.teamsWorks.trainingId, trainingId)),
    ).resolves.toBe(0);

    expect(stopGiving.tool).toBe(false);
  });
});
