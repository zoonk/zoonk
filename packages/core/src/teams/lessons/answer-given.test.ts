import { randomUUID } from "node:crypto";
import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { type Lesson, db, eq, tables } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiPrice } from "../../_test-utils/company-learner";
import { typedGrade } from "../../lesson-player/_test-utils/typed-grade";
import { gradeLessonAnswer } from "../../lesson-player/_utils/grade-lesson-answer";
import { innerOwn } from "../_test-utils/capabilities";
import { playAs, writeCourse } from "../_test-utils/given-course";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runOwnCapability } from "../access/run-own-capability";
import { loadScreen } from "./_utils/given-content";
import { answerGiven } from "./answer-given";

vi.mock("@zoonk/ai/tasks/grading/grade-typed-answer", { spy: true });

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
        sent: { ...marking, isKnown: false },
      }),
    );

  return { start };
}

/** As anybody's answer to the same screen is marked on zoonk.com. */
async function gradeOnZoonk({ stepId, text }: { stepId: string; text: string }) {
  const screen = await loadScreen(stepId);

  if (!screen || "outcome" in screen.loaded) {
    throw new Error("Expected a screen to answer");
  }

  await gradeLessonAnswer({
    answer: { kind: "typedAnswer", text },
    lesson: screen.row.lesson,
    step: screen.loaded.step,
    useModel: true,
  });
}

/** In a course that holds only this lesson, begun anew. Whether it was marked right. */
async function answerWith(
  world: TeamsWorld,
  { lesson, stepId, text }: { lesson: Pick<Lesson, "id">; stepId: string; text: string },
): Promise<boolean> {
  const givenId = world.refunds.workOf("nina");
  await world.db.delete(tables.teamsOwnParts).where(eq(tables.teamsOwnParts.workId, givenId));
  await writeCourse(world, { lessons: [lesson], trainingId: world.refunds.trainingId });

  const answered = await world.as("nina", () =>
    answerGiven({
      company: world.address,
      sent: {
        answer: { kind: "typedAnswer", text },
        attemptId: randomUUID(),
        givenId,
        lessonId: lesson.id,
        round: 1,
        stepId,
        version: 1,
      },
    }),
  );

  if (answered.status !== "ready" || answered.data.outcome.status !== "checked") {
    throw new Error("Expected the answer to be marked");
  }

  const { checked, isCorrect } = answered.data.outcome.result;
  return checked && isCorrect;
}

const countHolds = ({ organizationId }: TeamsWorld) =>
  db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId));

describe("an answer only a reader could judge", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await startPaying(world);
  });

  beforeEach(() => setAiPrice());

  it("is never read by a model in a check", async () => {
    const { start } = await answerInWords(world);

    await expect(start()).resolves.toStrictEqual({ data: { asked: null }, status: "ready" });
    await expect(countHolds(world)).resolves.toBe(0);
  });

  it("is paid for once, however many times it's sent", async () => {
    await world.db
      .update(tables.teamsTrainings)
      .set({ mark: null })
      .where(eq(tables.teamsTrainings.id, world.refunds.trainingId));

    await world.db
      .delete(tables.teamsOwnParts)
      .where(eq(tables.teamsOwnParts.workId, world.refunds.workOf("nina")));

    const { start } = await answerInWords(world);
    const answers = await Promise.all([start(), start()]);

    expect(answers).toHaveLength(2);
    expect(answers).toContainEqual({ data: { asked: null }, status: "ready" });
    await expect(countHolds(world)).resolves.toBe(1);
  });

  it("keeps what somebody types at work for nobody else, and pays for no answer zoonk.com marked before", async () => {
    await world.db
      .update(tables.teamsTrainings)
      .set({ mark: null })
      .where(eq(tables.teamsTrainings.id, world.refunds.trainingId));

    vi.mocked(gradeTypedAnswer).mockImplementation(async () =>
      taskResult(typedGrade({ feedback: "Yes.", isCorrect: true, score: 1 }).data),
    );

    const own = { organizationId: world.organizationId, visibility: "private" } as const;
    const zoonks = { organizationId: null, visibility: "public" } as const;
    const words = "Ask whoever sold it before you promise anything";

    const answerAtWork = async (lesson: typeof own | typeof zoonks, knownBefore = false) => {
      const made = await playableLessonFixture({ lesson, steps: ["typedAnswer", "check"] });
      const stepId = made.steps[0]?.id ?? "";

      if (knownBefore) {
        await gradeOnZoonk({ stepId, text: words });
      }

      const [calls, holds] = [
        vi.mocked(gradeTypedAnswer).mock.calls.length,
        await countHolds(world),
      ];

      const answered = await answerWith(world, { lesson: made.lesson, stepId, text: words });

      return {
        calls: vi.mocked(gradeTypedAnswer).mock.calls.length - calls,
        holds: (await countHolds(world)) - holds,
        isRight: answered,
        kept: await db.$count(tables.sharedGrades, eq(tables.sharedGrades.stepId, stepId)),
      };
    };

    const asked = { calls: 1, holds: 1, isRight: true };

    await expect(answerAtWork(own)).resolves.toStrictEqual({ ...asked, kept: 0 });
    await expect(answerAtWork(zoonks)).resolves.toStrictEqual({ ...asked, kept: 0 });

    // A caller that forgets whose words they are keeps none of them either.
    await expect(answerAtWork(own, true)).resolves.toStrictEqual({ ...asked, kept: 0 });

    await expect(answerAtWork(zoonks, true)).resolves.toStrictEqual({
      calls: 0,
      holds: 0,
      isRight: true,
      kept: 1,
    });
  });
});
