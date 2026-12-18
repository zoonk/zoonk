import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { createLessonQuestionFixture } from "../../lesson-questions/_test-utils/create-question";
import { decideTeachingChange } from "../../lesson-questions/decide-teaching-change";
import { startTutorFigure } from "../../lesson-questions/figures/tutor-figures";
import { loadGoalLens } from "../../profile/lens/load-goal-lens";
import { exploreActivitySchema } from "../activities/activity-templates";
import {
  getLessonPresentation,
  listPresentationTargets,
  requestLessonPresentation,
} from "./lesson-presentation";
import { claimPresentation, finishPresentation } from "./write-presentation";

async function learner(world = "football") {
  const { id: userId } = await userFixture();
  const { id: goalId } = await goalFixture({ userId });

  const saying = await prisma.learnerSaying.create({
    data: { goalId, source: "settings", text: "My private club", userId },
  });

  const sayingId = saying.id;

  await prisma.goalLens.create({
    data: { entries: [{ facet: "world", sayingId, value: world }], goalId, userId },
  });

  return { goalId, userId };
}

async function vectors() {
  const { id: lessonId } = await libraryLessonFixture({
    contentStatus: "completed",
    spec: {
      canDo: "Read a vector",
      description: "A movement",
      estimatedMinutes: 3,
      forms: { alternates: [{ brief: "Show the distances", form: "table" }], lead: "diagram" },
      screens: [
        {
          activityTemplate: null,
          brief: "Read the grid",
          kind: "explanation",
          skills: [0],
          visual: null,
        },
      ],
      situation: { goal: "Run to the marker", role: "Runner", stakes: "Reach the right place" },
      skills: [
        {
          description: "Read",
          example: "A path",
          hard: false,
          name: "Vectors",
          topic: "Math",
          useCase: "Routes",
        },
      ],
      title: "Vectors",
    },
  });

  const { id: stepId } = await libraryStepFixture({
    content: { text: "Move 2 m east and 5 m north." },
    lessonId,
  });

  return { lessonId, stepId };
}

