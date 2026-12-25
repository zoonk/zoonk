import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listMyShown, takePracticeBack } from "../../practice/show-practice";
import { ask, get } from "../_test-utils/ask-teams";
import { sheetOf } from "../_test-utils/files-of";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { approvePeople, listWaitingPeople } from "../joining/answer-people";
import { joinWithLink } from "../joining/ask-to-join";
import { makeJoinLink } from "../joining/join-links";
import { takeOutPerson } from "../people/take-out";
import { readCertificate } from "../proof/read-certificate";
import { seeMyCertificates } from "../proof/sent-certificates";
import { excusePerson } from "../required/excuse";
import { readRequired } from "../required/read-required";
import { addSignedSheet } from "../required/record-taught";
import { seePerson } from "../results/see-person";
import { closeLastDays } from "../today/company-day";
import { seeToday } from "../today/see-today";
import { changeLastDay, seePlace } from "./change-last-day";
import { seeLeaving } from "./see-leaving";

const NOW = new Date("2026-06-03T14:00:00Z");
const LAST_DAY = "2026-06-12";
const ON_THE_DAY = new Date("2026-06-12T12:00:00Z");
const THE_DAY_AFTER = new Date("2026-06-13T12:00:00Z");

function giveCertificate(world: TeamsWorld, title: string, attrs: { keepUntil?: Date } = {}) {
  const { db, people, refunds } = world;

  return db.teamsProof.create({
    data: {
      ...attrs,
      code: crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(),
      doneOn: new Date("2026-05-20"),
      personId: people.nina.id,
      personName: "Nina Park",
      source: "here",
      title,
      trainingId: refunds.trainingId,
    },
  });
}

describe("somebody who leaves", () => {
  beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ["Date"] }));

  afterEach(() => vi.useRealTimers());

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
      certificates: expect.arrayContaining([
        { code, opensUntil: new Date("2026-07-12") },
        { code: asked.code, opensUntil: new Date("2029-05-20") },
      ]),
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

    const closeOn = (now: Date) => {
      vi.setSystemTime(now);
      return closeLastDays({ now, organizationId: world.organizationId });
    };

    await closeOn(new Date("2026-07-12T12:00:00Z"));

    await expect(readCertificate(code)).resolves.not.toBeNull();

    await closeOn(new Date("2026-07-13T12:00:00Z"));

    await expect(readCertificate(code)).resolves.toBeNull();
    await expect(readCertificate(asked.code)).resolves.not.toBeNull();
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

  it("signs nothing for the row they had before, now that they lead that team", async () => {
    const world = await makeTeamsWorld();
    const { people, refunds } = world;

    // Their work from then is still open, since they had started it.
    await world.db.teamsPerson.updateMany({
      data: { leftOn: new Date("2026-05-01"), userId: people.leo.userId },
      where: { id: people.nina.id },
    });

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
