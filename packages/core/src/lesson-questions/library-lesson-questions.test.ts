import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { publishLessonVersion } from "../_test-utils/publish-lesson-version";
import { claimUsage } from "../entitlements/claim-usage";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import {
  setupPlayableLesson,
  stepOfKind,
} from "../lesson-player/_test-utils/playable-lesson-setup";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { lessonStepAnswerSchema } from "../lesson-player/contract";
import { getPlayableLibraryLesson } from "../lesson-player/get-playable-library-lesson";
import { toMemoryFactView } from "../memory/_utils/memory-fact-view";
import { updateMemoryFromActivity } from "../memory/update-memory-from-activity";
import { parseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";
import {
  claimLessonQuestionAnswer,
  completeLessonQuestionAnswer,
  rememberLessonQuestionAnswer,
} from "./answer-lifecycle";
import { type LessonQuestionContextInput } from "./contract";
import { createLessonQuestion } from "./create-lesson-question";
import type * as ClaimUsage from "../entitlements/claim-usage";

const ANSWER_RUN = {
  generatedAt: "2026-09-27T12:00:00.000Z",
  promptVersion: "lesson-question-test",
  runId: "run-lesson-question-test",
};

vi.mock("../memory/update-memory-from-activity", () => ({ updateMemoryFromActivity: vi.fn() }));

vi.mock("../entitlements/claim-usage", async (importOriginal) => {
  const actual = await importOriginal<typeof ClaimUsage>();
  return { ...actual, claimUsage: vi.fn(actual.claimUsage) };
});

const MODEL = "openai/gpt-6-luna";

async function ask({
  context,
  lessonId,
  question = "Why a cloud?",
}: {
  context: LessonQuestionContextInput;
  lessonId: string;
  question?: string;
}) {
  const created = await createLessonQuestion({
    input: { context, question, requestId: randomUUID() },
    target: { kind: "lesson", lessonId },
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  return created.question;
}

function answerWith({ answer, questionId }: { answer: string; questionId: string }) {
  return db
    .update(tables.lessonQuestions)
    .set({ answer, status: "completed" })
    .where(eq(tables.lessonQuestions.id, questionId))
    .returning()
    .then(foundRow);
}

async function askAnswered({ answer, ...asked }: Parameters<typeof ask>[0] & { answer: string }) {
  const question = await ask(asked);
  await answerWith({ answer, questionId: question.id });
  return question;
}

async function storedSnapshot(questionId: string) {
  const stored = foundRow(await db.query.lessonQuestions.findFirst({ where: { id: questionId } }));
  return parseLessonQuestionContextSnapshot(stored.contextSnapshot);
}

async function claimedHistory(questionId: string) {
  const claimed = await claimLessonQuestionAnswer({ questionId });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a claimed answer, received ${claimed.status}`);
  }

  return claimed.claim.priorTurns;
}

describe("questions about a Library lesson", () => {
  beforeEach(() => {
    vi.mocked(updateMemoryFromActivity).mockResolvedValue([]);
  });

  it("keeps the table key private until this learner checks, then explains the marked cells", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({
      steps: [{ content: activityContentFixtures.fillTable, kind: "activity" }],
    });

    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    const stepId = stepOfKind(steps, "activity").id;
    const screen = { stepId, stepNumber: 1 };

    const answer = {
      answer: { kind: "assignment", pairs: { r1c0: "p5", r1c1: "p2", r2c0: "p1", r2c1: "p0" } },
      kind: "activity",
    } as const;

    const context = { ...screen, answer, kind: "answer" } as const;

    const before = await askAnswered({
      answer: "Read across the row.",
      context: { ...screen, kind: "step" },
      lessonId: lesson.id,
    });

    await expect(storedSnapshot(before.id)).resolves.toMatchObject({
      step: { content: { fields: { grid: expect.any(Array) } } },
    });

    await expect(
      createLessonQuestion({
        input: { context, question: "Why?", requestId: randomUUID() },
        target: { kind: "lesson", lessonId: lesson.id },
      }),
    ).resolves.toMatchObject({ status: "invalidContext" });

    await expect(
      checkLessonStep({
        input: {
          answer,
          attemptId: randomUUID(),
          durationMs: 8000,
          runId: run.id,
          timeZone: "UTC",
        },
        stepId,
      }),
    ).resolves.toMatchObject({ status: "checked" });

    const checked = await askAnswered({
      answer: "Check the second column.",
      context: { ...screen, kind: "step" },
      lessonId: lesson.id,
    });

    await expect(storedSnapshot(checked.id)).resolves.toMatchObject({
      step: { content: { fields: activityContentFixtures.fillTable.fields } },
    });

    const after = await ask({ context, lessonId: lesson.id });

    await expect(storedSnapshot(after.id)).resolves.toMatchObject({
      answer: { feedback: expect.stringContaining("11 → R$ 23"), isCorrect: false },
      step: { content: { fields: activityContentFixtures.fillTable.fields } },
    });

    const other = await userFixture();
    mockSession(other.id);

    await lessonRunFixture({ lessonId: lesson.id, startedAt: run.startedAt, userId: other.id });

    const unchecked = await ask({ context: { ...screen, kind: "step" }, lessonId: lesson.id });

    await expect(storedSnapshot(unchecked.id)).resolves.toMatchObject({
      step: { content: { fields: { grid: expect.any(Array) } } },
    });
  });

  it.each([
    {
      content: engineModeFixtures.formulaModel.repotting,
      key: { check: { inputs: expect.any(Array) } },
      submitted: {
        inputs: [
          { name: "base", value: 2 },
          { name: "cover", value: 2 },
        ],
        kind: "inputs",
      },
    },
    {
      content: activityContentFixtures.categorize,
      key: { fields: activityContentFixtures.categorize.fields },
      submitted: { kind: "assignment", pairs: { i1: "physical", i2: "physical", i3: "chemical" } },
    },
    {
      content: activityContentFixtures.scene,
      key: {
        fields: {
          rounds: expect.arrayContaining([
            expect.objectContaining({
              variants: [expect.objectContaining({ rows: expect.any(Array) })],
            }),
          ]),
        },
      },
      submitted: {
        frames: ["0", "1"].map((positions, round) => ({
          marked: [1],
          none: false,
          positions,
          rejected: [],
          round,
        })),
        kind: "scene",
      },
    },
  ] as const)(
    "shows the tutor a checked $content.template with its private key",
    async ({ content, submitted, key }) => {
      const { lesson, steps, user } = await setupPlayableLesson({
        steps: [{ content, kind: "activity" }],
      });

      const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
      const stepId = stepOfKind(steps, "activity").id;
      const answer = lessonStepAnswerSchema.parse({ answer: submitted, kind: "activity" });

      await expect(
        checkLessonStep({
          input: {
            answer,
            attemptId: randomUUID(),
            durationMs: 8000,
            runId: run.id,
            timeZone: "UTC",
          },
          stepId,
        }),
      ).resolves.toMatchObject({ status: "checked" });

      const question = await ask({
        context: { answer, kind: "answer", stepId, stepNumber: 1 },
        lessonId: lesson.id,
      });

      await expect(storedSnapshot(question.id)).resolves.toMatchObject({
        answer: { correctAnswer: expect.any(String), isCorrect: false },
        step: { content: key },
      });
    },
  );

  it("shows the tutor a check's options in the order the learner's sitting shows them", async () => {
    const { lesson, steps } = await setupPlayableLesson();
    const check = stepOfKind(steps, "check");

    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const playedSteps = played?.status === "ready" ? played.lesson.steps : [];
    const playedCheck = playedSteps.find((step) => step.id === check.id);

    const shown =
      playedCheck?.kind === "check" ? playedCheck.content.options.map(({ id }) => id) : [];

    const question = await ask({
      context: { kind: "step", stepId: check.id, stepNumber: 3 },
      lessonId: lesson.id,
    });

    const stored = foundRow(
      await db.query.lessonQuestions.findFirst({ where: { id: question.id } }),
    );

    expect(shown).not.toStrictEqual(playableStepContent.check.options.map(({ id }) => id));

    expect(stored.contextSnapshot).toMatchObject({
      step: { content: { options: shown.map((id) => ({ id })) } },
    });
  });

  it("grades a check answer again on the server for the tutor", async () => {
    const { lesson, steps } = await setupPlayableLesson();
    const check = stepOfKind(steps, "check");

    const question = await ask({
      context: {
        answer: { kind: "check", optionId: "size" },
        kind: "answer",
        stepId: check.id,
        stepNumber: 3,
      },
      lessonId: lesson.id,
    });

    const stored = foundRow(
      await db.query.lessonQuestions.findFirst({ where: { id: question.id } }),
    );

    expect(parseLessonQuestionContextSnapshot(stored.contextSnapshot)).toMatchObject({
      answer: {
        correctAnswer: "Where the electron is most likely to be found",
        feedback: "The cloud is far bigger than the electron. It maps chances, not size.",
        isCorrect: false,
        selectedAnswer: "The electron's size",
      },
      step: { answerable: true, kind: "check" },
    });
  });

  it("gives the tutor the article of the law the lesson was written from, so it doesn't answer from memory", async () => {
    const { lesson, steps } = await setupPlayableLesson();
    const check = stepOfKind(steps, "check");

    const law = await sourceFixture({
      extractedText: [
        "Article 1. This law governs federal agencies and their budgets.",
        "Article 20. The public servant starts a probationary period of 36 months.",
        "Article 41. Salary tables are published every year by the ministry.",
      ].join("\n"),
      structure: { images: 0, pages: null, topic: "regulation" },
      title: "Law 8,112 of 1990",
    });

    await db
      .insert(tables.lessonSources)
      .values({ articles: ["Article 20"], lessonId: lesson.id, sourceId: law.id });

    const question = await ask({
      context: { kind: "step", stepId: check.id, stepNumber: 3 },
      lessonId: lesson.id,
    });

    await expect(storedSnapshot(question.id)).resolves.toMatchObject({
      sources: [
        {
          text: "Article 20. The public servant starts a probationary period of 36 months.",
          title: "Law 8,112 of 1990, Article 20",
        },
      ],
    });
  });

  it("leaves what the tutor said about an earlier answer out of a hint's history until it's checked again", async () => {
    const { lesson, steps } = await setupPlayableLesson();
    const check = stepOfKind(steps, "check");
    const onScreen = { kind: "step", stepId: check.id, stepNumber: 3 } as const;

    const answered = (optionId: string) =>
      ({
        answer: { kind: "check", optionId },
        kind: "answer",
        stepId: check.id,
        stepNumber: 3,
      }) as const;

    await askAnswered({
      answer: "Think about what the cloud maps.",
      context: onScreen,
      lessonId: lesson.id,
      question: "Any hint?",
    });

    await askAnswered({
      answer: "The right answer is where the electron is most likely to be found.",
      context: answered("size"),
      lessonId: lesson.id,
      question: "Why isn't it the size?",
    });

    const hint = await ask({ context: onScreen, lessonId: lesson.id, question: "Another hint?" });

    await expect(claimedHistory(hint.id)).resolves.toStrictEqual([
      { answer: "Think about what the cloud maps.", question: "Any hint?" },
    ]);

    await answerWith({ answer: "Where would you most often find it?", questionId: hint.id });

    const afterRetry = await ask({
      context: answered("likely"),
      lessonId: lesson.id,
      question: "So it's about chances?",
    });

    await expect(claimedHistory(afterRetry.id)).resolves.toStrictEqual([
      { answer: "Think about what the cloud maps.", question: "Any hint?" },
      {
        answer: "The right answer is where the electron is most likely to be found.",
        question: "Why isn't it the size?",
      },
      { answer: "Where would you most often find it?", question: "Another hint?" },
    ]);
  });

  it("keeps a typed answer's lesson verdict when the notebook answered it since", async () => {
    const { lesson, steps, user } = await setupPlayableLesson();
    const typed = stepOfKind(steps, "typedAnswer");

    await attemptFixture({ isCorrect: false, stepId: typed.id, userId: user.id });

    await attemptFixture({
      answer: { practiceMistakeId: randomUUID() },
      answeredAt: new Date(Date.now() + 1000),
      isCorrect: true,
      stepId: typed.id,
      userId: user.id,
    });

    const question = await ask({
      context: {
        answer: { kind: "typedAnswer", text: "It spins around" },
        kind: "answer",
        stepId: typed.id,
        stepNumber: 4,
      },
      lessonId: lesson.id,
    });

    const stored = foundRow(
      await db.query.lessonQuestions.findFirst({ where: { id: question.id } }),
    );

    expect(parseLessonQuestionContextSnapshot(stored.contextSnapshot)).toMatchObject({
      answer: { isCorrect: false, selectedAnswer: "It spins around" },
    });
  });

  it("gives a screen's question the lesson's teaching screens, without another question's or guess's answer", async () => {
    const { lesson, steps } = await setupPlayableLesson({
      steps: [
        { content: { text: "Why doesn't the electron fall in?", variant: "text" }, kind: "hook" },
        "explanation",
        "hook",
        "workedExample",
        "check",
        "summary",
      ],
    });

    const guess = steps[2];
    const check = stepOfKind(steps, "check");

    if (!guess) {
      throw new Error("Expected the guess");
    }

    const onCheck = await askAnswered({
      answer: "Think about what the cloud maps.",
      context: { kind: "step", stepId: check.id, stepNumber: 9 },
      lessonId: lesson.id,
    });

    const onGuess = await askAnswered({
      answer: "What would you expect?",
      context: { kind: "step", stepId: guess.id, stepNumber: 3 },
      lessonId: lesson.id,
    });

    const answered = await ask({
      context: {
        answer: { kind: "check", optionId: "size" },
        kind: "answer",
        stepId: check.id,
        stepNumber: 9,
      },
      lessonId: lesson.id,
    });

    const [checkSnapshot, guessSnapshot, answerSnapshot] = await Promise.all([
      storedSnapshot(onCheck.id),
      storedSnapshot(onGuess.id),
      storedSnapshot(answered.id),
    ]);

    const listed = (snapshot: typeof checkSnapshot) =>
      "lessonSteps" in snapshot
        ? snapshot.lessonSteps.map((step) => [step.kind, step.stepNumber])
        : null;

    const aroundCheck = [
      ["hook", 1],
      ["explanation", 2],
      ["workedExample", 4],
      ["check", 5],
      ["summary", 6],
    ];

    expect(listed(checkSnapshot)).toStrictEqual(aroundCheck);
    expect(listed(answerSnapshot)).toStrictEqual(aroundCheck);

    expect(listed(guessSnapshot)).toStrictEqual([
      ["hook", 1],
      ["explanation", 2],
      ["hook", 3],
      ["workedExample", 4],
      ["summary", 6],
    ]);

    expect(checkSnapshot).toMatchObject({ step: { kind: "check", stepNumber: 5 } });
    expect(answerSnapshot).toMatchObject({ answer: { isCorrect: false }, step: { kind: "check" } });

    expect(guessSnapshot).toMatchObject({
      step: { content: { variant: "guess" }, kind: "hook", stepNumber: 3 },
    });
  });

  it("reads a screen's teaching screens from the version the learner opened", async () => {
    const { lesson, steps } = await setupPlayableLesson({ steps: ["explanation", "check"] });
    const check = stepOfKind(steps, "check");

    await publishLessonVersion({
      language: lesson.language,
      lessonId: lesson.id,
      replaces: 1,
      screens: steps.map((step) => ({
        content:
          step.kind === "explanation"
            ? { text: "A rewritten explanation.", title: "Rewritten" }
            : (step.content as object),
        kind: step.kind,
        mathItem: null,
        provenance: {
          generatedAt: new Date(),
          model: "fix",
          promptVersion: "fix",
          runId: "fix",
          sources: [],
        },
        skillId: step.skillId,
      })),
      summary: { ideas: [{ text: "A fixed idea." }], shape: "hub" },
    });

    const question = await ask({
      context: { kind: "step", stepId: check.id, stepNumber: 2 },
      lessonId: lesson.id,
    });

    await expect(storedSnapshot(question.id)).resolves.toMatchObject({
      lessonSteps: [{ content: stepOfKind(steps, "explanation").content }, { kind: "check" }],
    });
  });

  it("refuses steps of another lesson, answers that don't fit and hidden lessons", async () => {
    const { lesson, steps } = await setupPlayableLesson();
    const other = await playableLessonFixture();
    const owner = await userFixture();

    const hidden = await playableLessonFixture({
      lesson: { ownerId: owner.id, visibility: "private" },
    });

    const create = (context: LessonQuestionContextInput, lessonId = lesson.id) =>
      createLessonQuestion({
        input: { context, question: "Why?", requestId: randomUUID() },
        target: { kind: "lesson", lessonId },
      });

    await expect(
      create({ kind: "step", stepId: stepOfKind(other.steps, "check").id, stepNumber: 1 }),
    ).resolves.toStrictEqual({ status: "invalidContext" });

    await expect(
      create({
        answer: { kind: "check", optionId: "missing" },
        kind: "answer",
        stepId: stepOfKind(steps, "check").id,
        stepNumber: 1,
      }),
    ).resolves.toStrictEqual({ status: "invalidContext" });

    await expect(create({ kind: "lesson" }, hidden.lesson.id)).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("asks a guest to sign up and a free learner to wait once their allowance is used, saving nothing", async () => {
    freezeClock();

    const guest = await setupPlayableLesson({ guest: true });
    const step = stepOfKind(guest.steps, "explanation");

    await expect(
      createLessonQuestion({
        input: {
          context: { kind: "step", stepId: step.id, stepNumber: 1 },
          question: "Why a cloud?",
          requestId: randomUUID(),
        },
        target: { kind: "lesson", lessonId: guest.lesson.id },
      }),
    ).resolves.toMatchObject({
      decision: { limit: { resource: "tutorMessage", tier: "guest" }, status: "limitReached" },
      status: "usageRefused",
    });

    const learner = await setupPlayableLesson();
    await usageRecordsFixture({ count: 10, kind: "tutorMessage", userId: learner.user.id });

    await expect(
      createLessonQuestion({
        input: { context: { kind: "lesson" }, question: "Why a cloud?", requestId: randomUUID() },
        target: { kind: "lesson", lessonId: learner.lesson.id },
      }),
    ).resolves.toMatchObject({
      decision: { limit: { period: "day", resource: "tutorMessage" }, status: "limitReached" },
      status: "usageRefused",
    });

    const userIds = [guest.user.id, learner.user.id];

    await expect(
      Promise.all([
        db.$count(
          tables.lessonQuestions,
          matching.lessonQuestions({ thread: { userId: { in: [...userIds] } } }),
        ),
        db.$count(
          tables.lessonQuestionThreads,
          matching.lessonQuestionThreads({ userId: { in: [...userIds] } }),
        ),
        db.$count(
          tables.usageRecords,
          matching.usageRecords({ kind: "tutorMessage", userId: guest.user.id }),
        ),
      ]),
    ).resolves.toStrictEqual([0, 0, 0]);
  });

  it("counts an asked question once, when it's asked, so its answer replays the claim", async () => {
    const { lesson, user } = await setupPlayableLesson();
    const question = await ask({ context: { kind: "lesson" }, lessonId: lesson.id });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "tutorMessage", userId: user.id } }),
    ).resolves.toMatchObject([{ targetId: question.id }]);

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "tutorMessage", userId: user.id } }),
    ).resolves.toMatchObject([{ targetId: question.id }]);
  });

  it("admits only one of two questions asked at once with one message left", async () => {
    freezeClock();

    const { lesson, steps, user } = await setupPlayableLesson();
    await usageRecordsFixture({ count: 9, kind: "tutorMessage", userId: user.id });

    const outcomes = await Promise.all(
      [stepOfKind(steps, "explanation"), stepOfKind(steps, "check")].map((step) =>
        createLessonQuestion({
          input: {
            context: { kind: "step", stepId: step.id, stepNumber: 1 },
            question: "Why a cloud?",
            requestId: randomUUID(),
          },
          target: { kind: "lesson", lessonId: lesson.id },
        }),
      ),
    );

    expect(outcomes.map((outcome) => outcome.status).toSorted()).toStrictEqual([
      "created",
      "usageRefused",
    ]);

    await expect(
      db.$count(tables.lessonQuestions, matching.lessonQuestions({ thread: { userId: user.id } })),
    ).resolves.toBe(1);
  });

  it("answers a question asked before the limit filled, even once the day's allowance is used", async () => {
    freezeClock();

    const { lesson, user } = await setupPlayableLesson();
    await usageRecordsFixture({ count: 9, kind: "tutorMessage", userId: user.id });

    const question = await ask({ context: { kind: "lesson" }, lessonId: lesson.id });

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("releases the claimed answer when the allowance check fails, so a retry can claim it", async () => {
    const { lesson } = await setupPlayableLesson();
    const question = await ask({ context: { kind: "lesson" }, lessonId: lesson.id });
    const outage = new Error("Database unavailable");
    vi.mocked(claimUsage).mockRejectedValueOnce(outage);

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).rejects.toBe(outage);

    await expect(
      db.query.lessonQuestions.findFirst({ where: { id: question.id } }).then(foundRow),
    ).resolves.toMatchObject({ generationRevision: 1, status: "failed" });

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toMatchObject({
      claim: { revision: 2 },
      status: "ready",
    });
  });

  it("saves the answer first, then updates memory from the exchange for the notice", async () => {
    const { lesson, user } = await setupPlayableLesson();

    const question = await ask({
      context: { kind: "lesson" },
      lessonId: lesson.id,
      question: "I need this for my nursing exam, where does it show up?",
    });

    const claimed = await claimLessonQuestionAnswer({ questionId: question.id });

    const revision = claimed.status === "ready" ? claimed.claim.revision : 0;

    const fact = toMemoryFactView(
      await memoryFactFixture({ statement: "Preparing for a nursing exam", userId: user.id }),
    );

    const change = { action: "added" as const, fact, previous: null };
    vi.mocked(updateMemoryFromActivity).mockResolvedValue([change]);

    await expect(rememberLessonQuestionAnswer({ questionId: question.id })).resolves.toStrictEqual(
      [],
    );

    await expect(
      completeLessonQuestionAnswer({
        ...ANSWER_RUN,
        answer: "It shows up in pharmacology.",
        finishReason: "stop",
        model: MODEL,
        provider: "openai",
        questionId: question.id,
        revision,
      }),
    ).resolves.toStrictEqual({ status: "updated" });

    expect(updateMemoryFromActivity).not.toHaveBeenCalled();

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(rememberLessonQuestionAnswer({ questionId: question.id })).resolves.toStrictEqual(
      [],
    );

    mockSession(user.id);

    await expect(rememberLessonQuestionAnswer({ questionId: question.id })).resolves.toStrictEqual([
      change,
    ]);

    expect(updateMemoryFromActivity).toHaveBeenCalledExactlyOnceWith({
      source: {
        id: question.id,
        kind: "chat",
        language: lesson.language,
        messages: [
          { role: "learner", text: "I need this for my nursing exam, where does it show up?" },
          { role: "tutor", text: "It shows up in pharmacology." },
        ],
      },
      userId: user.id,
    });
  });
});
