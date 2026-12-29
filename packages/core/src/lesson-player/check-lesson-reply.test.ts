import { randomUUID } from "node:crypto";
import { gradeReply } from "@zoonk/ai/tasks/grading/grade-reply";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { recordAnswerOnce } from "../learner/_utils/answer-once";
import { getAnswerContext } from "../lesson-questions/_utils/library-answer-context";
import { recordPracticeAnswerFeedback } from "../mistakes/_utils/practice-feedback";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { lessonRunFixture } from "./_test-utils/lesson-run-fixture";
import { stepOfKind } from "./_test-utils/playable-lesson-setup";
import { replyGrade } from "./_test-utils/reply-grade";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { getLessonVisit } from "./get-lesson-progress";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";

vi.mock("../learner/_utils/answer-once", { spy: true });
vi.mock("../mistakes/_utils/practice-feedback", { spy: true });

const MODEL_REPLY = "How much is the rent?";
const UNLISTED = ["How", "much", "is", "rent?"];
const OTHER_TILES = ["many", "much", "is", "rent?"];

/** A lesson of one conversation turn whose bank holds "How much is the rent?" and "are", "many". */
async function setupReplyRun() {
  const [user, { lesson, steps }] = await Promise.all([userFixture(), languageLessonFixture()]);
  const stepId = stepOfKind(steps, "reading").id;

  await db.delete(tables.steps).where(matching.steps({ id: { ne: stepId }, lessonId: lesson.id }));

  await db
    .update(tables.steps)
    .set({
      content: {
        cue: "Pergunte quanto é o aluguel.",
        partner: "Landlord",
        thread: [{ speaker: "them", text: "What would you like to know?" }],
      },
      kind: "reply",
    })
    .where(eq(tables.steps.id, stepId));

  const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
  mockSession(user.id);
  return { lesson, run, stepId, user };
}

function sendReply({
  arrangedWords,
  attemptId,
  runId,
  stepId,
}: {
  arrangedWords: string[];
  attemptId?: string;
  runId: string;
  stepId: string;
}) {
  return checkLessonStep({
    input: {
      answer: { arrangedWords, kind: "reply" },
      attemptId,
      durationMs: 6000,
      runId,
      timeZone: "UTC",
    },
    stepId,
  });
}

async function setupOwedLine(line?: Parameters<typeof languageLessonFixture>[0]) {
  const [user, { lesson, sentence, steps }] = await Promise.all([
    userFixture(),
    languageLessonFixture(line),
  ]);

  await db
    .update(tables.lessonSentences)
    .set({ ordersOwedAt: new Date() })
    .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

  const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
  mockSession(user.id);

  const build = (arrangedWords: string[], kind: "listening" | "reading" = "reading") =>
    checkLessonStep({
      input: { answer: { arrangedWords, kind }, durationMs: 6000, runId: run.id, timeZone: "UTC" },
      stepId: stepOfKind(steps, kind).id,
    });

  const tutorReads = async (arrangedWords: string[]) => {
    const playable = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const all = playable?.status === "ready" ? playable.lesson.steps : [];
    const step = all.find((item) => item.kind === "reading");
    assert(step);

    return getAnswerContext({
      answer: { arrangedWords, kind: "reading" },
      language: "pt",
      step,
      targetLanguage: "en",
      userId: user.id,
    });
  };

  return { build, tutorReads };
}

describe("checking a line built before its other right orders are written", () => {
  it.each([true, false])(
    "is right or wrong as the judge says, to the tutor too (%s)",
    async (isCorrect) => {
      const { build, tutorReads } = await setupOwedLine();
      vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(isCorrect));

      await expect(build(UNLISTED)).resolves.toMatchObject({
        result: { checked: true, correctAnswer: MODEL_REPLY, isCorrect, savedMistake: !isCorrect },
      });

      await expect(tutorReads(UNLISTED)).resolves.toMatchObject({ isCorrect });
    },
  );

  it("is never wrong when nobody could judge it, to the tutor either", async () => {
    const { build, tutorReads } = await setupOwedLine();
    vi.mocked(gradeReply).mockRejectedValueOnce(new Error("The model didn't answer"));

    await expect(build(UNLISTED)).resolves.toMatchObject({
      result: { checked: false, savedMistake: false },
    });

    await expect(tutorReads(UNLISTED)).resolves.toMatchObject({ isCorrect: null });
  });

  it("reaches the judge with its tiles' own spaces when the line heard has none", async () => {
    const { build } = await setupOwedLine({
      language: "en",
      sentenceText: "你好，安娜",
      sentenceTranslation: "Hello, Anna",
    });

    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(true));

    await expect(build(["Anna", "Hello,"], "listening")).resolves.toMatchObject({
      result: { isCorrect: true },
    });

    expect(vi.mocked(gradeReply).mock.lastCall?.[0].reply.split(" ")).toHaveLength(2);
  });
});

