import { randomUUID } from "node:crypto";
import { type LanguageConversation, prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import {
  examTaskCallFixture,
  speakingSittingFixture,
} from "../exams/mocks/_test-utils/speaking-sitting";
import { anotherLiveConversation } from "../language/conversations/_test-utils/live-call-fixture";
import { examSpeakingScenarioSchema } from "../language/conversations/conversation-contract";
import { claimLessonQuestionAnswer } from "./answer-lifecycle";
import { type LessonQuestionContextInput } from "./contract";
import { createLessonQuestion } from "./create-lesson-question";
import { getLessonQuestion } from "./get-lesson-question";
import { getLessonQuestionThread } from "./get-lesson-question-thread";

const CALL_CONTEXT = { kind: "call" } as const;

const ROLE_PLAY_FEEDBACK = {
  encouragement: "Você perguntou se o apartamento estava livre.",
  improve: { better: "Is it still available?", said: "It is available?", why: "Ordem." },
  kind: "call",
  missedGoals: [
    {
      better: "Can I see it on Saturday at ten?",
      label: "Book a viewing",
      said: "Can I see it Saturday?",
      why: "Você pediu para ver, mas não combinou um horário.",
    },
  ],
  pronunciation: [{ respelling: "a-VEI-la-bou", tip: "Acento no VEI.", word: "available" }],
  wentWell: ["Can I see it Saturday?"],
};

const IELTS_FEEDBACK = {
  criteria: (["fluencyCoherence", "lexicalResource", "grammar", "pronunciation"] as const).map(
    (criterion) => ({ bandHigh: 6.5, bandLow: 6, criterion, evidence: "e", tip: "t" }),
  ),
  exam: "ielts",
  focus: "grammar",
  kind: "speakingMock",
  overall: { bandHigh: 6.5, bandLow: 6 },
};

async function finishedCall({
  feedback = ROLE_PLAY_FEEDBACK,
  goalId = null,
  kind = "practice",
  userId,
}: {
  feedback?: object | null;
  goalId?: string | null;
  kind?: LanguageConversation["kind"];
  userId: string;
}) {
  const call = await anotherLiveConversation({ kind, userId });

  return prisma.languageConversation.update({
    data: {
      endedAt: new Date(),
      feedback: feedback ?? undefined,
      goalId,
      objectivesMet: ["Is it available?"],
      scenario: kind === "speakingMock" ? { ...RENTING_SCENARIO, exam: "ielts" } : undefined,
      spokenSeconds: 90,
      status: "completed",
    },
    where: { id: call.id },
  });
}

function ask({
  callId,
  context = CALL_CONTEXT,
  requestId = randomUUID(),
}: {
  callId: string;
  context?: LessonQuestionContextInput;
  requestId?: string;
}) {
  return createLessonQuestion({
    input: { context, question: "Why didn't I get every goal across?", requestId },
    target: { callId, kind: "call" },
  });
}

async function askedSnapshot(callId: string) {
  const created = await ask({ callId });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  const saved = await prisma.lessonQuestion.findUniqueOrThrow({
    where: { id: created.question.id },
  });

  return { questionId: created.question.id, snapshot: saved.contextSnapshot };
}

async function plannedGoal(userId: string, title: string) {
  const goal = await goalFixture({ title, userId });
  await planFixture({ goalId: goal.id, graph: { phases: [], skills: [] } });
  return goal;
}

describe("questions about a call", () => {
  it("sees a role-play's result as the learner does, with each missed goal's note, never its private notes", async () => {
    const user = await userFixture();
    const call = await finishedCall({ userId: user.id });
    mockSession(user.id);

    const { snapshot } = await askedSnapshot(call.id);

    expect(snapshot).toMatchObject({
      call: { kind: "practice", level: "A2", targetLanguage: "en", usedHelp: false },
      examTask: null,
      language: "pt",
      objectives: [
        { label: "Is it available?", met: true, note: null },
        {
          description: "Marcar uma visita",
          label: "Book a viewing",
          met: false,
          note: { better: "Can I see it on Saturday at ten?", said: "Can I see it Saturday?" },
        },
        { label: "Ask about the deposit", met: false, note: null },
      ],
      result: { passed: false, stars: { everyGoal: false, withoutHelp: true } },
      review: { kind: "call", wentWell: ["Can I see it Saturday?"] },
      scenario: { character: { name: "Linda" }, openingLine: RENTING_SCENARIO.openingLine },
      scope: { kind: "call" },
    });

    expect(JSON.stringify(snapshot)).not.toContain(RENTING_SCENARIO.characterBrief);
  });

  it("sees a speaking mock's and an exam task's estimates, never stars or a pass, and a call with no review", async () => {
    const user = await userFixture();

    const [mock, task, silent] = await Promise.all([
      finishedCall({ feedback: IELTS_FEEDBACK, kind: "speakingMock", userId: user.id }),
      examTaskCallFixture({ userId: user.id }),
      finishedCall({ feedback: null, userId: user.id }),
    ]);

    mockSession(user.id);

    const [mockAsked, taskAsked, silentAsked] = await Promise.all([
      askedSnapshot(mock.id),
      askedSnapshot(task.id),
      askedSnapshot(silent.id),
    ]);

    expect(mockAsked.snapshot).toMatchObject({
      result: null,
      review: {
        exam: "IELTS Speaking",
        focus: "Grammatical Range and Accuracy",
        kind: "speakingMock",
        overall: { high: 6.5, low: 6 },
        scale: { max: 9, min: 0 },
      },
    });

    expect(taskAsked.snapshot).toMatchObject({
      examTask: { exam: "DELE B2", level: "B2", task: { role: "examiner" } },
      result: null,
      review: {
        criteria: expect.arrayContaining([
          expect.objectContaining({ name: "Coherencia", standing: expect.any(String) }),
        ]),
        heard: true,
        kind: "examSpeaking",
      },
    });

    expect(silentAsked.snapshot).toMatchObject({ review: null, scope: { kind: "call" } });
  });

  it("sees what each of an exam card's photos shows, in the card's order", async () => {
    const user = await userFixture();
    const task = await examTaskCallFixture({ userId: user.id });
    const scenario = examSpeakingScenarioSchema.parse(task.scenario);

    const photos = [
      { alt: "Two chefs cooking in a busy kitchen", url: "https://example.com/chefs.jpg" },
      { alt: "Farmers harvesting wheat at sunset", url: "https://example.com/farm.jpg" },
    ];

    await prisma.languageConversation.update({
      data: {
        scenario: {
          ...scenario,
          examTask: { ...scenario.examTask, card: { ...scenario.examTask.card, photos } },
        },
      },
      where: { id: task.id },
    });

    mockSession(user.id);

    const { snapshot } = await askedSnapshot(task.id);

    expect(snapshot).toMatchObject({
      examTask: {
        card: {
          photos: ["Two chefs cooking in a busy kitchen", "Farmers harvesting wheat at sunset"],
        },
      },
    });
  });

  it("keeps each call its own conversation, its owner's alone, and one question for a repeated request", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);

    const [first, second, notYet] = await Promise.all([
      finishedCall({ userId: user.id }),
      finishedCall({ userId: user.id }),
      anotherLiveConversation({ userId: user.id }),
    ]);

    mockSession(user.id);
    const flush = runDeferredWork();
    const requestId = randomUUID();

    const [asked, replayed] = await Promise.all([
      ask({ callId: first.id, requestId }),
      ask({ callId: first.id, requestId }),
    ]);

    await flush();

    if (asked.status !== "created" || replayed.status !== "created") {
      throw new Error("Expected both requests to resolve the same question");
    }

    expect(replayed.question).toStrictEqual(asked.question);

    expect(trackServerEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        name: "Tutor Asked",
        properties: { call_id: first.id, call_kind: "practice", scope: "call" },
      }),
    );

    await expect(
      Promise.all([
        prisma.lessonQuestionThread.count({ where: { languageConversationId: first.id } }),
        prisma.lessonQuestion.count({ where: { thread: { languageConversationId: first.id } } }),
        prisma.usageRecord.count({ where: { kind: "tutorMessage", userId: user.id } }),
      ]),
    ).resolves.toStrictEqual([1, 1, 1]);

    await expect(
      getLessonQuestionThread({ target: { callId: first.id, kind: "call" } }),
    ).resolves.toMatchObject({ thread: { questions: [{ id: asked.question.id }] } });

    await expect(
      getLessonQuestionThread({ target: { callId: second.id, kind: "call" } }),
    ).resolves.toStrictEqual({ status: "ready", thread: null });

    await expect(
      Promise.all([
        ask({ callId: notYet.id }),
        ask({ callId: first.id, context: { kind: "mock" } }),
      ]),
    ).resolves.toMatchObject([{ status: "notFound" }, { status: "invalidContext" }]);

    mockSession(other.id);

    await expect(
      Promise.all([
        ask({ callId: first.id }),
        getLessonQuestionThread({ target: { callId: first.id, kind: "call" } }),
        getLessonQuestion({ questionId: asked.question.id }),
      ]),
    ).resolves.toStrictEqual([
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);
  });

  it("answers with the call's own goal's plan, never the active goal's, and alone once its goal is deleted", async () => {
    const user = await userFixture();

    const [own, active] = await Promise.all([
      plannedGoal(user.id, "Speak English at work"),
      plannedGoal(user.id, "Pass the ENEM"),
    ]);

    await learningProfileFixture({ activeGoalId: active.id, userId: user.id });
    const call = await finishedCall({ goalId: own.id, userId: user.id });
    mockSession(user.id);

    const { questionId, snapshot } = await askedSnapshot(call.id);

    expect(snapshot).toMatchObject({
      goal: { title: own.title },
      privateContent: true,
      scope: { kind: "plan" },
      screen: { scope: { kind: "call" } },
    });

    await expect(
      prisma.lessonQuestion.findUniqueOrThrow({ where: { id: questionId } }),
    ).resolves.toMatchObject({ goalId: own.id });

    await prisma.lessonQuestion.update({
      data: { answer: "Agree on a time.", status: "completed" },
      where: { id: questionId },
    });

    await prisma.goal.delete({ where: { id: own.id } });

    const alone = await askedSnapshot(call.id);

    expect(alone.snapshot).toMatchObject({ scope: { kind: "call" } });
  });

  it("keeps a checkpoint locked without Plus, and a question asked with Plus once it lapses", async () => {
    const user = await userFixture();
    const checkpoint = await finishedCall({ kind: "checkpoint", userId: user.id });
    mockSession(user.id);

    await expect(ask({ callId: checkpoint.id })).resolves.toStrictEqual({ status: "notFound" });

    const plus = await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    const { questionId } = await askedSnapshot(checkpoint.id);

    await prisma.subscription.update({ data: { status: "canceled" }, where: { id: plus.id } });

    await expect(
      Promise.all([
        getLessonQuestion({ questionId }),
        claimLessonQuestionAnswer({ questionId }),
        getLessonQuestionThread({ target: { callId: checkpoint.id, kind: "call" } }),
      ]),
    ).resolves.toMatchObject([
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);
  });

  it("keeps a running mock's task out until the sitting ends, and a standalone paper's task in", async () => {
    const user = await userFixture();
    const sectionId = randomUUID();

    const [task, standalone, sitting] = await Promise.all([
      examTaskCallFixture({ sectionId, userId: user.id }),
      examTaskCallFixture({ userId: user.id }),
      speakingSittingFixture({ sectionId, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(
      Promise.all([ask({ callId: task.id }), ask({ callId: standalone.id })]),
    ).resolves.toMatchObject([{ status: "notFound" }, { status: "created" }]);

    await prisma.mockExam.update({
      data: { finishedAt: new Date(), status: "finished" },
      where: { id: sitting.id },
    });

    await expect(ask({ callId: task.id })).resolves.toMatchObject({ status: "created" });
  });

  it("goes with the call when the call is deleted", async () => {
    const user = await userFixture();
    const call = await finishedCall({ userId: user.id });
    mockSession(user.id);

    await askedSnapshot(call.id);
    await prisma.languageConversation.delete({ where: { id: call.id } });

    await expect(prisma.lessonQuestionThread.count({ where: { userId: user.id } })).resolves.toBe(
      0,
    );
  });

  it("gives a Latin reader of a Serbian call the buddy's answer in Latin", async () => {
    const user = await userFixture();
    const call = await finishedCall({ userId: user.id });

    await prisma.$transaction([
      prisma.languageConversation.update({
        data: { targetLanguage: "sr" },
        where: { id: call.id },
      }),
      prisma.learnerLanguage.create({
        data: { language: "sr", readingScript: "Latn", userId: user.id },
      }),
    ]);

    mockSession(user.id);

    const { questionId } = await askedSnapshot(call.id);

    await prisma.lessonQuestion.update({
      data: { answer: "Рекао си „Да ли је слободан?“.", status: "completed" },
      where: { id: questionId },
    });

    await expect(getLessonQuestion({ questionId })).resolves.toMatchObject({
      question: { answer: "Rekao si „Da li je slobodan?“." },
      status: "ready",
    });
  });
});
