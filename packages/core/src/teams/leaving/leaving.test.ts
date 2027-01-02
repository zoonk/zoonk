import {
  type Filter,
  type TeamsProof,
  db as database,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listMyShown, takePracticeBack } from "../../practice/show-practice";
import { ask, get } from "../_test-utils/ask-teams";
import { sheetOf } from "../_test-utils/files-of";
import { sendMessage } from "../_test-utils/send-message";
import { signedInAs } from "../_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { approvePeople, listWaitingPeople } from "../joining/answer-people";
import { joinWithLink } from "../joining/ask-to-join";
import { findDoor } from "../joining/find-door";
import { makeJoinLink } from "../joining/join-links";
import { listDueMessages } from "../messages/send-messages";
import { bringBackPerson, takeOutPerson } from "../people/take-out";
import { correctProof } from "../proof/correct-proof";
import { readCertificate } from "../proof/read-certificate";
import { seeMyCertificates } from "../proof/sent-certificates";
import { undoPastTraining } from "../proof/undo-past-training";
import { excusePerson } from "../required/excuse";
import { readRequired } from "../required/read-required";
import { addSignedSheet, recordTaught } from "../required/record-taught";
import { seePerson } from "../results/see-person";
import { closeLastDays } from "../today/company-day";
import { seeToday } from "../today/see-today";
import { changeLastDay, seePlace } from "./change-last-day";
import { seeLeaving } from "./see-leaving";
import { seeLeft } from "./see-left";

const NOW = new Date("2026-06-03T14:00:00Z");
const LAST_DAY = "2026-06-12";
const ON_THE_DAY = new Date("2026-06-12T12:00:00Z");
const THE_DAY_AFTER = new Date("2026-06-13T12:00:00Z");

