import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type Persona,
  type TeamsWorld,
  makeCompany,
  makeTeamsWorld,
} from "../_test-utils/teams-world";
import { type TeamsCapability } from "../access/define-teams-capability";
import { runOwnCapability } from "../access/run-own-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { seeMyCourses } from "../today/see-my-courses";
import { readToday } from "./_utils/read-today";
import { comeBack } from "./away";
import { changeGroupPeople } from "./change-group-people";
import { changeRole } from "./change-role";
import { endLastDays } from "./end-last-days";
import { listWhoLeft } from "./list-who-left";
import { endStay, openStay, openWaitingStays } from "./stays";
import { bringBackPerson, takeOutPerson } from "./take-out";

const NOW = new Date("2026-05-04T15:00:00.000Z");
const TODAY = new Date("2026-05-04");

function pay(organizationId: string, attrs: { endedAt?: Date } = {}) {
  return prisma.subscription.create({
    data: {
      periodEnd: new Date("2026-06-01"),
      periodStart: new Date("2026-05-01"),
      plan: "teams",
      referenceId: organizationId,
      status: "active",
      stripeSubscriptionId: `sub_${organizationId}`,
      ...attrs,
    },
  });
}

async function addPerson(company: Awaited<ReturnType<typeof makeCompany>>, name: string) {
  const user = await userFixture({ name });

  return company.db.teamsPerson.create({ data: { approvedAt: NOW, name, userId: user.id } });
}

describe("a company's first people", () => {
  it("is one alone for free, and the second waits for a plan, even when two join at once", async () => {
    const company = await makeCompany();
    const { db, organizationId } = company;
    const both = await Promise.all([addPerson(company, "Paula"), addPerson(company, "Beto")]);

    const join = (personId: string) =>
      prisma.$transaction((tx) => openStay(tx, { now: NOW, organizationId, personId }));

    const answers = await Promise.all(both.map(({ id }) => join(id)));

    expect(answers.toSorted()).toStrictEqual(["needsPlan", "opened"]);

    await pay(organizationId);

    await expect(
      prisma.$transaction((tx) => openWaitingStays(tx, { now: NOW, organizationId })),
    ).resolves.toBe(1);

    await expect(
      prisma.$transaction((tx) => openWaitingStays(tx, { now: NOW, organizationId })),
    ).resolves.toBe(0);

    await expect(db.teamsStay.findMany({ orderBy: { id: "asc" } })).resolves.toMatchObject([
      { fromDay: TODAY, toDay: null },
      { fromDay: TODAY, toDay: null },
    ]);
  });

  it("wait for a yes and for their first day", async () => {
    const company = await makeCompany();
    const { db, organizationId } = company;

    const [asked, starting] = await db.teamsPerson.createManyAndReturn({
      data: [
        { name: "Asked to join" },
        { approvedAt: NOW, firstDay: new Date("2026-05-11"), name: "Starts Monday" },
      ],
    });

    const open = (personId = "", now = NOW) =>
      prisma.$transaction((tx) => openStay(tx, { now, organizationId, personId }));

    await expect(open(asked?.id)).resolves.toBe("notYet");
    await expect(open(starting?.id)).resolves.toBe("notYet");

    await expect(
      prisma.$transaction((tx) =>
        openWaitingStays(tx, { now: new Date("2026-05-11T09:00:00.000Z"), organizationId }),
      ),
    ).resolves.toBe(1);
  });
});

