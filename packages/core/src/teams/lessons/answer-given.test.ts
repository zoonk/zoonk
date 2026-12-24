import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { beforeAll, describe, expect, it } from "vitest";
import { innerOwn } from "../_test-utils/capabilities";
import { playAs, writeCourse } from "../_test-utils/given-course";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runOwnCapability } from "../access/run-own-capability";

/** Nina answers in their own words, which only a reader could judge. */
async function answerInWords(world: TeamsWorld) {
  const { lesson, steps } = await playableLessonFixture({ steps: ["typedAnswer", "check"] });
  await writeCourse(world, { lessons: [lesson], trainingId: world.refunds.trainingId });

  const marking = {
    attemptId: randomUUID(),
    givenId: world.refunds.workOf("nina"),
    lessonId: lesson.id,
    round: 1,
    stepId: steps[0]?.id ?? "",
    version: 1,
  };

  await playAs(world, "nina", marking).answer({
    answer: { kind: "typedAnswer", text: "Whatever the shop decides that day" },
    attemptId: marking.attemptId,
    stepId: marking.stepId,
  });

  const start = () =>
    world.as("nina", () =>
      runOwnCapability({
        capability: innerOwn("startMark"),
        company: world.address,
        sent: marking,
      }),
    );

  return { start };
}

const countHolds = ({ organizationId }: TeamsWorld) =>
  prisma.brandHold.count({ where: { organizationId } });

describe("an answer only a reader could judge", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await startPaying(world);
  });

  it("is never read by a model in a check", async () => {
    // The only lesson of a course with a mark is its check.
    const { start } = await answerInWords(world);

    await expect(start()).resolves.toStrictEqual({ data: { asked: null }, status: "ready" });
    await expect(countHolds(world)).resolves.toBe(0);
  });

  it("is paid for once, however many times it's sent", async () => {
    await world.db.teamsTraining.updateMany({
      data: { mark: null },
      where: { id: world.refunds.trainingId },
    });

    await world.db.teamsOwnPart.deleteMany({ where: { workId: world.refunds.workOf("nina") } });
    const { start } = await answerInWords(world);
    const answers = await Promise.all([start(), start()]);

    expect(answers).toHaveLength(2);
    expect(answers).toContainEqual({ data: { asked: null }, status: "ready" });
    await expect(countHolds(world)).resolves.toBe(1);
  });
});