describe("checking a conversation reply no listed answer matches", () => {
  it("accepts a right one the judge reads as the screen showed it, and keeps the model reply beside it after a reload and the verdict for the tutor", async () => {
    const { lesson, run, stepId, user } = await setupReplyRun();
    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(true));
    const attemptId = randomUUID();

    const outcome = await sendReply({ arrangedWords: UNLISTED, attemptId, runId: run.id, stepId });

    expect(outcome).toMatchObject({
      result: { checked: true, correctAnswer: MODEL_REPLY, isCorrect: true, savedMistake: false },
      status: "checked",
    });

    expect(gradeReply).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        conversation: [{ speaker: "partner", text: "What would you like to know?" }],
        cue: "Pergunte quanto é o aluguel.",
        exampleReply: MODEL_REPLY,
        learnerLanguage: "pt",
        partner: "Landlord",
        reply: "how much is rent",
        targetLanguage: "en",
      }),
    );

    await expect(
      db.query.attempts.findFirst({ where: { stepId, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: true });

    await expect(
      sendReply({ arrangedWords: UNLISTED, attemptId, runId: run.id, stepId }),
    ).resolves.toMatchObject({ result: { correctAnswer: MODEL_REPLY, isCorrect: true } });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      resume: [{ isCorrect: true, result: { correctAnswer: MODEL_REPLY, isCorrect: true } }],
    });

    const playable = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const step = playable?.status === "ready" ? playable.lesson.steps[0] : undefined;
    assert(step);

    const tutorReads = (arrangedWords: string[]) =>
      getAnswerContext({
        answer: { arrangedWords, kind: "reply" },
        language: "pt",
        step,
        targetLanguage: "en",
        userId: user.id,
      });

    await expect(tutorReads(UNLISTED)).resolves.toMatchObject({ isCorrect: true });
    await expect(tutorReads(OTHER_TILES)).resolves.toMatchObject({ isCorrect: null });

    expect(gradeReply).toHaveBeenCalledOnce();
  });

  it("judges an answer sent twice at once one time, and replays that verdict", async () => {
    const { run, stepId, user } = await setupReplyRun();
    const asked = Promise.withResolvers<null>();
    const judged = Promise.withResolvers<ReturnType<typeof replyGrade>>();

    vi.mocked(gradeReply).mockImplementationOnce(() => {
      asked.resolve(null);
      return judged.promise;
    });

    const attemptId = randomUUID();
    const send = () => sendReply({ arrangedWords: UNLISTED, attemptId, runId: run.id, stepId });

    const first = send();
    await asked.promise;

    await expect(send()).resolves.toStrictEqual({ status: "retryable" });

    judged.resolve(replyGrade(true));

    await expect(first).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });
    await expect(send()).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

    const [grades, attempts] = await Promise.all([
      db.$count(tables.modelGrades, matching.modelGrades({ questionId: stepId, userId: user.id })),
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ]);

    expect([grades, attempts]).toStrictEqual([1, 1]);
    expect(gradeReply).toHaveBeenCalledOnce();
  });

  it("replays a verdict whose save failed for the reply it judged, without asking again", async () => {
    const { run, stepId, user } = await setupReplyRun();
    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(true));
    vi.mocked(recordAnswerOnce).mockRejectedValueOnce(new Error("The save failed"));
    const attemptId = randomUUID();

    await expect(
      sendReply({ arrangedWords: UNLISTED, attemptId, runId: run.id, stepId }),
    ).rejects.toThrow("The save failed");

    await expect(
      sendReply({ arrangedWords: OTHER_TILES, attemptId, runId: run.id, stepId }),
    ).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

    await expect(
      db.query.attempts.findFirst({ where: { stepId, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ answer: { arrangedWords: UNLISTED }, isCorrect: true });

    expect(gradeReply).toHaveBeenCalledOnce();
  });

  it("lets both tries of a turn reach the judge, and saves the miss it rejects", async () => {
    const { run, stepId, user } = await setupReplyRun();
    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(false));
    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(true));

    const first = await sendReply({
      arrangedWords: ["How", "many", "is", "rent?"],
      runId: run.id,
      stepId,
    });

    const second = await sendReply({ arrangedWords: UNLISTED, runId: run.id, stepId });

    expect(first).toMatchObject({
      result: { checked: true, correctAnswer: MODEL_REPLY, isCorrect: false, savedMistake: true },
    });

    expect(second).toMatchObject({ result: { isCorrect: true } });
    expect(gradeReply).toHaveBeenCalledTimes(2);

    await expect(
      db.query.attempts.findMany({
        columns: { isCorrect: true },
        orderBy: { answeredAt: "asc" },
        where: { stepId, userId: user.id },
      }),
    ).resolves.toStrictEqual([{ isCorrect: false }, { isCorrect: true }]);
  });

  it("never asks the judge about a reply with a word that isn't one of the turn's tiles", async () => {
    const { run, stepId } = await setupReplyRun();

    const outcome = await sendReply({
      arrangedWords: ["How", "much", "is", "the", "deposit?"],
      runId: run.id,
      stepId,
    });

    expect(outcome).toMatchObject({ result: { checked: true, isCorrect: false } });

    await expect(
      sendReply({ arrangedWords: ["How", "much", "much", "rent?"], runId: run.id, stepId }),
    ).resolves.toMatchObject({ result: { checked: true, isCorrect: false } });

    await expect(sendReply({ arrangedWords: [], runId: run.id, stepId })).resolves.toMatchObject({
      result: { checked: true, isCorrect: false },
    });

    expect(gradeReply).not.toHaveBeenCalled();
  });

  it("leaves a reply unchecked when the judge fails, saves no mistake, resumes past it and still finishes the lesson", async () => {
    const { lesson, run, stepId, user } = await setupReplyRun();
    vi.mocked(gradeReply).mockRejectedValueOnce(new Error("The model didn't answer"));

    const outcome = await sendReply({ arrangedWords: UNLISTED, runId: run.id, stepId });

    expect(outcome).toMatchObject({
      result: { checked: false, correctAnswer: MODEL_REPLY, isCorrect: false, savedMistake: false },
      status: "checked",
    });

    const [attempts, mistakes] = await Promise.all([
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
      db.$count(tables.mistakes, matching.mistakes({ stepId, userId: user.id })),
    ]);

    expect([attempts, mistakes]).toStrictEqual([0, 0]);

    await expect(
      startLibraryLesson({ input: { runId: run.id, timeZone: "UTC" }, lessonId: lesson.id }),
    ).resolves.toMatchObject({ run: { optionalStepIds: [stepId] }, status: "started" });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      optionalStepIds: [stepId],
    });

    await expect(
      completeLibraryLesson({ input: { runId: run.id, timeZone: "UTC" }, lessonId: lesson.id }),
    ).resolves.toMatchObject({ status: "completed" });
  });

  it("replays an unchecked reply sent again without asking the judge again", async () => {
    const { run, stepId } = await setupReplyRun();
    vi.mocked(gradeReply).mockRejectedValueOnce(new Error("The model didn't answer"));
    const attemptId = randomUUID();

    const first = await sendReply({ arrangedWords: UNLISTED, attemptId, runId: run.id, stepId });
    const again = await sendReply({ arrangedWords: UNLISTED, attemptId, runId: run.id, stepId });

    expect(first).toMatchObject({ result: { checked: false, isCorrect: false } });
    expect(again).toMatchObject({ result: { checked: false, isCorrect: false } });
    expect(gradeReply).toHaveBeenCalledOnce();
  });

  it("resumes past a turn missed once and then left unchecked, keeping the miss", async () => {
    const { lesson, run, stepId, user } = await setupReplyRun();
    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(false));
    vi.mocked(gradeReply).mockRejectedValueOnce(new Error("The model didn't answer"));

    await sendReply({ arrangedWords: OTHER_TILES, runId: run.id, stepId });

    await expect(
      sendReply({ arrangedWords: UNLISTED, runId: run.id, stepId }),
    ).resolves.toMatchObject({ result: { checked: false } });

    await expect(
      startLibraryLesson({ input: { runId: run.id, timeZone: "UTC" }, lessonId: lesson.id }),
    ).resolves.toMatchObject({ run: { optionalStepIds: [stepId] }, status: "started" });

    await expect(
      db.query.attempts.findMany({
        columns: { isCorrect: true },
        where: { stepId, userId: user.id },
      }),
    ).resolves.toStrictEqual([{ isCorrect: false }]);
  });

  it("judges an unlisted reply in mistake practice once, keeps the model reply beside it, and saves the reply it judged", async () => {
    const { run, stepId, user } = await setupReplyRun();
    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(false));

    await sendReply({ arrangedWords: ["many", "much", "is", "rent?"], runId: run.id, stepId });

    const mistake = foundRow(
      await db.query.mistakes.findFirst({ where: { stepId, userId: user.id } }),
    );

    vi.mocked(gradeReply).mockResolvedValueOnce(replyGrade(true));
    vi.mocked(recordPracticeAnswerFeedback).mockRejectedValueOnce(new Error("The save failed"));
    const attemptId = randomUUID();

    const practice = (arrangedWords: string[]) =>
      answerMistakePractice({
        input: {
          answer: { arrangedWords, kind: "reply" },
          attemptId,
          durationMs: 4000,
          stepId,
          timeZone: "UTC",
        },
        mistakeId: mistake.id,
      });

    await expect(practice(UNLISTED)).rejects.toThrow("The save failed");

    const accepted = {
      feedback: {
        isCorrect: true,
        lessonResult: { checked: true, correctAnswer: MODEL_REPLY, isCorrect: true },
      },
      status: "ready",
    };

    await expect(practice(OTHER_TILES)).resolves.toMatchObject(accepted);
    await expect(practice(OTHER_TILES)).resolves.toMatchObject(accepted);

    await expect(
      db.query.attempts.findFirst({ where: { isCorrect: true, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ answer: expect.objectContaining({ arrangedWords: UNLISTED }) });

    expect(gradeReply).toHaveBeenCalledTimes(2);
  });
});
