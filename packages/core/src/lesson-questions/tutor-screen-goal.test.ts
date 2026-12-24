import { randomUUID } from "node:crypto";
import { GOAL_TUTOR_MODEL } from "@zoonk/ai/tasks/tutor/goal-tutor";
import { and, countRows, executeSql, found, prisma, sql } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { FREE_LESSON_LIMIT } from "../entitlements/limits";
import {
  setupPlayableLesson,
  stepOfKind,
} from "../lesson-player/_test-utils/playable-lesson-setup";
import { getPlayableLibraryLesson } from "../lesson-player/get-playable-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { saveLessonContent } from "../library/lessons/_utils/save-lesson-content";
import { updateMemoryFromActivity } from "../memory/update-memory-from-activity";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { editSaying, removeSaying } from "../profile/sayings/change-saying";
import { MAX_SAYINGS } from "../profile/sayings/saying-contract";
import { buddyTarget } from "./_test-utils/buddy-target";
import { planRequest } from "./_test-utils/plan-request";
import {
  claimLessonQuestionAnswer,
  completeLessonQuestionAnswer,
  rememberLessonQuestionAnswer,
} from "./answer-lifecycle";
import { type LessonQuestionContextInput, type TutorTarget } from "./contract";
import { createLessonQuestion } from "./create-lesson-question";
import { decideTeachingChange } from "./decide-teaching-change";
import { finishTutorFigure } from "./figures/draw-tutor-figure";
import { proposeTeachingChange } from "./figures/propose-teaching-change";
import { lookUpTutorData } from "./look-up-tutor-data";
import { proposeTutorPlanChange } from "./propose-tutor-plan-change";

vi.mock("../memory/update-memory-from-activity", () => ({
  updateMemoryFromActivity: vi.fn(async () => []),
}));

const NOW = new Date("2020-09-28T12:00:00Z");

const MODEL = "openai/gpt-6-luna";

const ANSWER_RUN = {
  answer: "Prepared it: nothing changes until you confirm it on the card.",
  finishReason: "stop",
  generatedAt: NOW.toISOString(),
  model: MODEL,
  promptVersion: "goal-tutor-test",
  provider: "openai",
  runId: "run-screen-buddy",
};