describe("preparing one view per revision", () => {
  it("leaves out every excluded scene without a spec, replacement or new generation", async () => {
    const { id: userId } = await userFixture();
    const { id: goalId } = await goalFixture({ userId });
    const { id: lessonId } = await libraryLessonFixture({ contentStatus: "completed" });
    const image = { alt: "A park", prompt: "Draw a park" };

    const steps = await Promise.all(
      [0, 1].map((position) =>
        libraryStepFixture({
          content: { image, text: "An arrow shows direction." },
          lessonId,
          position,
        }),
      ),
    );

    const { id: sayingId } = await prisma.learnerSaying.create({
      data: { goalId, source: "settings", text: "No cartoons", userId },
    });

    await prisma.goalLens.create({
      data: {
        entries: [{ facet: "form", sayingId, stance: "exclude", value: "scene" }],
        goalId,
        userId,
      },
    });

    mockSession(userId);

    await expect(getLessonPresentation({ goalId, lessonId })).resolves.toMatchObject({
      available: [],
      lead: null,
      original: null,
      suppressedPictureStepIds: steps.map((step) => step.id),
    });

    await expect(listPresentationTargets({ goalId, lessonIds: [lessonId] })).resolves.toStrictEqual(
      [],
    );
  });

  it("charges one winner across learners and reuses a proved world take without exposing the saying", async () => {
    const [a, b, lesson] = await Promise.all([learner("culinária"), learner("cuisine"), vectors()]);

    const claims = await Promise.all(
      [a, b].map((person) =>
        claimPresentation({ ...lesson, ...person, key: "world:cooking", runId: randomUUID() }),
      ),
    );

    expect(claims.filter(Boolean)).toHaveLength(1);

    const winner = claims[0] ? a : b;
    const claim = claims[0] ?? claims[1]!;

    expect(claim.source).toStrictEqual({
      personal: false,
      text: "Move 2 m east and 5 m north.",
      world: "cooking",
    });

    const line = "A cook walks 2 m east and 5 m north.";

    await finishPresentation({
      content: { line },
      id: claim.id,
      runId: claim.runId,
      userId: winner.userId,
    });

    await expect(prisma.usageRecord.count({ where: { targetId: claim.id } })).resolves.toBe(1);

    mockSession(b.userId);
    const read = () => getLessonPresentation({ goalId: b.goalId, lessonId: lesson.lessonId });

    await expect(read()).resolves.toMatchObject({ worldLine: line });

    await expect(
      getLessonPresentation({ goalId: a.goalId, lessonId: lesson.lessonId }),
    ).resolves.toBeNull();

    await prisma.step.update({ data: { retiredAt: new Date() }, where: { id: lesson.stepId } });
    await libraryStepFixture({ lessonId: lesson.lessonId, position: 0, version: 2 });

    await expect(read()).resolves.toMatchObject({ worldLine: null });
  });

  it("finishes an abandoned take once and returns the original learner's allowance on failure", async () => {
    const [a, b, lesson] = await Promise.all([learner(), learner(), vectors()]);
    const first = { ...lesson, ...a, key: "world:football", runId: randomUUID() };
    const claim = await claimPresentation(first);
    const id = claim!.id;
    const next = { ...lesson, ...b, key: first.key, runId: randomUUID() };

    await expect(claimPresentation(next, async () => "unknown")).resolves.toBeNull();
    await expect(claimPresentation(next, async () => "alive")).resolves.toBeNull();
    await expect(claimPresentation(next, async () => "ended")).resolves.toMatchObject({ id });

    await finishPresentation({
      content: { line: "Late" },
      id,
      runId: first.runId,
      userId: a.userId,
    });

    await finishPresentation({ content: null, id, runId: next.runId, userId: b.userId });

    await expect(prisma.stepPresentation.findUnique({ where: { id } })).resolves.toMatchObject({
      completedAt: expect.any(Date),
      content: null,
    });

    await expect(prisma.usageRecord.findMany({ where: { targetId: id } })).resolves.toMatchObject([
      { releasedAt: expect.any(Date), userId: a.userId },
    ]);
  });

  it("admits one new paid drawing after a failure, ignoring late completion of the old run", async () => {
    const [a, b, lesson] = await Promise.all([learner(), learner(), vectors()]);
    const first = { ...lesson, ...a, key: "diagram", runId: randomUUID() };
    const claim = await claimPresentation(first);
    await finishPresentation({ ...first, content: null, id: claim!.id });
    mockSession(a.userId);

    await expect(
      getLessonPresentation({ goalId: a.goalId, lessonId: lesson.lessonId }),
    ).resolves.toMatchObject({ available: ["diagram", "table"] });

    const again = await Promise.all(
      [a, b].map((person) => claimPresentation({ ...first, ...person, runId: randomUUID() })),
    );

    expect(again.filter(Boolean)).toHaveLength(1);

    await finishPresentation({ ...first, content: null, id: claim!.id });

    await expect(
      prisma.usageRecord.findMany({
        where: { releasedAt: null, targetId: (again[0] ?? again[1])!.id },
      }),
    ).resolves.toHaveLength(1);
  });

  it("refuses the next take without withholding the lesson or accepting a private world", async () => {
    const [person, other, lesson] = await Promise.all([
      learner(),
      learner("Football at my private club"),
      vectors(),
    ]);

    await usageRecordsFixture({ count: 100, kind: "assist", userId: person.userId });

    await expect(
      claimPresentation({ ...lesson, ...person, key: "world:football", runId: randomUUID() }),
    ).resolves.toBeNull();

    await expect(prisma.stepPresentation.count({ where: { stepId: lesson.stepId } })).resolves.toBe(
      0,
    );

    const planned = await listPresentationTargets({
      goalId: other.goalId,
      lessonIds: [lesson.lessonId],
    });

    expect(planned.map((item) => item.key)).toStrictEqual(["diagram"]);

    mockSession(person.userId);

    await expect(
      getLessonPresentation({ ...lesson, goalId: person.goalId }),
    ).resolves.toMatchObject({ worldLine: null });
  });

  it("prepares the lesson that prompted a live buddy saying and stops when the learner undoes it", async () => {
    const { user, question, lesson } = await createLessonQuestionFixture({
      steps: ["explanation"],
    });

    const userId = user.id;
    const { id: goalId } = await goalFixture({ userId });

    const { id: sayingId } = await prisma.learnerSaying.create({
      data: { goalId, source: "buddy", sourceRef: question.id, text: "Use diagrams", userId },
    });

    await prisma.goalLens.create({
      data: {
        entries: [{ facet: "form", sayingId, stance: "lead", value: "diagram" }],
        goalId,
        userId,
      },
    });

    await expect(listPresentationTargets({ goalId })).resolves.toMatchObject([
      { key: "diagram", lessonId: lesson.id },
    ]);

    await prisma.learnerSaying.update({ data: { removedAt: new Date() }, where: { id: sayingId } });

    await expect(listPresentationTargets({ goalId })).resolves.toStrictEqual([]);
  });

  it("publishes the first lead even at the limit and keeps it for another learner", async () => {
    const [person, other, lesson] = await Promise.all([learner(), learner(), vectors()]);
    await usageRecordsFixture({ count: 100, kind: "assist", userId: person.userId });

    const targets = await listPresentationTargets({
      goalId: person.goalId,
      lessonIds: [lesson.lessonId],
      writing: true,
    });

    const lead = targets.find((target) => target.key === "diagram")!;
    const attempt = { ...lead, runId: randomUUID() };
    const claim = await claimPresentation(attempt);

    expect(claim).not.toBeNull();
    await expect(claimPresentation(attempt)).resolves.toStrictEqual(claim);

    await finishPresentation({
      content: {
        explore: exploreActivitySchema.parse({
          fields: engineModeFixtures.formulaModel.shapes.fields,
          template: "formulaModel",
        }),
        form: "diagram",
      },
      id: claim!.id,
      runId: attempt.runId,
      userId: person.userId,
    });

    mockSession(other.userId);

    await expect(
      getLessonPresentation({ goalId: other.goalId, lessonId: lesson.lessonId }),
    ).resolves.toMatchObject({ available: ["table"], lead: "diagram" });

    await expect(prisma.usageRecord.count({ where: { targetId: claim!.id } })).resolves.toBe(0);
  });

  it.each([0, 1])(
    "keeps a public redraw on the card until Apply, then only on its own screen %i until Undo",
    async (index) => {
      const { lesson, steps, user, question } = await createLessonQuestionFixture({
        steps: ["explanation", "explanation"],
      });

      const userId = user.id;
      const { id: goalId } = await goalFixture({ userId });
      const stepId = steps[index]!.id;
      const { fields, data } = engineModeFixtures.formulaModel.calculator;
      const explore = { data, fields, template: "formulaModel" };
      const form = "explorable";
      const questionId = question.id;

      const { id: sayingId } = await prisma.learnerSaying.create({
        data: { goalId, source: "settings", text: "Let me change the numbers.", userId },
      });

      await prisma.goalLens.create({
        data: {
          entries: [{ facet: "form", sayingId, stance: "lead", value: form }],
          goalId,
          userId,
        },
      });

      await prisma.step.update({
        data: {
          content: {
            explore: {
              fields: engineModeFixtures.formulaModel.shapes.fields,
              template: "formulaModel",
            },
            text: "Change the angle.",
          },
        },
        where: { id: steps[0]!.id },
      });

      await prisma.lessonQuestion.update({
        data: { goalId, libraryStepId: stepId },
        where: { id: questionId },
      });

      const change = await prisma.teachingChange.create({
        data: { forms: [form], goalId, questionId, text: "Let me change the values", userId },
      });

      await prisma.stepPresentation.create({
        data: {
          completedAt: new Date(),
          content: {
            explore,
            form,
            provenance: {
              generatedAt: new Date().toISOString(),
              model: "model",
              promptVersion: "test",
              runId: randomUUID(),
            },
          },
          key: form,
          runId: randomUUID(),
          stepId,
        },
      });

      await expect(
        prisma.$transaction((tx) =>
          startTutorFigure(tx, { brief: null, form, questionId, stepId, userId }),
        ),
      ).resolves.toStrictEqual({ status: "ready" });

      const read = () => getLessonPresentation({ goalId, lessonId: lesson.id });

      const before = await read();

      expect(before?.applied).toBeUndefined();
      expect(before).toMatchObject({ original: form, ready: [] });

      await decideTeachingChange({
        changeId: change.id,
        decision: { quote: null, status: "applied" },
      });

      await expect(read()).resolves.toMatchObject({
        applied: [{ changeId: change.id, explore, form, stepId }],
      });

      await decideTeachingChange({
        changeId: change.id,
        decision: { quote: null, status: "undone" },
      });

      const after = await read();

      expect(after?.applied).toBeUndefined();
      expect(after).toMatchObject({ original: form, ready: [] });
    },
  );

  it("counts only flips to checked forms on distinct lessons and suspends inference with memory off", async () => {
    const person = await learner();
    mockSession(person.userId);
    const { goalId, userId } = person;

    const lessons = await Promise.all([vectors(), vectors()]);

    await Promise.all(
      lessons.map(async (lesson) => {
        const pick = () =>
          requestLessonPresentation({
            goalId,
            lessonId: lesson.lessonId,
            request: { action: "picked", form: "table", stepId: lesson.stepId },
          });

        await expect(pick()).resolves.toBeNull();

        await prisma.stepPresentation.create({
          data: {
            completedAt: new Date(),
            content: { form: "table", table: { headings: ["East", "North"], rows: [["2", "5"]] } },
            key: "table",
            runId: randomUUID(),
            stepId: lesson.stepId,
          },
        });

        await Promise.all([pick(), pick()]);
      }),
    );

    await expect(loadGoalLens(person)).resolves.toMatchObject({
      forms: [{ basis: { kind: "evidence" }, stance: "lead", value: "table" }],
    });

    await prisma.userLearningProfile.create({ data: { memoryEnabled: false, userId } });

    await expect(loadGoalLens(person)).resolves.toMatchObject({ forms: [] });
  });
});
