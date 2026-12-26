import { type TransactionClient, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { holdLock } from "../../_test-utils/learner-lock";
import { createRandomCode } from "../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../certificates/certificate-contract";
import { actWhileDeciding, actWhileHeld } from "../_test-utils/act-while";
import { get } from "../_test-utils/ask-teams";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeWorkingHours } from "../messages/change-working-hours";
import { changePath } from "../path/change-path";
import { givePath } from "../path/give-path";
import { makePath } from "../path/make-path";
import { seePath } from "../path/see-paths";
import { shareCompany } from "../people/_utils/lock-company";
import { changeRole } from "../people/change-role";
import { makeGroup } from "../people/groups";
import { endStay, openStay } from "../people/stays";
import { addOutsideProofs } from "../proof/_utils/outside-proof";
import { correctProof } from "../proof/correct-proof";
import { openPerson } from "../results/see-person";
import { getNoticeVersion } from "../settings/notice-version";
import { markNoticeRead } from "../settings/own-notice";
import { lockPeople, lockWorks } from "../work/_utils/lock-people";
import { finishWork, startWork } from "../work/finish-work";
import { type OwnCapability, type TeamsCapability } from "./define-teams-capability";
import { runOwnCapability } from "./run-own-capability";
import { runTeamsCapability } from "./run-teams-capability";
import { type SystemDb, systemDb } from "./system-db";

const AT_ONCE = 100;
const NOTICE = { language: "en", version: getNoticeVersion(null), words: "What the company sees" };

const task = (words: string, day: number) => ({ at: null, day, kind: "do", who: null, words });

