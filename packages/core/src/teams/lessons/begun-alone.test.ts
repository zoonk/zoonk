import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { stepContentSchemas } from "../../library/steps/contract/step-contract";
import { get } from "../_test-utils/ask-teams";
import { placeAt, playAs, writeCourse } from "../_test-utils/given-course";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeMyCourses } from "../today/see-my-courses";
import { retireTraining } from "../trainings/change-training";
import { seeCourse } from "./see-course";

const TITLE = "Closing the shop";

/** A course of two lessons that nobody was given and anybody may take. */
async function openCourse(world: TeamsWorld) {
  const { id: trainingId } = await world.db.teamsTraining.create({
    data: { isOpen: true, state: "ready", title: TITLE },
  });

  const made = await Promise.all(
    [1, 2].map(() => playableLessonFixture({ steps: ["check", "explanation"] })),
  );

  const lessons = made.map(({ lesson }) => lesson);
  const { id: courseId } = await writeCourse(world, { lessons, trainingId });

  return {
    courseId,
    lessons: made.map(({ lesson, steps }) => ({ id: lesson.id, steps })),
    trainingId,
  };
}

type Lesson = Awaited<ReturnType<typeof openCourse>>["lessons"][number];

describe("a course somebody began by themselves", () => {
  it("is theirs to finish once it's off the list, and nobody else's", async () => {
    const world = await makeTeamsWorld();
    const { courseId, lessons, trainingId } = await openCourse(world);

    const play = ({ id, steps }: Lesson) => {
      const [check, last] = steps;
      const { options } = stepContentSchemas.check.parse(check?.content);

      return {
        answer: () =>
          nina(id).answer({
            answer: { kind: "check", optionId: options[0]?.id ?? "" },
            attemptId: randomUUID(),
            stepId: check?.id ?? "",
          }),
        finish: () => nina(id).finish(placeAt(last?.id ?? "")),
        move: () => nina(id).move(placeAt(last?.id ?? "")),
      };
    };

    const nina = (lessonId: string) => playAs(world, "nina", { givenId: trainingId, lessonId });

    const isListed = async (as: Persona) => {
      const { open } = await get(world, { as, capability: seeMyCourses });
      return open.some(({ title }) => title === TITLE);
    };

    const [first, second] = lessons.map((lesson) => play(lesson));
    const opened = () => nina(lessons[0]?.id ?? "").open();

    await first?.answer();
    await first?.move();
    const before = await opened();

    expect(before?.answers).toHaveLength(1);
    await expect(isListed("carla")).resolves.toBe(true);

    await get(world, { capability: retireTraining, sent: { trainingId } });
    // As when it's archived, which takes the course itself away too.
    await prisma.course.update({ data: { archivedAt: new Date() }, where: { id: courseId } });

    await expect(isListed("carla")).resolves.toBe(false);
    await expect(isListed("nina")).resolves.toBe(true);
    await expect(opened()).resolves.toStrictEqual(before);

    // On the list again, it's as she left it.
    await prisma.course.update({ data: { archivedAt: null }, where: { id: courseId } });
    const open = { isOpen: true, state: "ready" as const };
    await world.db.teamsTraining.updateMany({ data: open, where: { id: trainingId } });

    await expect(opened()).resolves.toStrictEqual(before);

    await world.db.teamsTraining.updateMany({ data: { isOpen: false }, where: { id: trainingId } });

    await expect(first?.finish()).resolves.toMatchObject({ next: { id: lessons[1]?.id } });

    await second?.answer();

    await expect(second?.finish()).resolves.toMatchObject({ next: null });

    // Finished, it leaves her list, and she can still open it.
    await expect(isListed("nina")).resolves.toBe(false);

    await expect(
      get(world, { as: "nina", capability: seeCourse, sent: { givenId: trainingId } }),
    ).resolves.toMatchObject({ lessons: [{ isDone: true }, { isDone: true }] });
  });
});
