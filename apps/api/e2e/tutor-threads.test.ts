import { randomUUID } from "node:crypto";
import { type APIRequestContext, type APIResponse, request } from "@playwright/test";
import { mockConditionsSchema } from "@zoonk/core/exams/mocks/mock-contract";
import {
  type LessonScreenSuggestion,
  buddyConversationsSchema,
  lessonQuestionResourceSchema,
  lessonQuestionThreadResponseSchema,
} from "@zoonk/core/lesson-questions/contract";
import { pathSyllabusViewSchema } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import {
  goalFixture,
  planChangeFixture,
  planFixture,
  planItemFixture,
} from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  catalogCourseFixture,
  privateCourseFixture,
} from "@zoonk/testing/fixtures/library-courses";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { createdLessonQuestionResponseSchema } from "../src/lib/openapi/schemas/lesson-questions";
import { createBearerLearner, createGuest } from "./helpers/bearer";
import { MOCK_QUESTIONS, createExamGoal, startFullMock } from "./helpers/exams";

const SUGGESTION = "Explain it more simply";

function ask({
  api,
  context,
  path,
  question = "What will I be able to do after this?",
  suggestion,
}: {
  api: APIRequestContext;
  context: object;
  path: string;
  question?: string;
  suggestion?: LessonScreenSuggestion;
}) {
  return api.post(path, { data: { context, question, requestId: randomUUID(), suggestion } });
}

async function readCreated(response: APIResponse) {
  expect(response.status(), await response.text()).toBe(201);

  return createdLessonQuestionResponseSchema.parse(await response.json());
}

async function createPlannedGoal(userId: string) {
  const goal = await goalFixture({ timezone: "UTC", userId });

  const skill = await skillFixture({ name: "Scientific notation" });

  await planFixture({
    goalId: goal.id,
    items: [{ skillId: skill.id, titleSnapshot: "Scientific notation" }],
  });

  return goal;
}

async function createModulesGoal(userId: string) {
  const [goal, research, figma, interview, prototype] = await Promise.all([
    goalFixture({ title: "Become a UX designer", userId }),
    libraryChapterFixture({ title: "User interviews" }),
    libraryChapterFixture({ title: "Prototypes in Figma" }),
    skillFixture({ name: "Run a user interview" }),
    skillFixture({ name: "Prototype a flow" }),
  ]);

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Foundations" }],
      skills: [
        {
          area: "User research",
          lessons: 1,
          name: interview.name,
          phase: 0,
          skillId: interview.id,
        },
        { area: "Prototyping", lessons: 1, name: prototype.name, phase: 0, skillId: prototype.id },
      ],
    },
  });

  await Promise.all([
    planItemFixture({
      chapterId: research.id,
      planId: plan.id,
      position: 0,
      skillId: interview.id,
    }),
    planItemFixture({ chapterId: figma.id, planId: plan.id, position: 1, skillId: prototype.id }),
  ]);

  return goal;
}

function callQuestionsPath(conversationId: string) {
  return `/v1/language-conversations/${conversationId}/questions`;
}

function callFixture({ status, userId }: { status: "completed" | "ready"; userId: string }) {
  return prisma.languageConversation.create({
    data: {
      feedback:
        status === "completed"
          ? {
              encouragement: "You asked about the apartment.",
              improve: null,
              kind: "call",
              missedGoals: [
                {
                  better: "Can I see it on Saturday at ten?",
                  label: "Book a viewing",
                  said: "Can I see it on Saturday?",
                  why: "Você pediu para ver, mas não combinou um horário.",
                },
              ],
              pronunciation: [],
              wentWell: ["Is it still available?"],
            }
          : undefined,
      kind: "practice",
      language: "pt",
      level: "A2",
      minutes: 2,
      objectivesMet: status === "completed" ? ["Is it available?"] : [],
      scenario: RENTING_SCENARIO,
      status,
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId,
    },
  });
}

