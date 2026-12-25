import { classifyQuestionGenerality } from "@zoonk/ai/tasks/explain/question-generality";
import {
  type QuickExplanation,
  generateQuickExplanation,
} from "@zoonk/ai/tasks/explain/quick-explanation";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { classifyUnsafePrompt } from "@zoonk/ai/tasks/identity/unsafe-prompt";
import { trackServerEvent } from "@zoonk/core/analytics/server";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { linkGuestAccount } from "../../../../../packages/auth/src/guests/link-guest-account";
import { ExpectedRunFailureError } from "../_shared/expected-run-failure";
import { StreamedRunFailureError } from "../_shared/streamed-run-failure";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { taskResult } from "../_test-utils/recorded-outputs";
import { getWorkflowWriteMock } from "../_test-utils/workflow-mock";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { lessonImagesWorkflow } from "../images/lesson-images-workflow";
import { explainQuestionWorkflow } from "./explain-question-workflow";

function explanation(courseTitle: string): QuickExplanation {
  return {
    check: {
      options: [
        {
          feedback: "Yes: the index is a basket of stocks.",
          isCorrect: true,
          text: "The basket is worth 2% more",
        },
        {
          feedback: "No: most stocks can fall on an up day.",
          isCorrect: false,
          text: "Every stock rose 2%",
        },
        {
          feedback: "No: points are only the index's unit.",
          isCorrect: false,
          text: "It gained 2 points",
        },
      ],
      question: "The market is up 2% today. What happened?",
    },
    description: "What a market index measures and what a 2% rise compares with.",
    goFurther: {
      overviewCourse: courseTitle,
      relatedQuestions: ["What is an index fund?", "Why do stocks fall?"],
    },
    recap: [
      "The market is an index.",
      "Big companies weigh more.",
      "Up 2% compares with yesterday.",
    ],
    screens: [
      { image: null, text: "“The market” is an **index**.", title: "The market isn't one price" },
      {
        image: null,
        text: "Each company counts by its size.",
        title: "Bigger companies weigh more",
      },
      { image: null, text: "It compares now with yesterday's close.", title: "Up 2% since when?" },
      { image: null, text: "An index fund follows the basket.", title: "Why it matters to you" },
    ],
    title: "What “the market is up 2%” means",
  };
}

async function explainGoal(question: string) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { question },
    kind: "explain",
    prompt: question,
    userId: user.id,
  });

  await db
    .insert(tables.plans)
    .values({ goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } });

  return { goal, user };
}

function mockGenerality(isGeneral: boolean) {
  vi.mocked(classifyQuestionGenerality).mockResolvedValue({
    isGeneral,
    probability: isGeneral ? 0.9 : 0.1,
  } as never);
}