describe("a change on its way while somebody decides who may do what", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  const written = () => world.organizationId.toUpperCase();

  const run = (capability: TeamsCapability, sent: object, persona: Persona) =>
    world.as(persona, () => runTeamsCapability({ capability, company: written(), sent }));

  const runOwn = (capability: OwnCapability, sent: object, persona: Persona) =>
    world.as(persona, () => runOwnCapability({ capability, company: written(), sent }));

  const during = <T>(
    decide: (given: { db: SystemDb; tx: TransactionClient }) => Promise<unknown>,
    act: () => Promise<T>,
  ): Promise<T> => actWhileDeciding({ act, decide, organizationId: world.organizationId });

  const setRole = (database: SystemDb, persona: Persona, role: "learns" | "owns" | "runs") =>
    database
      .update(tables.teamsPeople)
      .set({ role })
      .where(eq(tables.teamsPeople.id, world.people[persona].id));

  const takeOut =
    (persona: Persona) =>
    ({ tx }: { tx: TransactionClient }) =>
      endStay(tx, {
        now: new Date(),
        organizationId: world.organizationId,
        personId: world.people[persona].id,
      });

  const bringBack = (persona: Persona) =>
    db.transaction((tx) =>
      openStay(tx, {
        now: new Date(),
        organizationId: world.organizationId,
        personId: world.people[persona].id,
      }),
    );

  it("isn't made by somebody who stopped being an owner, an owner least of all", async () => {
    const { marcus, maya } = world.people;
    const makeOwner = () => run(changeRole, { personId: marcus.id, role: "owns" }, "maya");

    await setRole(world.db, "maya", "owns");

    await expect(
      during(({ db: client }) => setRole(client, "maya", "learns"), makeOwner),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await setRole(world.db, "maya", "owns");

    await expect(
      during(
        ({ db: client }) => setRole(client, "maya", "learns"),
        () => run(makeGroup, { name: "Night shift" }, "maya"),
      ),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await setRole(world.db, "maya", "owns");

    await expect(during(takeOut("maya"), makeOwner)).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      world.db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: { in: [marcus.id, maya.id] }, role: "owns" }),
      ),
    ).resolves.toBe(0);

    await expect(
      world.db.$count(tables.teamsGroups, eq(tables.teamsGroups.name, "Night shift")),
    ).resolves.toBe(0);
  });

  it("isn't made by somebody taken off the list", async () => {
    await bringBack("maya");
    await setRole(world.db, "maya", "runs");

    await expect(
      during(takeOut("maya"), () => run(makeGroup, { name: "Night shift" }, "maya")),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("saves nothing of their own for somebody taken off the list", async () => {
    await expect(
      during(takeOut("noah"), () => runOwn(markNoticeRead, NOTICE, "noah")),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("opens nobody of a team they stopped leading", async () => {
    const { carla, elena } = world.people;

    await expect(
      during(
        ({ db: client }) =>
          client
            .update(tables.teamsGroupPeople)
            .set({ leads: false })
            .where(eq(tables.teamsGroupPeople.personId, elena.id)),
        () => run(openPerson, { personId: carla.id }, "elena"),
      ),
    ).resolves.toStrictEqual({ status: "forbidden" });
  });

  it("goes on when it's about their own things and they stay", async () => {
    await expect(
      during(takeOut("priya"), () => runOwn(markNoticeRead, NOTICE, "nina")),
    ).resolves.toMatchObject({ status: "ready" });
  });
});

describe("changes that leave who may do what alone", () => {
  it("run side by side, a hundred at once and on the same setting too", async () => {
    const world = await makeTeamsWorld();
    const hours = { days: [1, 2, 3], from: "08:00", to: "16:00" };

    const change = (index: number) =>
      index % 2 === 0
        ? { capability: makeGroup, sent: { name: `Shop ${index}` } }
        : { capability: changeWorkingHours, sent: { groupId: null, hours } };

    const slow = holdLock({ lock: (tx) => shareCompany(tx, world.organizationId) });
    await slow.pid;

    const answers = await world.as("victor", () =>
      Promise.all(
        Array.from({ length: AT_ONCE }, (_, index) =>
          runTeamsCapability({ company: world.organizationId, ...change(index) }),
        ),
      ),
    );

    slow.release();
    await slow.done;

    expect(answers.filter(({ status }) => status !== "ready")).toStrictEqual([]);
  });
});

describe("what somebody has, while more is given to them", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  const holdPerson = (persona: Persona) => (tx: TransactionClient) =>
    lockPeople(tx, { organizationId: world.organizationId, personIds: [world.people[persona].id] });

  /** Whatever gives to them holds them first, and then what they have. */
  const whileGiven = <T>(
    { persona, workId }: { persona: Persona; workId: string },
    act: () => Promise<T>,
  ): Promise<T> =>
    actWhileHeld(act, {
      beforeCommit: (tx) =>
        lockWorks(tx, { organizationId: world.organizationId, workIds: [workId] }),
      lock: holdPerson(persona),
    });

  /** Two tasks of a first month, the second one to change. */
  const startMonth = async (persona: Persona) => {
    const things = [task("Meet the team", 1), task("Answer a call", 2)];

    const { pathId } = await get(world, {
      as: "writer",
      capability: makePath,
      sent: { from: { kind: "rows", things, title: `First month of ${persona}` } },
    });

    const to = { day: "2099-01-05", kind: "person", personId: world.people[persona].id };
    await get(world, { capability: givePath, sent: { pathId, to } });

    const { assignmentId, id: workId } = foundRow(
      await world.db.query.teamsWorks.findFirst({
        where: { assignment: { pathId, words: "Answer a call" } },
      }),
    );

    const { rows } = await get(world, { capability: seePath, sent: { pathId } });
    const [, row] = rows;

    const change = (sent: object) =>
      get(world, {
        as: "writer",
        capability: changePath,
        sent: { change: { rowId: row?.id, ...sent }, pathId },
      });

    return {
      assignmentId,
      move: () => change({ kind: "row", thing: task("Answer a call", 3) }),
      takeOut: () => change({ kind: "takeOut" }),
      workId,
    };
  };

  it("is started and finished in one press", async () => {
    const { organizationId, refunds } = world;
    const inWork = { now: new Date(), organizationId, workId: refunds.workOf("nina") };

    const press = () =>
      db.transaction(async (tx) => {
        await startWork(tx, { ...inWork, language: "en", plannedMinutes: 15 });
        return finishWork(tx, inWork);
      });

    await expect(
      whileGiven({ persona: "nina", workId: inWork.workId }, press),
    ).resolves.toMatchObject({ status: "open" });
  });

  it("leaves their list once they took it elsewhere", async () => {
    const { db: client, organizationId, people, refunds } = world;
    const workId = refunds.workOf("noah");

    const proof = {
      doneOn: new Date("2026-04-07"),
      personId: people.noah.id,
      taughtBy: null,
      title: "Refunds after 30 days",
      trainingId: refunds.trainingId,
      validUntil: null,
    };

    const add = () =>
      db.transaction((tx) =>
        addOutsideProofs(tx, {
          confirmedBy: "Maya Torres",
          importId: null,
          now: new Date(),
          organizationId,
          proofs: [proof],
          source: "elsewhere",
        }),
      );

    await expect(whileGiven({ persona: "noah", workId }, add)).resolves.toBe(1);

    await expect(client.$count(tables.teamsWorks, eq(tables.teamsWorks.id, workId))).resolves.toBe(
      0,
    );
  });

  it("has the right day once the one they typed is corrected", async () => {
    const { db: client, people, refunds } = world;
    const workId = refunds.workOf("priya");
    const wrong = new Date("2026-04-20");

    await client
      .update(tables.teamsWorks)
      .set({ doneOn: wrong, taughtOn: wrong })
      .where(eq(tables.teamsWorks.id, workId));

    const { id: proofId } = foundRow(
      await client
        .insert(tables.teamsProofs)
        .values({
          code: createRandomCode(CERTIFICATE_CODE_LENGTH),
          doneOn: wrong,
          personId: people.priya.id,
          personName: "Priya Raman",
          source: "inPerson",
          taughtOn: wrong,
          title: "Refunds after 30 days",
          trainingId: refunds.trainingId,
          workId,
        })
        .returning(),
    );

    const sent = { changes: { taughtOn: "2026-04-02" }, proofId, why: "Typed wrong" };

    await whileGiven({ persona: "priya", workId }, () =>
      get(world, { capability: correctProof, sent }),
    );

    await expect(
      client.query.teamsWorks.findFirst({ where: { id: workId } }),
    ).resolves.toMatchObject({ taughtOn: new Date("2026-04-02") });
  });

  it("moves with its day of a first month, and goes once that's taken out", async () => {
    const { move, takeOut, workId } = await startMonth("marcus");
    const find = () => world.db.query.teamsWorks.findFirst({ where: { id: workId } });

    await whileGiven({ persona: "marcus", workId }, move);

    await expect(find()).resolves.toMatchObject({ dueOn: new Date("2099-01-07") });

    await whileGiven({ persona: "marcus", workId }, takeOut);

    await expect(find()).resolves.toBeUndefined();
  });

  it("moves with its first month while its course is put away", async () => {
    const { assignmentId, move, workId } = await startMonth("leo");

    // What's given stops first, and then whoever has it is held.
    const putAway = {
      beforeCommit: holdPerson("leo"),
      lock: (tx: TransactionClient) =>
        systemDb(tx, world.organizationId)
          .update(tables.teamsAssignments)
          .set({ updatedAt: new Date() })
          .where(eq(tables.teamsAssignments.id, assignmentId)),
    };

    await actWhileHeld(move, putAway);

    await expect(
      world.db.query.teamsWorks.findFirst({ where: { id: workId } }),
    ).resolves.toMatchObject({ dueOn: new Date("2099-01-07") });
  });
});
