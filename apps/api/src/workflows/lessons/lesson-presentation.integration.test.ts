import { checkScreenFigure } from "@zoonk/ai/tasks/tutor/check-screen-figure";
import { drawFigure } from "@zoonk/ai/tasks/tutor/draw-figure";
import { generateLessonForm } from "@zoonk/ai/tasks/variants/lesson-presentations";
import {
  copySharedFigure,
  sharedFigureTarget,
} from "@zoonk/core/lesson-questions/figures/tutor-figures";
import { prisma } from "@zoonk/db";
import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { taskResult } from "../_test-utils/recorded-outputs";
import { startPresentation } from "./lesson-presentation-workflow";

vi.mock("@zoonk/ai/tasks/variants/lesson-presentations", async (original) => ({
  ...(await original<object>()),
  generateLessonForm: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/tutor/draw-figure", async (original) => ({
  ...(await original<object>()),
  drawFigure: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/tutor/check-screen-figure", async (original) => ({
  ...(await original<object>()),
  checkScreenFigure: vi.fn(),
}));

const AGREES = { contradiction: null, givesAway: null };

describe("lesson views", () => {
  beforeEach(() => {
    vi.mocked(checkScreenFigure).mockResolvedValue(taskResult(AGREES));
  });

  it("draws a screen's view again when it disagrees with the lesson, and keeps the one that agrees", async () => {
    const { lesson, steps } = await playableLessonFixture({
      steps: [
        { content: { text: engineModeFixtures.formulaModel.shapes.prompt }, kind: "explanation" },
      ],
    });

    const stepId = steps[0]!.id;
    const { id: userId } = await userFixture();
    const { id: goalId } = await goalFixture({ userId });
    const { fields } = engineModeFixtures.formulaModel.shapes;
    const contradiction = "The screen calls B an oval, and the figure draws a circle.";

    const saying = await prisma.learnerSaying.create({
      data: { goalId, source: "settings", text: "Use sliders", userId },
    });

    await prisma.goalLens.create({
      data: {
        entries: [{ facet: "form", sayingId: saying.id, stance: "lead", value: "explorable" }],
        goalId,
        userId,
      },
    });

    vi.mocked(drawFigure).mockResolvedValue(taskResult({ fields }));

    vi.mocked(checkScreenFigure)
      .mockResolvedValueOnce(taskResult({ contradiction, givesAway: null }))
      .mockResolvedValueOnce(taskResult(AGREES));

    const run = await startPresentation({
      goalId,
      key: "explorable",
      lessonId: lesson.id,
      stepId,
      userId,
    });

    await getRun(run).returnValue;

    expect(drawFigure).toHaveBeenLastCalledWith(
      expect.objectContaining({
        problems: [expect.objectContaining({ message: expect.stringContaining(contradiction) })],
      }),
    );

    await expect(
      prisma.stepPresentation.findFirst({ where: { key: "explorable", stepId } }),
    ).resolves.toMatchObject({ content: expect.objectContaining({ form: "explorable" }) });
  });

  it("keeps a buddy redraw for another learner's next lesson without another drawing or charge", async () => {
    const { lesson, steps } = await playableLessonFixture({
      steps: [
        { content: { text: engineModeFixtures.formulaModel.shapes.prompt }, kind: "explanation" },
      ],
    });

    const stepId = steps[0]!.id;
    const { id: userId } = await userFixture();
    const { id: goalId } = await goalFixture({ userId });

    const thread = await prisma.lessonQuestionThread.create({
      data: { kind: "lesson", libraryLessonId: lesson.id, userId },
    });

    const question = await prisma.lessonQuestion.create({
      data: {
        contextKind: "step",
        contextSnapshot: {},
        goalId,
        libraryStepId: stepId,
        question: "Let me explore",
        requestFingerprint: "test",
        requestId: crypto.randomUUID(),
        threadId: thread.id,
      },
    });

    const figure = await prisma.tutorFigure.create({
      data: { form: "explorable", questionId: question.id, stepId, userId },
    });

    const target = await sharedFigureTarget(figure.id);

    expect(target).not.toBeNull();

    const { fields } = engineModeFixtures.formulaModel.shapes;
    vi.mocked(drawFigure).mockResolvedValue(taskResult({ fields }));

    const first = await startPresentation(target!);
    await getRun(first).returnValue;
    await copySharedFigure(figure.id);

    await expect(
      prisma.tutorFigure.findUnique({ where: { id: figure.id } }),
    ).resolves.toMatchObject({ content: { fields }, status: "ready" });

    const other = await userFixture();
    const goal = await goalFixture({ userId: other.id });

    const saying = await prisma.learnerSaying.create({
      data: { goalId: goal.id, source: "settings", text: "Use sliders", userId: other.id },
    });

    await prisma.goalLens.create({
      data: {
        entries: [{ facet: "form", sayingId: saying.id, stance: "lead", value: "explorable" }],
        goalId: goal.id,
        userId: other.id,
      },
    });

    const next = await startPresentation({
      goalId: goal.id,
      key: "explorable",
      lessonId: lesson.id,
      stepId,
      userId: other.id,
    });

    await getRun(next).returnValue;

    expect(drawFigure).toHaveBeenCalledOnce();
    await expect(prisma.usageRecord.count({ where: { userId: other.id } })).resolves.toBe(0);
  });

  it("draws the requested view once when two requests for an older lesson arrive together", async () => {
    const text = "Move 2 m east and 5 m north.";

    const { lesson, steps } = await playableLessonFixture({
      steps: [{ content: { text }, kind: "explanation" }],
    });

    const { id: userId } = await userFixture();
    const { id: goalId } = await goalFixture({ userId });

    const { id: sayingId } = await prisma.learnerSaying.create({
      data: { goalId, source: "buddy", text: "Use tables", userId },
    });

    await prisma.goalLens.create({
      data: {
        entries: [{ facet: "form", sayingId, stance: "lead", value: "table" }],
        goalId,
        userId,
      },
    });

    const table = { headings: ["East", "North"], rows: [["2 m", "5 m"]] };

    vi.mocked(generateLessonForm).mockResolvedValue(
      taskResult({ basis: text, content: JSON.stringify(table) }),
    );

    const target = { goalId, key: "table", lessonId: lesson.id, stepId: steps[0]!.id, userId };
    const requests = await Promise.all([startPresentation(target), startPresentation(target)]);
    await Promise.all(requests.map((id) => getRun(id).returnValue));

    expect(generateLessonForm).toHaveBeenCalledOnce();

    await expect(
      prisma.stepPresentation.findMany({ where: { stepId: target.stepId } }),
    ).resolves.toMatchObject([{ content: { form: "table", table } }]);
  });
});