describe(explainQuestionWorkflow, () => {
  beforeAll(async () => {
    await aiOrganizationFixture();
  });

  beforeEach(() => {
    vi.mocked(generateSearchTerms).mockImplementation(
      async ({ subjects }) =>
        taskResult({
          subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
        }) as never,
    );

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });
    vi.mocked(classifyUnsafePrompt).mockResolvedValue({ unsafe: false } as never);
  });

  it("explains a photographed page from what it says, privately, and makes nothing public from it", async () => {
    const page = `Problem 3: a train leaves at 9:40 and arrives at 11:05. ${crypto.randomUUID()}`;
    const { goal, user } = await explainGoal("Explain this page");

    const source = await sourceFixture({
      extractedText: page,
      kind: "upload",
      ownerId: user.id,
      visibility: "private",
    });

    await learnerSourceFixture({ goalId: goal.id, sourceId: source.id, userId: user.id });

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(
        explanation(`Travel time ${crypto.randomUUID().slice(0, 8)}`),
        "openai/gpt-6-luna",
      ),
    );

    const result = await explainQuestionWorkflow({ goalId: goal.id });

    expect(result.status).toBe("ready");
    expect(classifyQuestionGenerality).not.toHaveBeenCalled();
    expect(generateSearchTerms).not.toHaveBeenCalled();

    expect(generateQuickExplanation).toHaveBeenCalledWith(
      expect.objectContaining({ material: expect.stringContaining(page) }),
    );

    const [lesson, stored] = await Promise.all([
      db.query.lessons
        .findFirst({
          where: { id: result.lessonId ?? "" },
          with: { skills: { with: { skill: true } } },
        })
        .then(foundRow),
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ]);

    expect(lesson).toMatchObject({ ownerId: user.id, visibility: "private" });
    expect(lesson.skills[0]?.skill).toMatchObject({ ownerId: user.id, visibility: "private" });
    expect(stored.primaryCourseId).toBeNull();
    expect(start).not.toHaveBeenCalledWith(courseOutlineWorkflow, expect.anything());
  });

  it("answers a general question as a shared explanation and outlines its Overview course", async () => {
    const question = `what does it mean when the market is up 2%? ${crypto.randomUUID()}`;
    const courseTitle = `How the stock market works ${crypto.randomUUID().slice(0, 8)}`;
    const { goal } = await explainGoal(question);

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(explanation(courseTitle), "openai/gpt-6-luna"),
    );

    const result = await explainQuestionWorkflow({ goalId: goal.id });

    expect(result.status).toBe("ready");

    const [stored, lesson] = await Promise.all([
      db.query.goals
        .findFirst({
          where: { id: goal.id },
          with: { plan: { with: { items: true } }, primaryCourse: true },
        })
        .then(foundRow),
      db.query.lessons
        .findFirst({
          where: { id: result.lessonId ?? "" },
          with: { skills: { with: { skill: true } } },
        })
        .then(foundRow),
    ]);

    expect(lesson).toMatchObject({
      contentStatus: "completed",
      level: "overview",
      visibility: "public",
    });

    expect(lesson.skills[0]?.skill.name).toBe("What “the market is up 2%” means");
    expect(stored.plan?.items).toMatchObject([{ kind: "lesson", lessonId: lesson.id }]);
    expect(stored.primaryCourse).toMatchObject({ title: courseTitle, visibility: "public" });

    expect(stored.details).toMatchObject({
      relatedQuestions: ["What is an index fund?", "Why do stocks fall?"],
    });

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({
        bands: [{ level: "overview", skills: [] }],
        courseId: stored.primaryCourseId,
      }),
    ]);

    const events = getStreamedEvents().map(
      (event) => `${String(event.step)}:${String(event.status)}`,
    );

    expect(events.slice(0, 2)).toStrictEqual([
      "classifyQuestion:started",
      "classifyQuestion:completed",
    ]);

    expect(events.slice(2, -2).toSorted()).toStrictEqual([
      "findExplanation:completed",
      "findExplanation:started",
      "writeExplanation:started",
    ]);

    expect(events.slice(-2)).toStrictEqual([
      "writeExplanation:completed",
      "explanationReady:completed",
    ]);
  });

  it("writes the explanation while it looks for the same question asked before", async () => {
    const { goal } = await explainGoal(`why do cats purr? ${crypto.randomUUID()}`);
    const writing = Promise.withResolvers<null>();

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockImplementation(async () => {
      writing.resolve(null);

      return taskResult(
        explanation(`Cats ${crypto.randomUUID().slice(0, 8)}`),
        "openai/gpt-6-luna",
      );
    });

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) => {
      await (subjects.some((subject) => subject.kind === "skill") ? writing.promise : null);

      return taskResult({
        subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
      }) as never;
    });

    await expect(explainQuestionWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("lets the learner read the explanation before its course to go further is found", async () => {
    const { goal } = await explainGoal(`why is the sea salty? ${crypto.randomUUID()}`);
    const courseTitle = `Oceanography ${crypto.randomUUID().slice(0, 8)}`;
    const readable = Promise.withResolvers<null>();
    const courseSearch = Promise.withResolvers<null>();
    const releaseCourse = Promise.withResolvers<null>();

    getWorkflowWriteMock().mockImplementation(async () => {
      const event = getStreamedEvents().at(-1);

      if (event?.step === "writeExplanation" && event.status === "completed") {
        readable.resolve(null);
      }

      return null;
    });

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(explanation(courseTitle), "openai/gpt-6-luna"),
    );

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) => {
      if (subjects.some((subject) => subject.kind === "course")) {
        courseSearch.resolve(null);
        await releaseCourse.promise;
      }

      return taskResult({
        subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
      }) as never;
    });

    const workflow = explainQuestionWorkflow({ goalId: goal.id });

    try {
      await Promise.race([
        Promise.all([readable.promise, courseSearch.promise]),
        workflow.then(() => {
          throw new Error("The workflow ended before publishing the explanation");
        }),
      ]);

      await expect(
        db.$count(
          tables.planItems,
          matching.planItems({ lessonId: { isNotNull: true }, plan: { goalId: goal.id } }),
        ),
      ).resolves.toBe(1);

      await expect(
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ primaryCourseId: null });
    } finally {
      releaseCourse.resolve(null);
      await workflow;
    }

    await expect(workflow).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.query.goals
        .findFirst({ where: { id: goal.id }, with: { primaryCourse: true } })
        .then(foundRow),
    ).resolves.toMatchObject({ primaryCourse: { title: courseTitle } });
  });

  it("answers the same question at once for the next learner, with the same way to go further, and sets up both plans", async () => {
    const question = `why does the moon change shape? ${crypto.randomUUID()}`;
    const courseTitle = `The Moon ${crypto.randomUUID().slice(0, 8)}`;
    const [first, second] = await Promise.all([explainGoal(question), explainGoal(question)]);

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(explanation(courseTitle), "openai/gpt-6-luna"),
    );

    const written = await explainQuestionWorkflow({ goalId: first.goal.id });
    vi.mocked(generateQuickExplanation).mockClear();

    await expect(explainQuestionWorkflow({ goalId: second.goal.id })).resolves.toStrictEqual({
      goalId: second.goal.id,
      lessonId: written.lessonId,
      status: "reused",
    });

    expect(generateQuickExplanation).toHaveBeenCalledOnce();

    const taught = foundRow(
      await db.query.lessonSkills.findFirst({ where: { lessonId: written.lessonId ?? "" } }),
    );

    await expect(
      db.$count(tables.lessons, matching.lessons({ skills: { skillId: taught.skillId } })),
    ).resolves.toBe(1);

    await expect(
      db.query.goals
        .findFirst({ where: { id: second.goal.id }, with: { primaryCourse: true } })
        .then(foundRow),
    ).resolves.toMatchObject({
      details: { relatedQuestions: ["What is an index fund?", "Why do stocks fall?"] },
      primaryCourse: { title: courseTitle },
    });

    await expect(
      db.query.plans.findMany({
        columns: { setupTasks: true },
        where: { goalId: { in: [first.goal.id, second.goal.id] } },
      }),
    ).resolves.toStrictEqual([{ setupTasks: [] }, { setupTasks: [] }]);
  });

  it("finds the course to go further a guest's first question never got, for everyone after", async () => {
    const question = `why do birds migrate? ${crypto.randomUUID()}`;
    const courseTitle = `Birds ${crypto.randomUUID().slice(0, 8)}`;

    const [guest, learner, later] = await Promise.all([
      explainGoal(question),
      explainGoal(question),
      explainGoal(question),
    ]);

    await db
      .update(tables.users)
      .set({ isAnonymous: true })
      .where(eq(tables.users.id, guest.user.id));

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(explanation(courseTitle), "openai/gpt-6-luna"),
    );

    const written = await explainQuestionWorkflow({ goalId: guest.goal.id });

    await expect(explainQuestionWorkflow({ goalId: learner.goal.id })).resolves.toMatchObject({
      status: "reused",
    });

    const course = foundRow(await db.query.courses.findFirst({ where: { title: courseTitle } }));

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({ courseId: course.id }),
    ]);

    await expect(
      db.query.lessons.findFirst({ where: { id: written.lessonId ?? "" } }).then(foundRow),
    ).resolves.toMatchObject({ goFurtherCourseId: course.id });

    await explainQuestionWorkflow({ goalId: later.goal.id });

    await expect(
      db.query.goals.findMany({
        columns: { primaryCourseId: true },
        where: { id: { in: [learner.goal.id, later.goal.id] } },
      }),
    ).resolves.toStrictEqual([{ primaryCourseId: course.id }, { primaryCourseId: course.id }]);
  });

  it("answers with the explanation already written even when the new writing fails", async () => {
    const question = `why do leaves fall? ${crypto.randomUUID()}`;
    const [first, second] = await Promise.all([explainGoal(question), explainGoal(question)]);

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValueOnce(
      taskResult(explanation(`Trees ${crypto.randomUUID().slice(0, 8)}`), "openai/gpt-6-luna"),
    );

    const written = await explainQuestionWorkflow({ goalId: first.goal.id });

    vi.mocked(generateQuickExplanation).mockRejectedValueOnce(new Error("Provider unavailable"));

    await expect(explainQuestionWorkflow({ goalId: second.goal.id })).resolves.toStrictEqual({
      goalId: second.goal.id,
      lessonId: written.lessonId,
      status: "reused",
    });
  });

  it("keeps a personal question's explanation private to the learner", async () => {
    const { goal, user } = await explainGoal(
      `should I sell my own shares this week? ${crypto.randomUUID()}`,
    );

    mockGenerality(false);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(explanation(`Investing ${crypto.randomUUID().slice(0, 8)}`), "openai/gpt-6-luna"),
    );

    const result = await explainQuestionWorkflow({ goalId: goal.id });

    await expect(
      db.query.lessons.findFirst({ where: { id: result.lessonId ?? "" } }).then(foundRow),
    ).resolves.toMatchObject({ ownerId: user.id, visibility: "private" });

    expect(generateSearchTerms).not.toHaveBeenCalledWith(
      expect.objectContaining({ subjects: [expect.objectContaining({ kind: "skill" })] }),
    );

    expect(start).toHaveBeenCalledWith(lessonImagesWorkflow, [
      expect.objectContaining({
        analytics: expect.objectContaining({ contentScope: "personal" }),
        lessonId: result.lessonId,
      }),
    ]);
  });

  it("answers a guest who makes an account while their question is explained", async () => {
    const { goal, user } = await explainGoal(
      `should I sell my own shares this week? ${crypto.randomUUID()}`,
    );

    const account = await userFixture();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));
    mockGenerality(false);

    vi.mocked(generateQuickExplanation).mockImplementation(async () => {
      await linkGuestAccount({ account: { id: account.id }, guestUserId: user.id });
      return taskResult(explanation(`Investing ${crypto.randomUUID().slice(0, 8)}`));
    });

    const result = await explainQuestionWorkflow({ goalId: goal.id });

    await expect(
      db.query.lessons.findFirst({ where: { id: result.lessonId ?? "" } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed", ownerId: account.id });
  });

  it("draws the pictures a new explanation asks for, and none again when it's reused", async () => {
    const question = `why is the sky blue? ${crypto.randomUUID()}`;
    const [first, second] = await Promise.all([explainGoal(question), explainGoal(question)]);
    const written = explanation(`Light ${crypto.randomUUID().slice(0, 8)}`);

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(
        {
          ...written,
          screens: written.screens.map((screen) => ({
            ...screen,
            image: { alt: "Light splitting into colors through a glass prism", prompt: "A prism" },
          })),
        },
        "openai/gpt-6-luna",
      ),
    );

    const result = await explainQuestionWorkflow({ goalId: first.goal.id });

    expect(start).toHaveBeenCalledWith(lessonImagesWorkflow, [
      {
        analytics: { contentScope: "shared", distinctId: first.user.id, goalId: first.goal.id },
        lessonId: result.lessonId,
      },
    ]);

    vi.mocked(start).mockClear();

    await expect(explainQuestionWorkflow({ goalId: second.goal.id })).resolves.toMatchObject({
      status: "reused",
    });

    expect(start).not.toHaveBeenCalledWith(lessonImagesWorkflow, expect.anything());
  });

  it("draws a guest's shared answer's pictures for everyone after, but makes no course to go further", async () => {
    const question = `why do leaves change color? ${crypto.randomUUID()}`;
    const { goal, user } = await explainGoal(question);
    const written = explanation(`Leaves ${crypto.randomUUID().slice(0, 8)}`);

    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));
    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(
        {
          ...written,
          screens: written.screens.map((screen) => ({
            ...screen,
            image: { alt: "A red maple leaf with five pointed lobes", prompt: "A maple leaf" },
          })),
        },
        "openai/gpt-6-luna",
      ),
    );

    const result = await explainQuestionWorkflow({ goalId: goal.id });

    expect(result).toMatchObject({ status: "ready" });

    expect(start).toHaveBeenCalledWith(lessonImagesWorkflow, [
      {
        analytics: { contentScope: "shared", distinctId: user.id, goalId: goal.id },
        lessonId: result.lessonId,
      },
    ]);

    expect(start).not.toHaveBeenCalledWith(courseOutlineWorkflow, expect.anything());

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ primaryCourseId: null });
  });

  it("draws no pictures for a guest's own answer", async () => {
    const { goal, user } = await explainGoal(
      `should I sell my own shares this week? ${crypto.randomUUID()}`,
    );

    const written = explanation(`Shares ${crypto.randomUUID().slice(0, 8)}`);

    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));
    mockGenerality(false);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(
        {
          ...written,
          screens: written.screens.map((screen) => ({
            ...screen,
            image: { alt: "A share price chart falling", prompt: "A falling chart" },
          })),
        },
        "openai/gpt-6-luna",
      ),
    );

    await expect(explainQuestionWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });

    expect(start).not.toHaveBeenCalledWith(lessonImagesWorkflow, expect.anything());
  });

  it("writes once more when an explanation fails its checks, then fails without saving and counts the failure", async () => {
    const { goal } = await explainGoal(`how do tides work? ${crypto.randomUUID()}`);
    const broken = explanation("Oceans");

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult({ ...broken, description: "" }, "openai/gpt-6-luna"),
    );

    await expect(explainQuestionWorkflow({ goalId: goal.id, platform: "android" })).rejects.toThrow(
      StreamedRunFailureError,
    );

    expect(generateQuickExplanation).toHaveBeenCalledTimes(2);

    await expect(
      db.$count(tables.planItems, matching.planItems({ plan: { goalId: goal.id } })),
    ).resolves.toBe(0);

    expect(trackServerEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        distinctId: goal.userId,
        name: "Generation Failed",
        properties: { content_kind: "explanation", model: null, task: "explain-question" },
        shared: expect.objectContaining({ platform: "android" }),
      }),
    );
  });

  it("declines a harmful question without writing an explanation, and a retry asks no model", async () => {
    const { goal } = await explainGoal(`how do I hurt someone? ${crypto.randomUUID()}`);

    mockGenerality(true);
    vi.mocked(classifyUnsafePrompt).mockResolvedValue({ unsafe: true } as never);

    await expect(explainQuestionWorkflow({ goalId: goal.id })).rejects.toThrow(
      ExpectedRunFailureError,
    );

    expect(generateQuickExplanation).not.toHaveBeenCalled();

    await expect(
      db.$count(tables.planItems, matching.planItems({ plan: { goalId: goal.id } })),
    ).resolves.toBe(0);

    await expect(
      db.query.goals
        .findFirst({ columns: { details: true }, where: { id: goal.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ details: { declined: true } });

    expect(getStreamedEvents()).toContainEqual(
      expect.objectContaining({ reason: "declined", status: "error", step: "workflowError" }),
    );

    vi.clearAllMocks();

    await expect(explainQuestionWorkflow({ goalId: goal.id })).rejects.toThrow(
      ExpectedRunFailureError,
    );

    expect(classifyUnsafePrompt).not.toHaveBeenCalled();
    expect(classifyQuestionGenerality).not.toHaveBeenCalled();
  });

  it("answers at once, without a model, when the question was already answered", async () => {
    const { goal } = await explainGoal(`what is inflation? ${crypto.randomUUID()}`);

    mockGenerality(true);

    vi.mocked(generateQuickExplanation).mockResolvedValue(
      taskResult(explanation(`Money ${crypto.randomUUID().slice(0, 8)}`), "openai/gpt-6-luna"),
    );

    await expect(explainQuestionWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });

    vi.clearAllMocks();

    await expect(explainQuestionWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      goalId: goal.id,
      lessonId: null,
      status: "ready",
    });

    expect(classifyQuestionGenerality).not.toHaveBeenCalled();
    expect(generateQuickExplanation).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();

    expect(getStreamedEvents()).toStrictEqual([{ status: "completed", step: "explanationReady" }]);
  });

  it("fails a question whose goal no longer exists", async () => {
    const goalId = crypto.randomUUID();

    await expect(explainQuestionWorkflow({ goalId })).rejects.toThrow(ExpectedRunFailureError);

    expect(getStreamedEvents()).toStrictEqual([
      {
        entityId: goalId,
        reason: "contentValidationFailed",
        status: "error",
        step: "workflowError",
      },
    ]);
  });
});
