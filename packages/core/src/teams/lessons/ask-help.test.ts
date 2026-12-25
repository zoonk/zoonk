import { randomUUID } from "node:crypto";
import { type LessonScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { db, eq, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { answerScreen } from "../_test-utils/answer-screen";
import { innerOwn } from "../_test-utils/capabilities";
import { playAs } from "../_test-utils/given-course";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runOwnCapability } from "../access/run-own-capability";
import { loadToPlay } from "./_utils/given-content";

const contextSchema = z.object({ context: z.custom<LessonScopeContext>() });

const LAST = 2;
const NOT_AGREED = "Refunds are never paid in December.";
const OTHER_RULE = "Two people lift anything over 50 pounds.";
const RULE = "Refunds are paid within 30 days of the delivery.";

const point = (key: string) => ({ key, state: "taught" as const, textHash: key });

const readContext = async (world: TeamsWorld, more: object = {}) => {
  const lesson = world.refunds.lessons[0];

  const outcome = await world.as("nina", () =>
    runOwnCapability({
      capability: innerOwn("startHelp"),
      company: world.address,
      sent: {
        givenId: world.refunds.workOf("nina"),
        lessonId: lesson?.id,
        stepId: null,
        version: 1,
        ...more,
      },
    }),
  );

  if (outcome.status === "ready") {
    return contextSchema.parse(outcome.data).context;
  }

  return outcome.status === "refused" ? outcome.reason : outcome.status;
};

async function findQuestion(world: TeamsWorld) {
  const lessonId = world.refunds.lessons[0]?.id ?? "";
  const loaded = await loadToPlay({ lessonId, version: 1 });
  const step = loaded?.lesson.steps.find((item) => item.kind === "check");
  const answer = step && answerScreen(step).wrong;

  if (!answer) {
    throw new Error("The fixture's first lesson asks nothing");
  }

  return { answer, lessonId, stepId: step.id };
}

describe("help in a lesson", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await startPaying(world);

    const { lifting, refunds } = world;

    await world.db.teamsPoint.createMany({
      data: [
        { ...point("agreed"), page: 2, trainingId: refunds.trainingId, words: RULE },
        { ...point("open"), state: "open", trainingId: refunds.trainingId, words: NOT_AGREED },
        { ...point("other"), trainingId: lifting.trainingId, words: OTHER_RULE },
      ],
    });
  });

  it("reads the rules somebody said yes to for this course, and no other", async () => {
    const context = await readContext(world);

    expect(context).toMatchObject({
      company: { rules: [{ page: 2, words: RULE }] },
      scope: { kind: "lesson" },
    });
  });

  it("knows what's right only once their own answer is saved", async () => {
    const { answer, lessonId, stepId } = await findQuestion(world);

    await expect(readContext(world, { stepId })).resolves.toMatchObject({
      answer: null,
      scope: { kind: "step" },
    });

    await playAs(world, "nina", { givenId: world.refunds.workOf("nina"), lessonId }).answer({
      answer,
      attemptId: randomUUID(),
      stepId,
    });

    await expect(readContext(world, { stepId })).resolves.toMatchObject({
      answer: { isCorrect: false },
      scope: { kind: "answer" },
    });
  });

  it("sets money aside for every answer, the same question sent twice included", async () => {
    const count = () =>
      db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, world.organizationId));

    const before = await count();
    await Promise.all([readContext(world), readContext(world)]);

    await expect(count()).resolves.toBe(before + 2);
  });

  it("never helps with a check, and starts nothing once the company turned it off", async () => {
    const check = await readContext(world, { lessonId: world.refunds.lessons[LAST]?.id });

    expect(check).toBe("notFound");

    await world.db.teamsCompany.updateMany({ data: { helpOn: false }, where: {} });

    const before = await db.$count(
      tables.brandHolds,
      eq(tables.brandHolds.organizationId, world.organizationId),
    );

    await expect(readContext(world)).resolves.toBe("off");

    await expect(
      db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, world.organizationId)),
    ).resolves.toBe(before);
  });
});
