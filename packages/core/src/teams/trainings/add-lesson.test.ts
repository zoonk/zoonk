import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { seeHome } from "../results/see-home";
import { addLesson } from "./add-lesson";
import { seeTraining } from "./see-training";
import { startBlankCourse } from "./start-course";

describe("a course somebody writes by hand", () => {
  it("puts one empty lesson in a blank course, which Today shows once there's something to read", async () => {
    const world = await makeTeamsWorld({ isPaid: false });
    await startPaying(world);

    const { trainingId } = await get(world, {
      capability: startBlankCourse,
      sent: { requestId: randomUUID(), title: "Close the shop" },
    });

    const see = () => get(world, { capability: seeTraining, sent: { trainingId } });

    const isOnToday = async () => {
      const { decisions } = await get(world, { as: "victor", capability: seeHome });
      return decisions.some((decision) => "id" in decision && decision.id === trainingId);
    };

    await expect(isOnToday()).resolves.toBe(false);

    const sent = { requestId: randomUUID(), title: "Lock up", trainingId };
    const { lessonId } = await get(world, { capability: addLesson, sent });
    await get(world, { capability: addLesson, sent });

    await expect(see()).resolves.toMatchObject({
      editions: [{ lessons: [{ id: lessonId, title: "Lock up", writing: "empty" }] }],
      notYet: "unwritten",
    });

    await expect(isOnToday()).resolves.toBe(false);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lessonId));

    await expect(see()).resolves.toMatchObject({
      editions: [{ lessons: [{ writing: "written" }] }],
    });

    await expect(isOnToday()).resolves.toBe(true);
  });

  it("goes in no course people have", async () => {
    const world = await makeTeamsWorld();

    const training = await world.db.query.teamsTrainings.findFirst({
      where: { cardId: { isNull: true }, state: "ready" },
    });

    await expect(
      ask(world, {
        capability: addLesson,
        sent: { requestId: randomUUID(), title: "One more", trainingId: training?.id },
      }),
    ).resolves.toMatchObject({ status: "notFound" });
  });
});