test.describe("Tutor threads beyond lessons", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("requires a session for every kind of thread", async () => {
    const anonymous = await request.newContext({ baseURL });
    const id = randomUUID();

    const paths = [
      `/v1/chapters/${id}/questions`,
      `/v1/goals/${id}/buddy/conversations/${id}/questions`,
      `/v1/goals/${id}/subjects/law/questions`,
      `/v1/items/${id}/questions`,
      `/v1/mocks/${id}/questions`,
      `/v1/language-conversations/${id}/questions`,
    ];

    const responses = await Promise.all([
      ...paths.flatMap((path) => [
        anonymous.get(path),
        ask({ api: anonymous, context: { kind: "chapter" }, path }),
      ]),
      anonymous.get(`/v1/goals/${id}/buddy/conversations`),
      anonymous.delete(`/v1/goals/${id}/buddy/conversations/${id}`),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual([
      ...paths.flatMap(() => [401, 401]),
      401,
      401,
    ]);

    await anonymous.dispose();
  });

  test("opens and retries separate Buddy conversations", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "buddy-conversations" }),
      createBearerLearner({ baseURL, prefix: "buddy-conversation-other" }),
    ]);

    const [goal, siblingGoal, otherGoal] = await Promise.all([
      createPlannedGoal(userId),
      goalFixture({ userId }),
      goalFixture({ userId: other.userId }),
    ]);

    const listPath = `/v1/goals/${goal.id}/buddy/conversations`;
    const firstId = randomUUID();
    const secondId = randomUUID();
    const firstPath = `${listPath}/${firstId}/questions`;
    const secondPath = `${listPath}/${secondId}/questions`;
    const requestId = randomUUID();
    const data = { context: { kind: "plan" }, question: "How do I study this?", requestId };

    const [emptyThread, emptyList] = await Promise.all([api.get(firstPath), api.get(listPath)]);

    expect(emptyThread.status()).toBe(200);
    await expect(emptyThread.json()).resolves.toBeNull();

    expect(buddyConversationsSchema.parse(await emptyList.json())).toStrictEqual({
      conversations: [],
      currentId: null,
      nextCursor: null,
    });

    await expect(prisma.lessonQuestionThread.count({ where: { goalId: goal.id } })).resolves.toBe(
      0,
    );

    const [first, retry, second] = await Promise.all([
      api.post(firstPath, { data }).then(readCreated),
      api.post(firstPath, { data }).then(readCreated),
      api
        .post(secondPath, { data: { ...data, question: "What should I review?" } })
        .then(readCreated),
    ]);

    expect(retry.id).toBe(first.id);
    expect(second.id).not.toBe(first.id);

    const [firstThread, secondThread, list] = await Promise.all([
      api.get(firstPath),
      api.get(secondPath),
      api.get(listPath),
    ]);

    expect(lessonQuestionThreadResponseSchema.parse(await firstThread.json())).toMatchObject({
      id: firstId,
      questions: [{ id: first.id }],
    });

    expect(lessonQuestionThreadResponseSchema.parse(await secondThread.json())).toMatchObject({
      id: secondId,
      questions: [{ id: second.id }],
    });

    expect(buddyConversationsSchema.parse(await list.json()).conversations).toHaveLength(2);

    const siblingPath = `/v1/goals/${siblingGoal.id}/buddy/conversations/${firstId}/questions`;
    const otherPath = `/v1/goals/${otherGoal.id}/buddy/conversations/${firstId}/questions`;

    const refused = await Promise.all([
      api.get(siblingPath),
      api.post(siblingPath, { data }),
      other.api.get(otherPath),
      other.api.post(otherPath, { data }),
      other.api.get(listPath),
      api.get(`${firstPath}?cursor=${second.id}`),
      api.post(firstPath, { data: { ...data, question: "Changed retry" } }),
    ]);

    expect(refused.map((response) => response.status())).toStrictEqual([
      404, 404, 404, 404, 404, 400, 409,
    ]);

    const conversation = `${listPath}/${firstId}`;

    const [notMine, pending] = await Promise.all([
      other.api.delete(conversation),
      api.delete(conversation),
    ]);

    await prisma.lessonQuestion.update({ data: { status: "failed" }, where: { id: first.id } });
    const deleted = await api.delete(conversation);

    expect(deleted.status()).toBe(204);
    expect(notMine.status()).toBe(404);
    expect(pending.status()).toBe(409);

    const [missing, replay, remaining] = await Promise.all([
      api.get(firstPath),
      api.post(firstPath, { data }),
      api.get(listPath),
    ]);

    expect(missing.status()).toBe(404);
    expect(replay.status()).toBe(404);

    expect(buddyConversationsSchema.parse(await remaining.json()).conversations).toMatchObject([
      { id: secondId },
    ]);

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("keeps a private thread about a chapter", async () => {
    const [{ api }, other, { chapters }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "tutor-chapter" }),
      createBearerLearner({ baseURL, prefix: "tutor-chapter-other" }),
      catalogCourseFixture({ lessonCounts: [2] }),
    ]);

    const chapterPath = `/v1/chapters/${chapters[0]?.id}/questions`;
    const theirs = await privateCourseFixture({ ownerId: other.userId });

    const [chapterQuestion, mismatched, hidden] = await Promise.all([
      ask({ api, context: { kind: "chapter" }, path: chapterPath }).then(readCreated),
      ask({ api, context: { kind: "lesson" }, path: chapterPath }),
      ask({
        api,
        context: { kind: "chapter" },
        path: `/v1/chapters/${theirs.chapters[0]?.id}/questions`,
      }),
    ]);

    expect(chapterQuestion).toMatchObject({ context: { kind: "chapter" }, status: "pending" });
    expect([mismatched.status(), hidden.status()]).toStrictEqual([422, 404]);

    const [thread, question, otherThread] = await Promise.all([
      api.get(chapterPath),
      api.get(`/v1/questions/${chapterQuestion.id}`),
      other.api.get(chapterPath),
    ]);

    expect(lessonQuestionThreadResponseSchema.parse(await thread.json())).toMatchObject({
      lessonId: null,
      questions: [{ id: chapterQuestion.id }],
    });

    expect(question.status()).toBe(200);
    await expect(otherThread.json()).resolves.toBeNull();

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("asks about the learner's own plan only", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "tutor-plan" }),
      createBearerLearner({ baseURL, prefix: "tutor-plan-other" }),
    ]);

    const goal = await createPlannedGoal(userId);
    const path = `/v1/goals/${goal.id}/buddy/conversations/${randomUUID()}/questions`;

    const [created, hidden] = await Promise.all([
      ask({ api, context: { kind: "plan" }, path, question: "Why am I studying this today?" }),
      ask({ api: other.api, context: { kind: "plan" }, path }),
    ]);

    const question = await readCreated(created);

    expect(question).toMatchObject({ context: { kind: "plan" } });
    expect(hidden.status()).toBe(404);

    const [thread, hiddenThread] = await Promise.all([api.get(path), other.api.get(path)]);

    expect(lessonQuestionThreadResponseSchema.parse(await thread.json())).toMatchObject({
      questions: [{ id: question.id, planChange: null }],
    });

    expect(hiddenThread.status()).toBe(404);

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

    const change = await planChangeFixture({
      kind: "edited",
      payload: {
        effect: { lessonsAdded: 0, lessonsRemoved: 0, topics: [] },
        operations: [{ amount: "more", kind: "setPractice", until: null }],
        previewBasis: {
          inputVersion: plan.inputVersion,
          planVersion: plan.version,
          studyDay: new Date().toISOString().slice(0, 10),
          timeZone: "UTC",
        },
        source: "planEdit",
      },
      planId: plan.id,
      reason: "More practice between lessons.",
      status: "proposed",
    });

    await prisma.lessonQuestion.update({
      data: { planChangeId: change.id },
      where: { id: question.id },
    });

    const [withChange, single] = await Promise.all([
      api.get(path),
      api.get(`/v1/questions/${question.id}`),
    ]);

    const proposal = {
      id: change.id,
      operations: [{ amount: "more", kind: "setPractice", until: null }],
      reason: null,
      status: "proposed",
    };

    expect(lessonQuestionThreadResponseSchema.parse(await withChange.json())).toMatchObject({
      questions: [{ id: question.id, planChange: proposal }],
    });

    expect(lessonQuestionResourceSchema.parse(await single.json())).toMatchObject({
      planChange: proposal,
    });

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("asks about a subject of the learner's own goal only", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "tutor-subject" }),
      createBearerLearner({ baseURL, prefix: "tutor-subject-other" }),
    ]);

    const goal = await createModulesGoal(userId);
    const syllabus = await api.get(`/v1/goals/${goal.id}/syllabus`);
    const { subjects } = pathSyllabusViewSchema.parse(await syllabus.json());

    expect(subjects.map((subject) => subject.key)).toStrictEqual(["user-research", "prototyping"]);

    const path = `/v1/goals/${goal.id}/subjects/user-research/questions`;

    const empty = await api.get(path);

    await expect(empty.json()).resolves.toBeNull();

    const [created, mismatched, unknown, hidden] = await Promise.all([
      ask({ api, context: { kind: "subject" }, path, question: "What's left to study here?" }),
      ask({ api, context: { kind: "plan" }, path }),
      ask({
        api,
        context: { kind: "subject" },
        path: `/v1/goals/${goal.id}/subjects/not-a-subject/questions`,
      }),
      ask({ api: other.api, context: { kind: "subject" }, path }),
    ]);

    const question = await readCreated(created);

    expect(question).toMatchObject({ context: { kind: "subject" }, status: "pending" });

    expect([mismatched.status(), unknown.status(), hidden.status()]).toStrictEqual([422, 404, 404]);

    const thread = await api.get(path);

    expect(lessonQuestionThreadResponseSchema.parse(await thread.json())).toMatchObject({
      questions: [{ id: question.id }],
    });

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("asks about a question of the item bank, never while it's on a mock being sat", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "tutor-item" });
    const { goal } = await createExamGoal(userId, 4 * MOCK_QUESTIONS);
    const { id: blockId } = await startFullMock(api, goal.id);
    const mockPath = `/v1/mocks/${blockId}`;

    const mock = await prisma.mockExam.findFirstOrThrow({ where: { id: blockId ?? "", userId } });
    const [itemId] = mockConditionsSchema.parse(mock.conditions).sections[0]?.itemIds ?? [];
    const path = `/v1/items/${itemId}/questions`;
    const context = { answered: false, kind: "item" };

    const [running, runningThread] = await Promise.all([
      ask({ api, context, path }),
      api.get(path),
    ]);

    expect([running.status(), runningThread.status()]).toStrictEqual([404, 404]);

    const submitted = await api.post(`${mockPath}/sections/0/submissions`, {
      data: { timeZone: "UTC" },
    });

    expect(submitted.status(), await submitted.text()).toBe(200);

    const [question, foreignBlock] = await Promise.all([
      ask({ api, context, path, question: "What is this question asking?" }).then(readCreated),
      ask({ api, context: { ...context, blockId: randomUUID() }, path }),
    ]);

    expect(question.context).toStrictEqual(context);
    expect(foreignBlock.status()).toBe(422);

    await api.dispose();
  });

  test("keeps private items owner-only and requires owned practice evidence without a block", async () => {
    const [owner, other, guest] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "private-item-owner" }),
      createBearerLearner({ baseURL, prefix: "private-item-other" }),
      createGuest(baseURL),
    ]);

    try {
      await Promise.all([createPlannedGoal(owner.userId), createPlannedGoal(other.userId)]);
      const skill = await skillFixture({ ownerId: owner.userId, visibility: "private" });
      const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });
      const path = `/v1/items/${item.id}/questions`;
      const context = { answered: false, kind: "item" };

      await Promise.all(
        [owner.userId, other.userId, guest.userId].map((userId) =>
          mistakeFixture({ itemId: item.id, skillId: skill.id, userId }),
        ),
      );

      await readCreated(await ask({ api: owner.api, context, path }));
      const ownerThread = await owner.api.get(path);

      expect(ownerThread.status()).toBe(200);

      const refused = await Promise.all(
        [other.api, guest.guestApi].flatMap((api) => [api.get(path), ask({ api, context, path })]),
      );

      expect(refused.map((response) => response.status())).toStrictEqual([404, 404, 404, 404]);

      const publicSkill = await skillFixture();
      const unseen = await itemFixture({ content: choiceItemContent(), skillId: publicSkill.id });
      const unseenPath = `/v1/items/${unseen.id}/questions`;

      await mistakeFixture({ itemId: unseen.id, skillId: publicSkill.id, userId: owner.userId });
      const missingEvidence = await ask({ api: other.api, context, path: unseenPath });

      expect(missingEvidence.status()).toBe(422);

      await mistakeFixture({ itemId: unseen.id, skillId: publicSkill.id, userId: other.userId });
      await readCreated(await ask({ api: other.api, context, path: unseenPath }));
    } finally {
      await Promise.all([owner.api.dispose(), other.api.dispose(), guest.guestApi.dispose()]);
    }
  });

  test("asks about a mock only once it's finished", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "tutor-mock" });
    const { goal } = await createExamGoal(userId, 4 * MOCK_QUESTIONS);
    const { id: blockId } = await startFullMock(api, goal.id);
    const mockPath = `/v1/mocks/${blockId}`;
    const path = `${mockPath}/questions`;

    const [running, runningThread] = await Promise.all([
      ask({ api, context: { kind: "mock" }, path }),
      api.get(path),
    ]);

    expect([running.status(), runningThread.status()]).toStrictEqual([404, 404]);

    const submitted = await api.post(`${mockPath}/sections/0/submissions`, {
      data: { timeZone: "UTC" },
    });

    expect(submitted.status(), await submitted.text()).toBe(200);

    const question = await readCreated(
      await ask({
        api,
        context: { kind: "mock" },
        path,
        question: "What should I practice first?",
      }),
    );

    expect(question.context).toStrictEqual({ kind: "mock" });

    const thread = await api.get(path);

    expect(lessonQuestionThreadResponseSchema.parse(await thread.json())).toMatchObject({
      questions: [{ id: question.id }],
    });

    await api.dispose();
  });

  test("asks about a finished call only, each call its own conversation", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "tutor-call" }),
      createBearerLearner({ baseURL, prefix: "tutor-call-other" }),
    ]);

    const [ready, first, second, othersCall] = await Promise.all([
      callFixture({ status: "ready", userId }),
      callFixture({ status: "completed", userId }),
      callFixture({ status: "completed", userId }),
      callFixture({ status: "completed", userId: other.userId }),
    ]);

    const refused = await Promise.all([
      ask({ api, context: { kind: "call" }, path: callQuestionsPath(ready.id) }),
      api.get(callQuestionsPath(ready.id)),
      ask({ api, context: { kind: "call" }, path: callQuestionsPath(othersCall.id) }),
      api.get(callQuestionsPath(othersCall.id)),
      ask({ api, context: { kind: "mock" }, path: callQuestionsPath(first.id) }),
    ]);

    expect(refused.map((response) => response.status())).toStrictEqual([404, 404, 404, 404, 422]);

    const question = await readCreated(
      await ask({
        api,
        context: { kind: "call" },
        path: callQuestionsPath(first.id),
        question: "Why didn't I get every goal across?",
      }),
    );

    expect(question.context).toStrictEqual({ kind: "call" });

    const [firstThread, secondThread] = await Promise.all([
      api.get(callQuestionsPath(first.id)),
      api.get(callQuestionsPath(second.id)),
    ]);

    expect(lessonQuestionThreadResponseSchema.parse(await firstThread.json())).toMatchObject({
      questions: [{ id: question.id }],
    });

    expect(lessonQuestionThreadResponseSchema.parse(await secondThread.json())).toBeNull();

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("answers a tutor's suggestion on a screen from its shared answer when it's asked, without a new generation", async () => {
    const [{ api, userId }, { lesson, steps }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "tutor-shared" }),
      playableLessonFixture({ steps: ["explanation", "check"] }),
    ]);

    const step = steps[0];

    if (!step) {
      throw new Error("Expected the lesson's first screen");
    }

    const shared = await prisma.tutorSharedAnswer.create({
      data: {
        answer: "A simpler take on this screen.",
        model: "openai/gpt-6-luna",
        promptVersion: "shared-prompt-version",
        question: SUGGESTION,
        runId: "shared-run",
        stepId: step.id,
        suggestion: "simpler",
      },
    });

    const question = await readCreated(
      await ask({
        api,
        context: { kind: "step", stepId: step.id, stepNumber: step.position + 1 },
        path: `/v1/lessons/${lesson.id}/questions`,
        question: SUGGESTION,
        suggestion: "simpler",
      }),
    );

    expect(question).toMatchObject({ answer: shared.answer, status: "completed" });

    const [stored, usage] = await Promise.all([
      prisma.lessonQuestion.findUniqueOrThrow({ where: { id: question.id } }),
      prisma.usageRecord.count({ where: { kind: "tutorMessage", userId } }),
    ]);

    expect(stored).toMatchObject({
      answer: shared.answer,
      promptVersion: shared.promptVersion,
      runId: shared.runId,
      sharedAnswerId: shared.id,
      status: "completed",
    });

    expect(usage).toBe(0);

    await expect(
      api.get(`/v1/questions/${question.id}`).then((response) => response.json()),
    ).resolves.toMatchObject({ answer: shared.answer, status: "completed" });

    await api.dispose();
  });
});
