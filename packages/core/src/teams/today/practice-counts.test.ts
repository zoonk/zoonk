import { eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { seeSituation } from "../../practice/list-practices";
import { PRACTICE_MINUTES } from "../../practice/practice-minutes";
import { get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeCourse } from "../lessons/see-course";
import { seeMyCourses } from "./see-my-courses";
import { seeToday } from "./see-today";

const DONE = new Date("2026-04-06T12:00:00Z");

async function readLeft(world: TeamsWorld, workId: string) {
  const [today, courses] = await Promise.all([
    get(world, { as: "nina", capability: seeToday }),
    get(world, { as: "nina", capability: seeMyCourses }),
  ]);

  const { lessons, minutes, waitsFor } = foundRow(today.open.find(({ id }) => id === workId));
  const course = foundRow(courses.given.find(({ givenId }) => givenId === workId));

  return {
    courses: { lessons: course.lessons, minutes: course.minutes, waitsFor: course.waitsFor },
    today: { lessons: (lessons?.total ?? 0) - (lessons?.done ?? 0), minutes, waitsFor },
  };
}

describe("a course that opens with a conversation", () => {
  it("counts it from the start, and names it once it's all that's left", async () => {
    const world = await makeTeamsWorld();
    const { situationId } = world.practice;
    const { trainingId } = world.refunds;
    const workId = world.refunds.workOf("nina");
    const { userId } = world.people.nina;

    await world.db
      .update(tables.teamsTrainings)
      .set({ situationId })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const { lessons } = await get(world, {
      as: "nina",
      capability: seeCourse,
      sent: { givenId: workId },
    });

    const all = {
      lessons: lessons.length,
      minutes: lessons.reduce((sum, { minutes }) => sum + minutes, 0) + PRACTICE_MINUTES,
      waitsFor: "practice",
    };

    await expect(readLeft(world, workId)).resolves.toStrictEqual({ courses: all, today: all });

    const see = () =>
      get(world, { as: "nina", capability: seeSituation, sent: { situationId, workId } });

    await expect(see()).resolves.toMatchObject({
      course: { givenId: workId, lessonsLeft: lessons.length },
    });

    await world.db
      .insert(tables.teamsOwnParts)
      .values(
        lessons.map(({ id: lessonId, isCheck }, position) => ({
          doneAt: DONE,
          isCheck,
          language: "en",
          lessonId,
          lessonVersion: 1,
          position,
          trainingId,
          userId,
          workId,
        })),
      );

    const last = { lessons: 0, minutes: PRACTICE_MINUTES, waitsFor: "practice" };

    await expect(readLeft(world, workId)).resolves.toStrictEqual({ courses: last, today: last });
    await expect(see()).resolves.toMatchObject({ course: { lessonsLeft: 0 } });
  });
});
