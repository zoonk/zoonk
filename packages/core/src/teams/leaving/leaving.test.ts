import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readCertificate } from "../proof/read-certificate";
import { closeLastDays } from "../today/company-day";
import { seeToday } from "../today/see-today";
import { changeLastDay, seePlace } from "./change-last-day";
import { seeLeaving } from "./see-leaving";

/** A Wednesday, 10:00 in New York, where the company is. */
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
      // Thirty days after they leave, or the day its law lets it go.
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

    // Its code still opens it, whoever left.
    await expect(readCertificate(code)).resolves.toMatchObject({ code, title: "Refunds" });

    // The day their page said is the last one, whatever hour the company's morning comes.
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
