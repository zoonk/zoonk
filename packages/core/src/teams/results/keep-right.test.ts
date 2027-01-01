import { randomUUID } from "node:crypto";
import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { takeMessage } from "../messages/send-messages";
import { seeNote } from "../notes/answer-notes";
import { readHistory } from "../settings/history";
import { askKeepers } from "../today/company-day";
import { getKeeperDay } from "../trainings/change-training";
import { askForFix } from "./ask-for-fix";
import { checkLessonToKeep, openLessonToKeep, seeToKeepRight } from "./keep-right";
import { sayStillRight } from "./say-still-right";
import { seeHome } from "./see-home";

const DAY = new Date("2026-06-03");
const DAWN = new Date("2026-06-03T08:12:00Z");
const AT_TEN = new Date("2026-06-03T14:00:00Z");

async function listToKeepRight(world: TeamsWorld, as: Persona) {
  const { decisions } = await get(world, { as, capability: seeHome });
  return decisions.flatMap((decision) => (decision.kind === "stillRight" ? [decision.title] : []));
}

async function makeKept(keeper: Persona) {
  const world = await makeTeamsWorld();
  const { trainingId } = world.refunds;

  await world.db
    .update(tables.teamsTrainings)
    .set({ askKeeperOn: DAY, keeperId: world.people[keeper].id })
    .where(eq(tables.teamsTrainings.id, trainingId));

  return { trainingId, world };
}

describe("a course that's half a year old", () => {
  it.each(["writer", "leo", "nina"] as const)(
    "is asked about of whoever keeps it, whatever else they do there: %s",
    async (keeper) => {
      const { trainingId, world } = await makeKept(keeper);
      const company = world.address;
      const list = () => listToKeepRight(world, keeper);

      await expect(list()).resolves.toStrictEqual(["Refunds after 30 days"]);

      const seen = await get(world, {
        as: keeper,
        capability: seeToKeepRight,
        sent: { trainingId },
      });

      expect(seen).toMatchObject({ canChange: keeper === "writer", isAsked: true });
      expect(seen.lessons).toHaveLength(world.refunds.lessons.length);

      const lessonId = seen.lessons[0]?.id ?? "";

      await expect(
        world.as(keeper, () => openLessonToKeep({ company, lessonId, trainingId })),
      ).resolves.toMatchObject({ lesson: { id: lessonId } });

      await get(world, { as: keeper, capability: sayStillRight, sent: { trainingId } });

      await expect(list()).resolves.toStrictEqual([]);

      const training = await world.db.query.teamsTrainings.findFirst({ where: { id: trainingId } });

      expect(training?.askKeeperOn).toStrictEqual(getKeeperDay(new Date()));

      const { entries } = await get(world, { capability: readHistory });

      expect(entries).toContainEqual(expect.objectContaining({ kind: "sayStillRight" }));
    },
  );

  it("reaches an owner once when its keeper can't fix it, and waits for the fix", async () => {
    const { trainingId, world } = await makeKept("leo");
    const { db, people } = world;
    const noteId = randomUUID();
    const sent = { noteId, trainingId, words: "It's 45 days since May." };

    await expect(
      get(world, { as: "leo", capability: seeToKeepRight, sent: { trainingId } }),
    ).resolves.toMatchObject({ canChange: false, fixer: "Victor Hale" });

    await get(world, { as: "leo", capability: askForFix, sent });
    await get(world, { as: "leo", capability: askForFix, sent });

    await expect(
      get(world, { as: "victor", capability: seeNote, sent: { noteId } }),
    ).resolves.toMatchObject({ from: "Leo Martins", trainingId, words: sent.words });

    const messages = await db.query.teamsMessages.findMany({ where: { about: noteId } });

    expect(messages.map(({ personId }) => personId)).toStrictEqual([people.victor.id]);

    await expect(listToKeepRight(world, "leo")).resolves.toHaveLength(1);

    await expect(
      ask(world, { as: "nina", capability: askForFix, sent: { ...sent, noteId: randomUUID() } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("isn't there for a colleague, not even one of its lessons", async () => {
    const { trainingId, world } = await makeKept("writer");
    const company = world.address;
    const lessonId = world.refunds.lessons[0]?.id ?? "";
    const none = { status: "notFound" };

    await expect(
      Promise.all(
        [seeToKeepRight, sayStillRight].map((capability) =>
          ask(world, { as: "leo", capability, sent: { trainingId } }),
        ),
      ),
    ).resolves.toStrictEqual([none, none]);

    await expect(
      world.as("leo", () => openLessonToKeep({ company, lessonId, trainingId })),
    ).resolves.toBeNull();

    await expect(
      world.as("leo", () =>
        checkLessonToKeep({
          answer: { answer: { kind: "check", optionId: "a" }, stepId: lessonId },
          company,
          trainingId,
        }),
      ),
    ).resolves.toStrictEqual(none);
  });

  it("is written about once, and not once somebody said it's right", async () => {
    const { trainingId, world } = await makeKept("writer");
    const { db, organizationId, people } = world;

    await askKeepers({ now: DAWN, organizationId });
    await askKeepers({ now: DAWN, organizationId });
    await askKeepers({ now: new Date("2026-06-04T08:12:00Z"), organizationId });

    const messages = await db.query.teamsMessages.findMany({ where: { kind: "stillRight" } });

    expect(messages.map(({ about, personId }) => ({ about, personId }))).toStrictEqual([
      { about: trainingId, personId: people.writer.id },
    ]);

    const take = () => takeMessage({ id: messages[0]?.id ?? "", now: AT_TEN });

    await expect(take()).resolves.toMatchObject({
      facts: { path: `/courses/${trainingId}/still-right`, title: "Refunds after 30 days" },
    });

    await db
      .update(tables.teamsMessages)
      .set({ sentAt: null })
      .where(eq(tables.teamsMessages.kind, "stillRight"));

    await get(world, { as: "maya", capability: sayStillRight, sent: { trainingId } });

    await expect(take()).resolves.toBeNull();
  });
});
