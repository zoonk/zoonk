import { randomUUID } from "node:crypto";
import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { db, tables } from "@zoonk/db";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { getLawPicture } from "../../requirements/law-pictures";
import { lawCards } from "../../requirements/requirements";
import { WORK_PICTURES } from "../../requirements/work-pictures";
import { askLoosely } from "../_test-utils/ask-loosely";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { changeTraining } from "../trainings/change-training";
import { readPictures } from "./read-pictures";

describe(readPictures, () => {
  it("names only pictures every lesson is offered, for each law, each kind of work and each ready practice", () => {
    const named = [
      ...lawCards.map((card) => getLawPicture(card)),
      ...READY_SITUATIONS.map(({ picture }) => picture),
      ...Object.values(WORK_PICTURES),
    ];

    expect(named.filter((name) => !LIBRARY_PICTURES.has(name))).toStrictEqual([]);
  });

  it("shows a law's course with the picture it was given, and nothing for one without any", async () => {
    const own = await lessonIconFixture();
    const given = { cardId: "gb-fire", iconId: own.id };
    const none = { cardId: null, iconId: null };
    const pictureOf = await readPictures([given, none, null]);

    expect(pictureOf(given)).toMatchObject({ url: own.url });
    expect(pictureOf(none, given)).toMatchObject({ url: own.url });
    expect(pictureOf(none)).toBeNull();
  });

  it("takes only a picture every lesson is offered for a course", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.draft;
    const own = await lessonIconFixture();

    await db
      .insert(tables.lessonIcons)
      .values({ ...own, id: randomUUID(), name: "crate" })
      .onConflictDoNothing();

    const pick = (picture: string) =>
      askLoosely(world, {
        as: "writer",
        capability: changeTraining,
        sent: { picture, trainingId },
      });

    await expect(pick(own.name)).resolves.toMatchObject({ status: "notFound" });
    await expect(pick("crate")).resolves.toMatchObject({ status: "ready" });

    const training = await db.query.teamsTrainings.findFirst({ where: { id: trainingId } });

    expect(training?.iconId).not.toBeNull();
  });
});