function giveCertificate(
  world: TeamsWorld,
  title: string,
  attrs: Partial<
    Pick<TeamsProof, "doneOn" | "importId" | "keepUntil" | "source" | "taughtOn" | "validUntil">
  > = {},
) {
  const { db, people, refunds } = world;

  return db
    .insert(tables.teamsProofs)
    .values({
      code: crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(),
      doneOn: new Date("2026-05-20"),
      personId: people.nina.id,
      personName: "Nina Park",
      source: "here",
      title,
      trainingId: refunds.trainingId,
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

/** What they're written as they leave, of everything due by then. */
async function readLeftMessages(world: TeamsWorld, now: Date) {
  const ids = await listDueMessages(now, world.organizationId);
  const taken = await Promise.all(ids.map((id) => sendMessage({ id, now })));
  return taken.flatMap((message) => (message?.kind === "left" ? [message.facts] : []));
}

describe("somebody who leaves", () => {
  beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ["Date"] }));

  it("sees what goes with them until their last day, and is out once it passes", async () => {
    const world = await makeTeamsWorld();
    const { nina } = world.people;
    const { code } = await giveCertificate(world, "Refunds");
    const asked = await giveCertificate(world, "Lifting", { keepUntil: new Date("2029-05-20") });

    await get(world, { capability: changeLastDay, sent: { day: LAST_DAY, personId: nina.id } });

    await expect(get(world, { as: "nina", capability: seeToday })).resolves.toMatchObject({
      leavesOn: new Date(LAST_DAY),
    });

    await expect(get(world, { as: "nina", capability: seeLeaving })).resolves.toStrictEqual({
      codes: expect.arrayContaining([code, asked.code]),
      hasPasskey: false,
      leavesOn: new Date(LAST_DAY),
    });

    vi.setSystemTime(ON_THE_DAY);
    await closeLastDays({ now: ON_THE_DAY, organizationId: world.organizationId });

    await expect(get(world, { as: "nina", capability: seeLeaving })).resolves.toBeDefined();

    vi.setSystemTime(THE_DAY_AFTER);
    await closeLastDays({ now: THE_DAY_AFTER, organizationId: world.organizationId });

    await expect(ask(world, { as: "nina", capability: seeToday })).resolves.toMatchObject({
      status: "notFound",
    });

    await expect(readCertificate(code)).resolves.toMatchObject({ code, title: "Refunds" });

    const longAfter = new Date("2029-07-13T12:00:00Z");
    vi.setSystemTime(longAfter);
    await closeLastDays({ now: longAfter, organizationId: world.organizationId });

    await expect(readCertificate(code)).resolves.not.toBeNull();
    await expect(readCertificate(asked.code)).resolves.not.toBeNull();
  });

  it("keeps their certificates open once they left, and nothing else, and writes where on their last day", async () => {
    const world = await makeTeamsWorld();
    const { nina } = world.people;
    const { code } = await giveCertificate(world, "Refunds");
    const seen = () => world.as("nina", () => seeLeft(world.address));

    const leave = (now: Date) => {
      vi.setSystemTime(now);
      return readLeftMessages(world, now);
    };

    const setLastDay = (day: string | null) =>
      get(world, { capability: changeLastDay, sent: { day, personId: nina.id } });

    // Moved to later, the first day says nothing.
    await setLastDay("2026-06-10");
    await setLastDay(LAST_DAY);

    await expect(seen()).resolves.toBeNull();
    await expect(leave(new Date("2026-06-10T16:00:00Z"))).resolves.toStrictEqual([]);

    await expect(leave(new Date("2026-06-12T16:00:00Z"))).resolves.toStrictEqual([
      { certificates: 1, hasLeft: false },
    ]);

    vi.setSystemTime(THE_DAY_AFTER);
    await closeLastDays({ now: THE_DAY_AFTER, organizationId: world.organizationId });

    await expect(leave(new Date("2026-06-15T16:00:00Z"))).resolves.toStrictEqual([]);
    await expect(seen()).resolves.toMatchObject({ codes: [code], hasPasskey: false });

    await database
      .insert(tables.passkeys)
      .values({
        backedUp: true,
        counter: 0,
        credentialID: code,
        deviceType: "multiDevice",
        publicKey: code,
        userId: nina.userId,
      });

    await expect(seen()).resolves.toMatchObject({ hasPasskey: true });

    await expect(world.as("nina", () => findDoor(world.address))).resolves.toStrictEqual({
      status: "left",
    });

    const stranger = await userFixture();

    await expect(signedInAs(stranger.id, () => seeLeft(world.address))).resolves.toBeNull();
  });

  it("writes to whoever is taken out an hour later, unless they're back by then", async () => {
    const world = await makeTeamsWorld();
    const { id: personId } = world.people.nina;
    await giveCertificate(world, "Refunds");
    const later = new Date(NOW.getTime() + 2 * MS_PER_HOUR);

    const readDue = () => readLeftMessages(world, later);

    await get(world, { capability: takeOutPerson, sent: { personId } });
    await get(world, { capability: bringBackPerson, sent: { personId } });

    await expect(readDue()).resolves.toStrictEqual([]);

    await get(world, { capability: takeOutPerson, sent: { personId } });

    await expect(readDue()).resolves.toStrictEqual([{ certificates: 1, hasLeft: true }]);
  });

  it("finds what was theirs when they join again, which makes them a new row", async () => {
    const world = await makeTeamsWorld();
    const { id: personId } = world.people.nina;
    const { code } = await giveCertificate(world, "Refunds");
    await get(world, { capability: takeOutPerson, sent: { personId } });

    // Their team gives the course that certificate is of.
    const { path } = await get(world, {
      capability: makeJoinLink,
      sent: { groupId: world.groupId("Support"), maxPeople: 5 },
    });

    const token = path.slice("/j/".length);
    await world.as("nina", () => joinWithLink({ locale: "en", name: "Nina Park", token }));

    const waiting = await get(world, { capability: listWaitingPeople });
    const personIds = waiting.filter(({ name }) => name === "Nina Park").map(({ id }) => id);
    await get(world, { capability: approvePeople, sent: { personIds } });

    const { certificates } = await get(world, { as: "nina", capability: seeMyCertificates });
    const { shown } = await get(world, { as: "nina", capability: listMyShown });

    expect(personIds).not.toContain(personId);
    expect(certificates).toMatchObject([{ code }]);
    expect(shown.map(({ id }) => id)).toStrictEqual([world.shownBy("nina")]);

    await expect(
      get(world, { as: "nina", capability: takePracticeBack, sent: { shownId: shown[0]?.id } }),
    ).resolves.toBeDefined();

    const [{ open }, { missing }, back] = await Promise.all([
      get(world, { as: "nina", capability: seeToday }),
      get(world, {
        as: "leo",
        capability: readRequired,
        sent: { trainingId: world.refunds.trainingId },
      }),
      get(world, { as: "leo", capability: seePerson, sent: { personId: personIds[0] } }),
    ]);

    expect(open.map(({ title }) => title)).not.toContain("Refunds after 30 days");
    expect(missing.map(({ name }) => name)).not.toContain("Nina Park");
    expect(back.certificates).toMatchObject([{ code }]);
  });

  it("has their earlier classes corrected, sent again and taken back for who they are now", async () => {
    const world = await makeTeamsWorld();
    const { db, people, refunds } = world;
    const { trainingId } = refunds;
    const [taughtOn, listId] = [new Date("2026-05-20"), world.pastListId];

    // Nina left with a class and a record from before, and Priya's row is who Nina is now.
    await Promise.all([
      db
        .delete(tables.teamsWorks)
        .where(matching.teamsWorks({ personId: { in: [people.nina.id, people.priya.id] } })),
      db
        .update(tables.teamsPeople)
        .set({ userId: null })
        .where(eq(tables.teamsPeople.id, people.nina.id)),
    ]);

    await db
      .update(tables.teamsPeople)
      .set({ leftOn: new Date("2026-05-25"), userId: people.priya.userId })
      .where(eq(tables.teamsPeople.id, people.nina.id));

    const taught = await giveCertificate(world, "Refunds", {
      doneOn: taughtOn,
      source: "inPerson",
      taughtOn,
      validUntil: new Date("2027-05-20"),
    });

    const readOpen = async () => {
      const where = {
        doneOn: { isNull: true },
        personId: people.priya.id,
        trainingId,
      } satisfies Filter<"teamsWorks">;

      const works = await db.query.teamsWorks.findMany({ where });
      return works.map(({ dueOn }) => dueOn);
    };

    const room = { at: "Albany", by: "Sam Okafor", personIds: [people.priya.id], trainingId };

    // The same class, sent again.
    await get(world, { capability: recordTaught, sent: { ...room, day: "2026-05-20" } });

    await expect(
      db.$count(tables.teamsProofs, eq(tables.teamsProofs.personId, people.priya.id)),
    ).resolves.toBe(0);

    await expect(readOpen()).resolves.toStrictEqual([]);

    // It was a year before, so it ended a year before too.
    await get(world, {
      capability: correctProof,
      sent: { changes: { taughtOn: "2025-05-20" }, proofId: taught.id, why: "The wrong year" },
    });

    await expect(readOpen()).resolves.toHaveLength(1);

    await db.delete(tables.teamsWorks).where(eq(tables.teamsWorks.personId, people.priya.id));
    await giveCertificate(world, "Refunds", { importId: listId, source: "beforeZoonk" });

    await get(world, { capability: undoPastTraining, sent: { listId } });

    await expect(readOpen()).resolves.toHaveLength(1);
  });

  it("signs nothing for the row they had before, now that they lead that team", async () => {
    const world = await makeTeamsWorld();
    const { people, refunds } = world;

    // Their work from then is still open, since they had started it.
    await world.db
      .update(tables.teamsPeople)
      .set({ leftOn: new Date("2026-05-01"), userId: people.leo.userId })
      .where(eq(tables.teamsPeople.id, people.nina.id));

    const sheet = sheetOf(world.organizationId);
    const workId = refunds.workOf("nina");

    const answers = await Promise.all([
      ask(world, { as: "leo", capability: addSignedSheet, sent: { sheet, workIds: [workId] } }),
      ask(world, {
        as: "leo",
        capability: excusePerson,
        sent: { until: "2099-01-01", why: "Mine", workId },
      }),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual(["notFound", "notFound"]);
  });

  it("stays after all", async () => {
    const world = await makeTeamsWorld();
    const { id: personId } = world.people.nina;
    const place = () => get(world, { capability: seePlace, sent: { personId } });

    await get(world, { capability: changeLastDay, sent: { day: LAST_DAY, personId } });

    await expect(place()).resolves.toMatchObject({ lastDay: LAST_DAY });

    await get(world, { capability: changeLastDay, sent: { day: null, personId } });

    await expect(place()).resolves.toMatchObject({ lastDay: null });

    await expect(get(world, { as: "nina", capability: seeLeaving })).resolves.toMatchObject({
      leavesOn: null,
    });

    await closeLastDays({ now: THE_DAY_AFTER, organizationId: world.organizationId });

    await expect(get(world, { as: "nina", capability: seeToday })).resolves.toBeDefined();
  });

  it("can't be the last owner, or have a last day that passed, and only an owner says it of an owner", async () => {
    const world = await makeTeamsWorld();
    const { nina, victor } = world.people;

    const say = (as: "maya" | "victor", sent: { day: string; personId: string }) =>
      ask(world, { as, capability: changeLastDay, sent });

    await expect(say("maya", { day: "2026-06-02", personId: nina.id })).resolves.toMatchObject({
      reason: "passed",
    });

    await expect(say("maya", { day: LAST_DAY, personId: victor.id })).resolves.toMatchObject({
      reason: "ownersOnly",
    });

    await expect(say("victor", { day: LAST_DAY, personId: victor.id })).resolves.toMatchObject({
      reason: "lastOwner",
    });
  });
});