async function plannedGoal(userId: string, title = "Get a UX job") {
  const library = await planLibraryFixture({
    skills: [
      { area: "Research", lessons: 4 },
      { area: "Portfolio", lessons: 4 },
    ],
  });

  const { goal } = await unplannedGoalFixture({
    settings: { startDate: "2020-09-28" },
    title,
    userId,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const [chapter] = library.chapters;

  if (!chapter) {
    throw new Error("Expected the plan's chapter");
  }

  return { chapter, goal, skills: library.skills };
}

async function switchGoalsMidAnswer() {
  const user = await userFixture();

  const [asked, other] = await Promise.all([
    plannedGoal(user.id),
    plannedGoal(user.id, "Learn Figma"),
  ]);

  await learningProfileFixture({ activeGoalId: asked.goal.id, userId: user.id });
  mockSession(user.id);

  const { claim, questionId } = await askAndClaim({
    context: { kind: "chapter" },
    target: { chapterId: asked.chapter.id, kind: "chapter" },
  });

  await found(
    prisma.orm.public.UserLearningProfile.where({ userId: user.id }).updateAll({
      activeGoalId: other.goal.id,
    }),
  );

  return { answering: { questionId, revision: claim.revision }, asked, other, user };
}

async function goalWithEmptyPlan(userId: string) {
  const goal = await goalFixture({ title: "Get a UX job", userId });
  await planFixture({ goalId: goal.id, graph: { skills: [] } });
  return goal;
}

async function askAndClaim({
  context,
  question = "Can my portfolio case study start earlier?",
  target,
}: {
  context: LessonQuestionContextInput;
  question?: string;
  target: TutorTarget;
}) {
  const created = await createLessonQuestion({
    input: { context, question, requestId: randomUUID() },
    target,
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  const claimed = await claimLessonQuestionAnswer({ questionId: created.question.id });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a claimed answer, received ${claimed.status}`);
  }

  return { claim: claimed.claim, questionId: created.question.id };
}

async function requestTable() {
  const { lesson, steps, user } = await setupPlayableLesson();
  const goal = await goalWithEmptyPlan(user.id);
  mockSession(user.id);
  const step = stepOfKind(steps, "explanation");

  const request = async (question: string) => {
    const { claim, questionId } = await askAndClaim({
      context: { kind: "step", stepId: step.id, stepNumber: 2 },
      question,
      target: { kind: "lesson", lessonId: lesson.id },
    });

    const proposal = await proposeTeachingChange({
      questionId,
      revision: claim.revision,
      teaching: { form: "table", scope: "once", sentence: "Show a table" },
    });

    assert(proposal.status === "proposed");
    const { change, figure } = proposal.card;
    assert(figure);

    const decide = (status: "applied" | "undone") =>
      decideTeachingChange({ changeId: change.id, decision: { status } });

    return {
      change,
      decide,
      figureId: figure.id,
      finish: () =>
        completeLessonQuestionAnswer({ ...ANSWER_RUN, questionId, revision: claim.revision }),
    };
  };

  return {
    ...(await request("Show a table")),
    again: () => request("Show a table with different values"),
    goalId: goal.id,
    lessonId: lesson.id,
    stepId: step.id,
    userId: user.id,
  };
}

async function finishTable(figureId: string) {
  const content = {
    fields: { headings: ["A", "B"], rows: [["1", "2"]] },
    template: "table" as const,
  };

  await finishTutorFigure({
    figureId,
    result: {
      content,
      provenance: {
        generatedAt: ANSWER_RUN.generatedAt,
        model: MODEL,
        promptVersion: ANSWER_RUN.promptVersion,
        runId: ANSWER_RUN.runId,
      },
      status: "valid",
    },
  });

  return content;
}

describe("the buddy on a screen inside a goal", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps one checked drawing on reload until Undo or removal of its own saying", async () => {
    const { change, decide, figureId, goalId, lessonId, stepId, userId } = await requestTable();

    expect(change.canApply).toBe(false);
    await expect(decide("applied")).resolves.toMatchObject({ status: "drawing" });

    const content = await finishTable(figureId);

    const reload = async () => {
      const result = await getPlayableLibraryLesson({ lessonId });
      assert(result?.status === "ready");
      return result.lesson.appliedFigures ?? [];
    };

    const sayings = () =>
      prisma.orm.public.LearnerSaying.where({ goalId, removedAt: null, userId }).all();

    await expect(reload()).resolves.toStrictEqual([]);

    await Promise.all([decide("applied"), decide("applied")]);

    await expect(sayings()).resolves.toMatchObject([{ source: "buddy", text: "Show a table" }]);
    await expect(reload()).resolves.toStrictEqual([{ changeId: change.id, content, stepId }]);

    await decide("undone");

    await expect(reload()).resolves.toStrictEqual([]);
    await expect(sayings()).resolves.toStrictEqual([]);

    await decide("applied");
    const [saying] = await sayings();
    assert(saying);

    await expect(countRows(prisma.orm.public.LearnerSaying.where({ userId }))).resolves.toBe(1);

    await editSaying({ id: saying.id, input: { text: "Please use tables" } });

    await expect(reload()).resolves.toStrictEqual([{ changeId: change.id, content, stepId }]);

    await removeSaying({ id: saying.id });

    await expect(reload()).resolves.toStrictEqual([]);

    await expect(
      prisma.orm.public.TeachingChange.where({ id: change.id }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "undone" });
  });

  it("prepares just the next lesson on Apply and counts its start only when opened", async () => {
    const { decide, figureId, goalId, lessonId, userId } = await requestTable();
    await finishTable(figureId);
    const plan = await prisma.orm.public.Plan.where({ goalId }).firstOrThrow();
    const next = await playableLessonFixture({ steps: ["explanation", "check", "explanation"] });
    const later = await playableLessonFixture();

    await Promise.all(
      [lessonId, next.lesson.id, later.lesson.id].map((id, position) =>
        planItemFixture({ lessonId: id, planId: plan.id, position }),
      ),
    );

    await Promise.all([decide("applied"), decide("applied")]);

    const usage = () =>
      prisma.orm.public.UsageRecord.where({ targetId: next.lesson.id, userId }).first();

    await expect(usage()).resolves.toMatchObject({ countedAt: null, generated: true });

    const claims = await prisma.orm.public.TutorFigure.where((row) =>
      row.step.some((step) => step.lessonId.in([next.lesson.id, later.lesson.id])),
    )
      .orderBy((row) => row.step.position.asc())
      .all();

    expect(claims.map((row) => row.stepId)).toStrictEqual(
      next.steps.filter((step) => step.kind === "explanation").map((step) => step.id),
    );

    assert(claims[0]);

    await expect(
      prisma.orm.public.FollowUp.where({ key: claims[0].id, userId }).first(),
    ).resolves.toMatchObject({ input: { figureIds: claims.map((row) => row.id) } });

    await startLibraryLesson({ input: { goalId }, lessonId: next.lesson.id });

    await expect(usage()).resolves.toMatchObject({ countedAt: NOW });
  });

  it("claims newly written screens only for the lesson the plan still names next", async () => {
    const { decide, figureId, goalId, lessonId: current } = await requestTable();
    await finishTable(figureId);
    await decide("applied");
    const plan = await prisma.orm.public.Plan.where({ goalId }).firstOrThrow();
    await planItemFixture({ lessonId: current, planId: plan.id, position: 0 });
    await startLibraryLesson({ input: { goalId }, lessonId: current });
    const workflowRunId = randomUUID();

    const lessons = await Promise.all(
      [1, 2].map(async (position) => {
        const lesson = await libraryLessonFixture({
          contentRunId: workflowRunId,
          contentStatus: "running",
        });

        await planItemFixture({ lessonId: lesson.id, planId: plan.id, position });
        return lesson.id;
      }),
    );

    await Promise.all(
      lessons.map((lessonId) =>
        saveLessonContent({
          language: "en",
          lessonId,
          planGoalId: goalId,
          screens: [
            {
              content: { text: "Each pair has two socks." },
              kind: "explanation",
              mathItem: null,
              provenance: {
                generatedAt: NOW,
                model: MODEL,
                promptVersion: "test",
                runId: randomUUID(),
                sources: [],
              },
              skillId: null,
            },
          ],
          summary: { ideas: [], shape: "hub" },
          workflowRunId,
        }),
      ),
    );

    const figures = await prisma.orm.public.TutorFigure.where((row) =>
      row.step.some((step) => step.lessonId.in(lessons)),
    )
      .select("id")
      .include("step", (step) => step.select("lessonId"))
      .all();

    expect(figures.map(({ step }) => ({ step }))).toStrictEqual([
      { step: { lessonId: lessons[0] } },
    ]);
  });

  it("draws a shared lesson once for the goal and stops showing it after Undo", async () => {
    const { decide, figureId, goalId, userId } = await requestTable();
    await finishTable(figureId);
    await decide("applied");
    const { lesson, steps } = await setupPlayableLesson();
    const step = stepOfKind(steps, "explanation");
    mockSession(userId);
    const start = () => startLibraryLesson({ input: { goalId }, lessonId: lesson.id });

    await Promise.all([start(), start()]);

    const drawings = await prisma.orm.public.TutorFigure.where({
      form: "table",
      stepId: step.id,
    }).all();

    expect(drawings).toHaveLength(1);

    const [drawing] = drawings;
    assert(drawing);
    const other = await requestTable();
    await finishTable(other.figureId);
    await other.decide("applied");
    await startLibraryLesson({ input: { goalId: other.goalId }, lessonId: lesson.id });

    await expect(
      prisma.orm.public.UsageRecord.where({ targetId: lesson.id, userId: other.userId }).first(),
    ).resolves.toMatchObject({ generated: false });

    const content = await finishTable(drawing.id);

    await expect(getPlayableLibraryLesson({ lessonId: lesson.id })).resolves.toMatchObject({
      lesson: { appliedFigures: [{ changeId: other.change.id, content, stepId: step.id }] },
    });

    mockSession(userId);
    const read = () => getPlayableLibraryLesson({ lessonId: lesson.id });

    await expect(read()).resolves.toMatchObject({
      lesson: { appliedFigures: [{ content, stepId: step.id }] },
    });

    await decide("undone");

    await expect(read()).resolves.not.toHaveProperty("lesson.appliedFigures");
  });

  it("applies a standing request once while drawing, even on replay after Undo", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({
      steps: ["explanation", "check", "explanation"],
    });

    const goal = await goalWithEmptyPlan(user.id);
    await startLibraryLesson({ input: { goalId: goal.id }, lessonId: lesson.id });
    const step = stepOfKind(steps, "explanation");
    const question = "Use tables in my lessons";

    const { claim, questionId } = await askAndClaim({
      context: { kind: "step", stepId: step.id, stepNumber: step.position + 1 },
      question,
      target: { kind: "lesson", lessonId: lesson.id },
    });

    const ask = () =>
      proposeTeachingChange({
        questionId,
        revision: claim.revision,
        teaching: { form: "table", scope: "standing", sentence: question },
      });

    const [first, replay] = await Promise.all([ask(), ask()]);
    assert(first.status === "applied");

    expect(first.card.figure?.status).toBe("drawing");
    expect(replay).toStrictEqual(first);

    const sayings = () =>
      prisma.orm.public.LearnerSaying.where({ removedAt: null, userId: user.id }).all();

    await expect(sayings()).resolves.toMatchObject([{ text: question }]);

    await expect(
      countRows(
        prisma.orm.public.TutorFigure.where((row) =>
          row.step.some((stepRow) => stepRow.lessonId.eq(lesson.id)),
        ),
      ),
    ).resolves.toBe(2);

    await expect(
      countRows(prisma.orm.public.FollowUp.where({ kind: "drawTutorFigure", userId: user.id })),
    ).resolves.toBe(2);

    await decideTeachingChange({ changeId: first.card.change.id, decision: { status: "undone" } });
    await ask();

    await expect(sayings()).resolves.toStrictEqual([]);
  });

  it.each(["full", "limit"] as const)(
    "rolls back a refused standing request (%s)",
    async (reason) => {
      const { lesson, steps, user } = await setupPlayableLesson({
        steps: ["explanation", "explanation"],
      });

      const goal = await goalWithEmptyPlan(user.id);
      const step = stepOfKind(steps, "explanation");
      const question = "Use charts whenever possible";

      const { claim, questionId } = await askAndClaim({
        context: { kind: "step", stepId: step.id, stepNumber: 2 },
        question,
        target: { kind: "lesson", lessonId: lesson.id },
      });

      if (reason === "full") {
        await prisma.orm.public.LearnerSaying.createAndCount(
          Array.from({ length: MAX_SAYINGS }, (_, index) => ({
            goalId: goal.id,
            source: "buddy" as const,
            text: `Preference ${index}`,
            userId: user.id,
          })),
        );
      } else {
        await found(prisma.orm.public.User.where({ id: user.id }).updateAll({ isAnonymous: true }));
        await usageRecordsFixture({ count: 1, createdAt: NOW, generated: true, userId: user.id });
        mockGuestSession(user.id);
        await startLibraryLesson({ input: { goalId: goal.id }, lessonId: lesson.id });
      }

      await expect(
        proposeTeachingChange({
          questionId,
          revision: claim.revision,
          teaching: { form: "chart", scope: "standing", sentence: question },
        }),
      ).resolves.toStrictEqual({ status: reason });

      await expect(
        countRows(prisma.orm.public.LearnerSaying.where({ text: question, userId: user.id })),
      ).resolves.toBe(0);

      await expect(countRows(prisma.orm.public.TeachingChange.where({ questionId }))).resolves.toBe(
        0,
      );

      await expect(
        countRows(prisma.orm.public.TutorFigure.where({ stepId: step.id })),
      ).resolves.toBe(0);

      await expect(
        countRows(prisma.orm.public.FollowUp.where({ kind: "drawTutorFigure", userId: user.id })),
      ).resolves.toBe(0);
    },
  );

  it("draws the open lesson when the limit stops only the lesson after it", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({
      steps: ["explanation", "explanation"],
    });

    const goal = await goalWithEmptyPlan(user.id);
    const plan = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();
    const next = await playableLessonFixture();

    await Promise.all(
      [lesson.id, next.lesson.id].map((lessonId, position) =>
        planItemFixture({ lessonId, planId: plan.id, position }),
      ),
    );

    await usageRecordsFixture({ count: FREE_LESSON_LIMIT - 1, createdAt: NOW, userId: user.id });
    await startLibraryLesson({ input: { goalId: goal.id }, lessonId: lesson.id });
    const step = stepOfKind(steps, "explanation");
    const question = "Use charts whenever possible";

    const { claim, questionId } = await askAndClaim({
      context: { kind: "step", stepId: step.id, stepNumber: 2 },
      question,
      target: { kind: "lesson", lessonId: lesson.id },
    });

    await expect(
      proposeTeachingChange({
        questionId,
        revision: claim.revision,
        teaching: { form: "chart", scope: "standing", sentence: question },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(
      countRows(
        prisma.orm.public.TutorFigure.where((row) =>
          row.step.some((stepRow) => stepRow.lessonId.eq(lesson.id)),
        ),
      ),
    ).resolves.toBe(2);

    await expect(
      countRows(
        prisma.orm.public.TutorFigure.where((row) =>
          row.step.some((stepRow) => stepRow.lessonId.eq(next.lesson.id)),
        ),
      ),
    ).resolves.toBe(0);
  });

  it("saves the form from a check without drawing the check", async () => {
    const { lesson, steps, user } = await setupPlayableLesson();
    const goal = await goalWithEmptyPlan(user.id);
    await startLibraryLesson({ input: { goalId: goal.id }, lessonId: lesson.id });
    const step = stepOfKind(steps, "check");
    const question = "I learn better with diagrams";

    const { claim, questionId } = await askAndClaim({
      context: { kind: "step", stepId: step.id, stepNumber: 4 },
      question,
      target: { kind: "lesson", lessonId: lesson.id },
    });

    const result = await proposeTeachingChange({
      questionId,
      revision: claim.revision,
      teaching: { form: "diagram", scope: "standing", sentence: question },
    });

    assert(result.status === "applied");

    expect(result.card.figure).toBeNull();
    expect(result.card.change.form).toBe("diagram");

    await completeLessonQuestionAnswer({ ...ANSWER_RUN, questionId, revision: claim.revision });
    await rememberLessonQuestionAnswer({ questionId });

    expect(updateMemoryFromActivity).not.toHaveBeenCalled();

    await expect(
      prisma.orm.public.TutorFigure.where((row) =>
        row.step.some((stepRow) => stepRow.lessonId.eq(lesson.id)),
      ).all(),
    ).resolves.toMatchObject([{ form: "diagram", stepId: stepOfKind(steps, "explanation").id }]);
  });

  it("keeps the prepared lesson playable when the guest has used their generated lesson", async () => {
    const { decide, figureId, goalId, userId } = await requestTable();
    await finishTable(figureId);
    const { lesson } = await setupPlayableLesson();
    const plan = await prisma.orm.public.Plan.where({ goalId }).firstOrThrow();
    await planItemFixture({ lessonId: lesson.id, planId: plan.id, position: 0 });
    await found(prisma.orm.public.User.where({ id: userId }).updateAll({ isAnonymous: true }));
    await usageRecordsFixture({ count: 1, createdAt: NOW, generated: true, userId });
    mockGuestSession(userId);
    await decide("applied");

    await expect(
      prisma.orm.public.UsageRecord.where({ targetId: lesson.id, userId }).first(),
    ).resolves.toBeNull();

    await expect(
      startLibraryLesson({ input: { goalId }, lessonId: lesson.id }),
    ).resolves.toMatchObject({ status: "started" });

    await expect(
      countRows(
        prisma.orm.public.TutorFigure.where((row) =>
          row.step.some((step) => step.lessonId.eq(lesson.id)),
        ),
      ),
    ).resolves.toBe(0);
  });

  it("shares repeated drawings and keeps one sentence until the last Undo", async () => {
    const first = await requestTable();
    await first.finish();
    await finishTable(first.figureId);
    await first.decide("applied");
    const second = await first.again();

    expect(second.figureId).toBe(first.figureId);

    await second.decide("applied");

    const count = () =>
      countRows(prisma.orm.public.LearnerSaying.where({ removedAt: null, userId: first.userId }));

    await expect(count()).resolves.toBe(1);

    await first.decide("undone");

    await expect(count()).resolves.toBe(1);

    await expect(
      prisma.orm.public.TeachingChange.where({ id: second.change.id }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "applied" });

    await second.decide("undone");

    await expect(count()).resolves.toBe(0);
  });

  it("offers the preference without showing a picture that failed its checks", async () => {
    const { decide, figureId, userId } = await requestTable();
    await finishTutorFigure({ figureId, result: { status: "failed" } });

    await expect(countRows(prisma.orm.public.LearnerSaying.where({ userId }))).resolves.toBe(0);

    await expect(decide("applied")).resolves.toMatchObject({
      figure: { content: null, status: "failed" },
      status: "updated",
    });

    await expect(countRows(prisma.orm.public.LearnerSaying.where({ userId }))).resolves.toBe(1);
  });

  it("reads the learner's goal and plan with the chapter they asked from", async () => {
    const user = await userFixture();
    const { chapter, goal } = await plannedGoal(user.id);
    mockSession(user.id);

    const { claim, questionId } = await askAndClaim({
      context: { kind: "chapter" },
      target: { chapterId: chapter.id, kind: "chapter" },
    });

    expect(claim.analytics).toStrictEqual({ distinctId: user.id, goalId: goal.id });

    await expect(
      prisma.orm.public.LessonQuestion.where({ id: questionId }).firstOrThrow(),
    ).resolves.toMatchObject({ requestedModel: GOAL_TUTOR_MODEL, status: "running" });

    expect(claim.contextSnapshot).toMatchObject({
      goal: { title: "Get a UX job" },
      scope: { kind: "plan" },
      screen: { chapter: { title: chapter.title }, scope: { kind: "chapter" } },
      setup: { areas: [{ name: "Research" }, { name: "Portfolio" }] },
    });
  });

  it("keeps a private course's words private when a learner asks about a step with a plan", async () => {
    const { lesson, steps, user } = await setupPlayableLesson();
    const goal = await goalWithEmptyPlan(user.id);
    const course = await courseFixture({ userId: user.id, visibility: "private" });
    const chapter = await libraryChapterFixture({ homeCourseId: course.id });

    await found(
      prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({ homeChapterId: chapter.id }),
    );

    mockSession(user.id);
    const step = stepOfKind(steps, "explanation");

    const { claim } = await askAndClaim({
      context: { kind: "step", stepId: step.id, stepNumber: 2 },
      question: "Can I move this topic to next week?",
      target: { kind: "lesson", lessonId: lesson.id },
    });

    expect(claim.shareAnswer).toBe(false);

    expect(claim.contextSnapshot).toMatchObject({
      goal: { title: goal.title },
      privateContent: true,
      scope: { kind: "plan" },
      screen: {
        chapter: { title: chapter.title },
        course: { title: course.title },
        lesson: { title: lesson.title },
        scope: { kind: "step" },
      },
    });
  });

  it("reads what the lesson settles in a narrow goal's question beside the screen, never in it", async () => {
    const { lesson, skill, steps, user } = await setupPlayableLesson();
    const sentence = "Ferritin tells iron deficiency apart when inflammation raises it.";
    const goal = await goalFixture({ title: "Anemia in heart failure", userId: user.id });

    await planFixture({
      goalId: goal.id,
      graph: {
        skills: [
          { goalConnection: sentence, lessons: 1, name: skill.name, round: 0, skillId: skill.id },
        ],
      },
    });

    mockSession(user.id);
    const step = stepOfKind(steps, "explanation");

    const { claim } = await askAndClaim({
      context: { kind: "step", stepId: step.id, stepNumber: 2 },
      question: "Why am I studying this?",
      target: { kind: "lesson", lessonId: lesson.id },
    });

    const snapshot = claim.contextSnapshot;
    assert(snapshot.scope.kind === "plan" && "screen" in snapshot);

    expect(snapshot).toMatchObject({ lessonConnection: sentence });
    expect(JSON.stringify(snapshot.screen)).not.toContain(sentence);
  });

  it("tells the buddy what each lesson of the open set settles in a narrow goal's question", async () => {
    const user = await userFixture();
    const sentence = "Ferritin tells iron deficiency apart when inflammation raises it.";
    const library = await planLibraryFixture({ skills: [{ area: "Labs", lessons: 4 }] });

    const { goal } = await unplannedGoalFixture({
      settings: { startDate: "2020-09-28" },
      title: "Anemia in heart failure",
      userId: user.id,
    });

    await createGoalPath({
      goalId: goal.id,
      graph: {
        ...library.graph,
        skills: library.graph.skills.map((skill) => ({ ...skill, goalConnection: sentence })),
      },
    });

    mockSession(user.id);

    const { claim } = await askAndClaim({
      context: { kind: "plan" },
      question: "Why am I studying this?",
      target: buddyTarget(goal.id),
    });

    const snapshot = claim.contextSnapshot;
    assert(snapshot.scope.kind === "plan" && "today" in snapshot);

    expect(snapshot.today?.items).toContainEqual(
      expect.objectContaining({ goalConnection: sentence, kind: "lesson" }),
    );
  });

  it("looks up and changes the goal it was asked under when the learner opens another one mid-answer", async () => {
    const { answering, asked, other } = await switchGoalsMidAnswer();

    await expect(
      lookUpTutorData({ ...answering, area: null, query: null, what: "goals" }),
    ).resolves.toMatchObject({
      goals: expect.arrayContaining([
        expect.objectContaining({ open: false, thisGoal: true, title: "Get a UX job" }),
        expect.objectContaining({ open: true, thisGoal: false, title: "Learn Figma" }),
      ]),
      status: "found",
    });

    await expect(
      proposeTutorPlanChange({
        ...answering,
        requests: [planRequest({ areas: ["Portfolio"], kind: "focusAreas" })],
      }),
    ).resolves.toMatchObject({ status: "proposed" });

    const [onAsked, onOther] = await Promise.all([
      countRows(
        prisma.orm.public.PlanChange.where((row) =>
          and(
            row.plan.some((plan) => plan.goalId.eq(asked.goal.id)),
            row.status.eq("proposed"),
          ),
        ),
      ),
      countRows(
        prisma.orm.public.PlanChange.where((row) =>
          and(
            row.plan.some((plan) => plan.goalId.eq(other.goal.id)),
            row.status.eq("proposed"),
          ),
        ),
      ),
    ]);

    expect({ onAsked, onOther }).toStrictEqual({ onAsked: 1, onOther: 0 });
  });

  it("gives the buddy's search the names the learner goes by, to keep them out of what it sends", async () => {
    const user = await userFixture({
      email: `ana.lima.${randomUUID()}@zoonk.test`,
      name: "Ana Lima",
    });

    const { chapter } = await plannedGoal(user.id);

    await learningProfileFixture({ buddyName: "Zu", userId: user.id });
    mockSession(user.id);

    const { claim } = await askAndClaim({
      context: { kind: "chapter" },
      target: { chapterId: chapter.id, kind: "chapter" },
    });

    expect(claim.learnerNames).toStrictEqual(
      expect.arrayContaining(["Ana Lima", user.email.split("@")[0], "Zu"]),
    );
  });

  it("marks the words of the learner's own private chapter as theirs, never a public chapter's", async () => {
    const user = await userFixture();
    const { chapter } = await plannedGoal(user.id);
    mockSession(user.id);

    const target = { chapterId: chapter.id, kind: "chapter" } as const;
    const onPublic = await askAndClaim({ context: { kind: "chapter" }, target });

    expect(onPublic.claim.contextSnapshot).toMatchObject({ privateContent: false });

    await completeLessonQuestionAnswer({
      ...ANSWER_RUN,
      questionId: onPublic.questionId,
      revision: onPublic.claim.revision,
    });

    await found(
      prisma.orm.public.Chapter.where({ id: chapter.id }).updateAll({
        ownerId: user.id,
        visibility: "private",
      }),
    );

    const onOwn = await askAndClaim({
      context: { kind: "chapter" },
      question: "And here?",
      target,
    });

    expect(onOwn.claim.contextSnapshot).toMatchObject({ privateContent: true });
  });

  it("reads a question saved before its Library text was marked as private", async () => {
    const user = await userFixture();
    const { chapter } = await plannedGoal(user.id);
    mockSession(user.id);

    const created = await createLessonQuestion({
      input: { context: { kind: "chapter" }, question: "And here?", requestId: randomUUID() },
      target: { chapterId: chapter.id, kind: "chapter" },
    });

    if (created.status !== "created") {
      throw new Error(`Expected a created question, received ${created.status}`);
    }

    const questionId = created.question.id;

    await executeSql(sql`
      UPDATE lesson_questions SET context_snapshot = context_snapshot - 'privateContent'
      WHERE id = ${questionId}::uuid`);

    const claimed = await claimLessonQuestionAnswer({ questionId });

    expect(claimed).toMatchObject({ claim: { contextSnapshot: { privateContent: true } } });
  });

  it("marks a plan built from the learner's own private course", async () => {
    const user = await userFixture();
    const { chapter, goal } = await plannedGoal(user.id);
    const course = await courseFixture({ userId: user.id, visibility: "private" });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ primaryCourseId: course.id }),
    );

    mockSession(user.id);

    const { claim } = await askAndClaim({
      context: { kind: "chapter" },
      target: { chapterId: chapter.id, kind: "chapter" },
    });

    expect(claim.contextSnapshot).toMatchObject({ privateContent: true });
  });

  it("answers about a chapter alone for a learner without a goal, with no plan to change", async () => {
    const [user, chapter] = await Promise.all([userFixture(), libraryChapterFixture()]);
    mockSession(user.id);

    const { claim, questionId } = await askAndClaim({
      context: { kind: "chapter" },
      target: { chapterId: chapter.id, kind: "chapter" },
    });

    expect(claim.contextSnapshot).toMatchObject({
      chapter: { title: chapter.title },
      scope: { kind: "chapter" },
    });

    expect(claim.contextSnapshot).not.toHaveProperty("screen");

    await plannedGoal(user.id);
    const answering = { questionId, revision: claim.revision };

    await expect(
      proposeTutorPlanChange({
        ...answering,
        requests: [planRequest({ areas: ["Portfolio"], kind: "focusAreas" })],
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      lookUpTutorData({ ...answering, area: null, query: null, what: "goals" }),
    ).resolves.toStrictEqual({ status: "notFound", what: "goals" });
  });
});