describe("somebody who comes and goes", () => {
  let world: TeamsWorld;

  beforeEach(async () => {
    world = await makeTeamsWorld();
  });

  const run = (capability: TeamsCapability, sent: object, persona: Persona = "maya") =>
    world.as(persona, () =>
      runTeamsCapability({ capability, company: world.organizationId, sent }),
    );

  const worksOf = (persona: Persona) =>
    world.db.teamsWork.findMany({ where: { personId: world.people[persona].id } });

  it("gets what a team was given when they join it, and keeps only what they started when they go", async () => {
    const { db, groupId, lifting, people, refunds } = world;

    await db.teamsWork.updateMany({
      data: { startedOn: TODAY },
      where: { id: refunds.workOf("nina") },
    });

    const both = [people.nina.id, people.noah.id];

    await expect(
      run(changeGroupPeople, {
        groups: [
          { groupId: groupId("Support"), remove: both },
          { add: both, groupId: groupId("Warehouse") },
        ],
      }),
    ).resolves.toStrictEqual({ data: { people: 2 }, status: "ready" });

    const history = await db.teamsHistory.findFirst({ where: { what: "changeGroupPeople" } });

    expect(history).toMatchObject({
      after: { into: ["Warehouse"], isMove: true, who: ["Nina Park", "Noah Fischer"] },
      before: { outOf: ["Support"], who: ["Nina Park", "Noah Fischer"] },
    });

    // One message each, however much the new team brings.
    const told = await db.teamsMessage.findMany({ where: { kind: "given" } });

    expect(told.map(({ personId }) => personId).toSorted()).toStrictEqual(both.toSorted());

    // Nobody else moved, and whoever leads each team still does.
    const others = await db.teamsGroupPerson.findMany({
      where: { personId: { in: [people.leo.id, people.elena.id] } },
    });

    expect(others.map(({ groupId: id, leads }) => ({ id, leads }))).toStrictEqual(
      expect.arrayContaining([
        { id: groupId("Support"), leads: true },
        { id: groupId("Warehouse"), leads: true },
      ]),
    );

    const [ninas, noahs] = await Promise.all([worksOf("nina"), worksOf("noah")]);

    expect(new Set(ninas.map(({ trainingId }) => trainingId))).toStrictEqual(
      new Set([refunds.trainingId, lifting.trainingId]),
    );

    expect(noahs.map(({ trainingId }) => trainingId)).toStrictEqual([lifting.trainingId]);
  });

  it("is out on their next tap, and what they kept right goes to whoever leads them", async () => {
    const { db, people, refunds } = world;

    await db.teamsLink.create({
      data: {
        digest: `made-by-${people.writer.id}`,
        endsAt: new Date("2099-01-01"),
        kind: "join",
        madeById: people.writer.id,
      },
    });

    await expect(run(takeOutPerson, { personId: people.writer.id })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      world.as("writer", () =>
        runOwnCapability({ capability: seeMyCourses, company: world.address, sent: {} }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });

    const [training, link, stay, works] = await Promise.all([
      db.teamsTraining.findFirst({ where: { id: refunds.trainingId } }),
      db.teamsLink.findFirst({ where: { madeById: people.writer.id } }),
      db.teamsStay.findFirst({ where: { personId: people.writer.id } }),
      worksOf("writer"),
    ]);

    expect(training?.keeperId).toBe(people.leo.id);
    expect(link?.stoppedAt).not.toBeNull();
    expect(stay?.toDay).not.toBeNull();
    expect(works).toStrictEqual([]);
  });

  it("hands over what only they answered about, whichever of the two they were", async () => {
    const { db, people, refunds } = world;
    const { trainingId } = refunds;

    const other = await db.teamsTraining.create({
      data: { otherAnswererId: people.nina.id, state: "ready", title: "Our woods" },
    });

    await db.teamsTraining.updateMany({
      data: { answererId: people.nina.id },
      where: { id: trainingId },
    });

    await expect(run(takeOutPerson, { personId: people.nina.id })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      db.teamsTraining.findMany({
        orderBy: { createdAt: "asc" },
        select: { answererId: true, otherAnswererId: true },
        where: { id: { in: [trainingId, other.id] } },
      }),
    ).resolves.toStrictEqual([
      { answererId: people.leo.id, otherAnswererId: null },
      { answererId: null, otherAnswererId: people.leo.id },
    ]);
  });

  it("is back the same day as one day on the bill, with their list and their last day as they were", async () => {
    const { db, people, refunds } = world;
    const { id: personId } = people.noah;

    const theirs = {
      dueOn: new Date("2099-02-02"),
      excusedUntil: new Date("2099-01-12"),
      excusedWhy: "Took it at another job",
    };

    const leavesOn = new Date("2099-03-31");
    await db.teamsWork.updateMany({ data: theirs, where: { id: refunds.workOf("noah") } });
    await db.teamsPerson.updateMany({ data: { leavesOn }, where: { id: personId } });

    await run(takeOutPerson, { personId });

    await expect(worksOf("noah")).resolves.toStrictEqual([]);

    await run(bringBackPerson, { personId });

    await expect(db.teamsStay.findMany({ where: { personId } })).resolves.toMatchObject([
      { toDay: null },
    ]);

    await expect(worksOf("noah")).resolves.toMatchObject([theirs]);

    await expect(db.teamsPerson.findFirst({ where: { id: personId } })).resolves.toMatchObject({
      leavesOn,
    });
  });

  it("is on nobody's list twice, and is back as they were when they were only waiting to start", async () => {
    const { db, organizationId, people } = world;

    const soon = await db.teamsPerson.create({
      data: {
        approvedAt: NOW,
        email: "soon@finch.example",
        firstDay: new Date("2099-01-04"),
        inviteDigest: `soon-${organizationId}`,
        inviteEndsAt: new Date("2099-01-04"),
        name: "Hugo Silva",
      },
    });

    const listLeft = async () => {
      const left = await run(listWhoLeft, {});
      return left.status === "ready" ? listWhoLeft.output.parse(left.data).people : [];
    };

    await run(takeOutPerson, { personId: soon.id });
    await run(takeOutPerson, { personId: people.noah.id });

    // Somebody who left long ago has nothing to come back to.
    const longAgo = new Date("2026-01-05");
    const { id: personId } = people.former;
    await db.teamsPerson.updateMany({ data: { leftOn: longAgo }, where: { id: personId } });

    await db.teamsStay.updateMany({
      data: { fromDay: longAgo, toDay: longAgo },
      where: { personId },
    });

    const left = await listLeft();

    expect(left.map(({ name }) => name).toSorted()).toStrictEqual(["Hugo Silva", "Noah Fischer"]);

    await expect(run(bringBackPerson, { personId: soon.id })).resolves.toMatchObject({
      status: "ready",
    });

    // The invitation they had works again, and nobody writes to them.
    await expect(db.teamsPerson.findFirst({ where: { id: soon.id } })).resolves.toMatchObject({
      inviteDigest: soon.inviteDigest,
      leftOn: null,
    });

    await expect(db.teamsStay.count({ where: { personId: soon.id } })).resolves.toBe(0);
    await expect(db.teamsMessage.count({ where: { personId: soon.id } })).resolves.toBe(0);
    await expect(listLeft()).resolves.toMatchObject([{ name: "Noah Fischer" }]);
  });

  it("undoes the whole press the same day: their role, their team and what went to somebody else", async () => {
    const { db, groupId, people, refunds } = world;
    const { id: personId } = people.leo;
    const { trainingId } = refunds;

    await db.teamsPerson.updateMany({ data: { role: "writes" }, where: { id: personId } });

    await db.teamsTraining.updateMany({
      data: { answererId: people.nina.id, keeperId: personId, otherAnswererId: personId },
      where: { id: trainingId },
    });

    const link = await db.teamsLink.create({
      data: {
        digest: `made-by-${personId}`,
        endsAt: new Date("2099-01-01"),
        kind: "join",
        madeById: personId,
      },
    });

    const readTheirs = async () => {
      const [person, training, member, saved] = await Promise.all([
        db.teamsPerson.findFirst({ where: { id: personId } }),
        db.teamsTraining.findFirst({ where: { id: trainingId } }),
        db.teamsGroupPerson.findFirst({ where: { groupId: groupId("Support"), personId } }),
        db.teamsLink.findFirst({ where: { id: link.id } }),
      ]);

      return {
        answers: [training?.answererId, training?.otherAnswererId],
        keeps: training?.keeperId === personId,
        leads: member?.leads,
        linkWorks: saved?.stoppedAt === null,
        role: person?.role,
      };
    };

    const before = await readTheirs();

    await run(takeOutPerson, { personId });

    await expect(readTheirs()).resolves.toMatchObject({
      keeps: false,
      leads: false,
      linkWorks: false,
      role: "learns",
    });

    await expect(run(bringBackPerson, { personId })).resolves.toMatchObject({
      data: { lost: { leads: [], role: null } },
      status: "ready",
    });

    await expect(readTheirs()).resolves.toStrictEqual(before);
  });

  it("gives a team both its leads back whoever is back first, and the history says each once", async () => {
    const { db, groupId, people } = world;
    const support = groupId("Support");
    const both = [people.leo.id, people.marcus.id];
    await run(changeGroupPeople, { groups: [{ groupId: support, leads: both }] });

    for (const capability of [takeOutPerson, bringBackPerson]) {
      for (const personId of both) {
        // oxlint-disable-next-line no-await-in-loop -- One press after another, in the order they left.
        await run(capability, { personId });
      }
    }

    // Somebody else had the list open too.
    await expect(
      run(bringBackPerson, { personId: people.leo.id }, "victor"),
    ).resolves.toMatchObject({ status: "ready" });

    const leads = await db.teamsGroupPerson.findMany({ where: { groupId: support, leads: true } });
    const said = await db.teamsHistory.count({ where: { what: "bringBackPerson" } });

    expect(new Set(leads.map(({ personId }) => personId))).toStrictEqual(new Set(both));
    expect(said).toBe(2);
  });

  it("keeps what somebody chose while they were out, and an owner's role for an owner to give", async () => {
    const { db, groupId, people, refunds } = world;
    const leo = people.leo.id;
    const noah = people.noah.id;
    const support = groupId("Support");
    const course = { id: refunds.trainingId };

    await db.teamsTraining.updateMany({ data: { keeperId: leo }, where: course });
    await run(takeOutPerson, { personId: leo });
    await db.teamsTraining.updateMany({ data: { keeperId: people.nina.id }, where: course });
    await run(changeGroupPeople, { groups: [{ groupId: support, leads: [people.marcus.id] }] });

    await expect(run(bringBackPerson, { personId: leo })).resolves.toMatchObject({
      data: { lost: { leads: [], role: null } },
      status: "ready",
    });

    await expect(db.teamsTraining.findFirst({ where: course })).resolves.toMatchObject({
      keeperId: people.nina.id,
    });

    await expect(
      db.teamsGroupPerson.findMany({
        select: { personId: true },
        where: { groupId: support, leads: true },
      }),
    ).resolves.toStrictEqual([{ personId: people.marcus.id }]);

    // One owner takes out another, and Maya, who only runs it, brings them back.
    await db.teamsPerson.updateMany({ data: { role: "owns" }, where: { id: noah } });
    await run(takeOutPerson, { personId: noah }, "victor");

    await expect(run(bringBackPerson, { personId: noah })).resolves.toMatchObject({
      data: { lost: { role: "owns" } },
    });

    await expect(db.teamsPerson.findFirst({ where: { id: noah } })).resolves.toMatchObject({
      role: "learns",
    });
  });

  it("never gives back a role taken away since they were last back", async () => {
    const { db, organizationId, people } = world;
    const { id: personId } = people.noah;

    await run(changeRole, { personId, role: "runs" });
    await run(takeOutPerson, { personId });
    await run(bringBackPerson, { personId });
    await run(changeRole, { personId, role: "learns" });

    // The same day, by something that isn't that press, such as a list.
    await prisma.$transaction((tx) => endStay(tx, { now: new Date(), organizationId, personId }));

    await expect(run(bringBackPerson, { personId })).resolves.toMatchObject({
      data: { lost: { leads: [], role: null } },
    });

    await expect(db.teamsPerson.findFirst({ where: { id: personId } })).resolves.toMatchObject({
      role: "learns",
    });
  });

  it("is back another day as somebody who learns, and says what they did before", async () => {
    const { db, people } = world;
    const { id: personId } = people.leo;

    await db.teamsPerson.updateMany({ data: { role: "writes" }, where: { id: personId } });
    await run(takeOutPerson, { personId });

    vi.useFakeTimers({ now: Date.now() + 3 * MS_PER_DAY, toFake: ["Date"] });
    const back = await run(bringBackPerson, { personId });
    vi.useRealTimers();

    expect(back).toMatchObject({
      data: { lost: { leads: ["Support"], role: "writes" } },
      status: "ready",
    });

    await expect(db.teamsPerson.findFirst({ where: { id: personId } })).resolves.toMatchObject({
      leftOn: null,
      role: "learns",
    });
  });

  it("counts until the day it's said, whatever last day somebody types, and the record says that one", async () => {
    const { db, people } = world;
    const { id: personId } = people.noah;
    const { today } = await readToday(db, new Date());

    await run(takeOutPerson, { day: "2026-03-05", personId });

    await expect(db.teamsStay.findMany({ where: { personId } })).resolves.toMatchObject([
      { toDay: today },
    ]);

    await expect(db.teamsPerson.findFirst({ where: { id: personId } })).resolves.toMatchObject({
      leftOn: new Date("2026-03-05"),
    });

    await expect(
      db.teamsHistory.findFirst({ where: { what: "takeOutPerson" } }),
    ).resolves.toMatchObject({ after: { day: "2026-03-05", there: false } });
  });

  it("counts until a last day that was set while it was ahead", async () => {
    const { db, organizationId, people } = world;
    const { id: personId } = people.noah;
    const lastDay = new Date("2026-05-01");
    await db.teamsPerson.updateMany({ data: { leavesOn: lastDay }, where: { id: personId } });

    await endLastDays({ now: NOW, organizationId });

    await expect(db.teamsStay.findMany({ where: { personId } })).resolves.toMatchObject([
      { toDay: lastDay },
    ]);

    await expect(db.teamsPerson.findFirst({ where: { id: personId } })).resolves.toMatchObject({
      leftOn: lastDay,
    });
  });

  it("can't come back to a number somebody else has by now", async () => {
    const { db, people } = world;
    const { id: personId } = people.noah;

    await db.teamsPerson.updateMany({ data: { number: "1042" }, where: { id: personId } });
    await run(takeOutPerson, { personId });
    await db.teamsPerson.updateMany({ data: { number: "1042" }, where: { id: people.nina.id } });

    await expect(run(bringBackPerson, { personId })).resolves.toStrictEqual({
      reason: "taken",
      status: "refused",
    });
  });

  it("has the days they were away added to their dates, and gets what was given meanwhile", async () => {
    const { db, groupId, organizationId, people, refunds } = world;

    await db.teamsWork.updateMany({
      data: { dueOn: new Date("2026-04-30") },
      where: { id: refunds.workOf("nina") },
    });

    await db.teamsPerson.updateMany({
      data: { awayFrom: new Date("2026-04-20"), awayUntil: TODAY },
      where: { id: people.nina.id },
    });

    await prisma.$executeRaw`
      UPDATE teams_works SET created_at = '2026-04-01' WHERE id = ${refunds.workOf("nina")}::uuid`;

    const task = await db.teamsAssignment.create({
      data: {
        createdAt: new Date("2026-04-25T12:00:00.000Z"),
        dueOn: new Date("2026-05-01"),
        kind: "task",
        words: "Try the new headset",
      },
    });

    await db.teamsAssignmentTarget.create({
      data: { assignmentId: task.id, groupId: groupId("Support") },
    });

    const back = () =>
      prisma.$transaction((tx) =>
        comeBack(tx, { now: NOW, organizationId, personId: people.nina.id }),
      );

    await expect(back()).resolves.toBe(true);
    await expect(back()).resolves.toBe(false);

    const works = await worksOf("nina");

    expect(new Map(works.map(({ assignmentId, dueOn }) => [assignmentId, dueOn]))).toStrictEqual(
      new Map([
        [refunds.assignmentId, new Date("2026-05-14")],
        [task.id, new Date("2026-05-10")],
      ]),
    );
  });

  it("counts from the day they came onto the list, however long ago they were hired", async () => {
    const { db, organizationId } = world;

    const [open, closed] = await db.teamsTraining.createManyAndReturn({
      data: ["Closing the shop", "The spring sale"].map((title) => ({ state: "ready", title })),
    });

    const given = { createdAt: new Date("2026-03-02T15:00:00Z"), forEveryone: true };
    const dueOn = new Date("2026-03-12");

    await db.teamsAssignment.createMany({
      data: [
        { ...given, dueOn, kind: "training", trainingId: open?.id },
        { ...given, dueOn, kind: "training", trainingId: closed?.id, whoeverJoins: false },
      ],
    });

    const { id: personId } = await db.teamsPerson.create({
      data: { approvedAt: NOW, firstDay: new Date("2015-02-01"), name: "Rosa Lind" },
    });

    await prisma.$transaction((tx) => openStay(tx, { now: NOW, organizationId, personId }));

    await expect(
      db.teamsWork.findMany({
        select: { dueOn: true, trainingId: true },
        where: { personId, trainingId: { in: [open?.id ?? "", closed?.id ?? ""] } },
      }),
    ).resolves.toStrictEqual([{ dueOn: new Date("2026-05-14"), trainingId: open?.id }]);
  });

  it("comes and goes by the date where the company is, late in the evening too", async () => {
    const { db, organizationId, people } = world;
    // Ten at night on May 4 in New York, and already May 5 in UTC.
    const evening = new Date("2026-05-05T02:00:00.000Z");
    const { id: personId } = people.noah;

    const [tomorrow] = await db.teamsPerson.createManyAndReturn({
      data: [{ approvedAt: NOW, firstDay: new Date("2026-05-05"), name: "Hugo Silva" }],
    });

    await prisma.$transaction((tx) => endStay(tx, { now: evening, organizationId, personId }));

    await expect(db.teamsPerson.findFirst({ where: { id: personId } })).resolves.toMatchObject({
      leftOn: TODAY,
    });

    await expect(
      prisma.$transaction((tx) =>
        openStay(tx, { now: evening, organizationId, personId: tomorrow?.id ?? "" }),
      ),
    ).resolves.toBe("notYet");
  });

  it("leaves one owner, whoever asks and however many ask at once", async () => {
    const { maya, victor } = world.people;

    await expect(
      run(changeRole, { personId: maya.id, role: "owns" }, "maya"),
    ).resolves.toStrictEqual({ reason: "ownersOnly", status: "refused" });

    await run(changeRole, { personId: maya.id, role: "owns" }, "victor");

    const answers = await Promise.all([
      run(changeRole, { personId: victor.id, role: "learns" }, "maya"),
      run(changeRole, { personId: maya.id, role: "learns" }, "victor"),
    ]);

    // Whoever is second isn't an owner anymore by the time it's their turn.
    expect(answers.filter(({ status }) => status === "ready")).toHaveLength(1);
    await expect(world.db.teamsPerson.count({ where: { role: "owns" } })).resolves.toBe(1);

    const [owner] = await world.db.teamsPerson.findMany({ where: { role: "owns" } });

    await expect(
      prisma.$transaction((tx) =>
        endStay(tx, { now: NOW, organizationId: world.organizationId, personId: owner?.id ?? "" }),
      ),
    ).resolves.toBe("lastOwner");
  });
});
