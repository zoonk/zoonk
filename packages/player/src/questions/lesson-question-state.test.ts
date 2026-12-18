import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { describe, expect, it } from "vitest";
import { type LessonQuestionContext } from "./lesson-question-context";
import {
  INITIAL_LESSON_QUESTION_SESSIONS,
  getLessonQuestionSession,
  lessonQuestionSessionsReducer,
} from "./lesson-question-sessions";
import {
  INITIAL_LESSON_QUESTION_STATE,
  type LessonQuestionState,
  lessonQuestionReducer,
} from "./lesson-question-state";
import { getQuestionRefusal } from "./lesson-question-state-helpers";
import { getComposerAvailability } from "./lesson-question-status";

function questionResource(overrides?: Partial<LessonQuestionResource>): LessonQuestionResource {
  return {
    answer: null,
    context: { kind: "lesson" },
    createdAt: "2026-08-21T12:00:00.000Z",
    figure: null,
    id: "0198ca70-9c50-7000-8000-000000000001",
    planChange: null,
    question: "How does this work?",
    status: "pending",
    teachingChange: null,
    toolOffer: null,
    updatedAt: "2026-08-21T12:00:00.000Z",
    ...overrides,
  };
}

const LESSON_CONTEXT = { kind: "lesson" } satisfies LessonQuestionContext;

function stepContext(id: string): LessonQuestionContext {
  return { kind: "step", step: { id }, stepIndex: 0 };
}

function answerContext(selectedOptionId: string): LessonQuestionContext {
  return {
    kind: "answer",
    selectedAnswer: { kind: "multipleChoice", selectedOptionId },
    step: { id: "0198ca70-9c50-7000-8000-000000000010" },
    stepIndex: 0,
  };
}

describe(lessonQuestionReducer, () => {
  it("ignores a stale running snapshot and stream events after an answer is saved", () => {
    const question = questionResource({ answer: "Saved answer", status: "completed" });

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: false,
      nextCursor: null,
      questions: [question],
      type: "threadLoaded",
    });

    const stale = lessonQuestionReducer(loaded, {
      questions: [questionResource({ status: "running" })],
      type: "latestThreadReconciled",
    });

    const started = lessonQuestionReducer(stale, {
      questionId: question.id,
      type: "answerStarted",
    });

    const chunk = lessonQuestionReducer(started, {
      chunk: "Late chunk",
      questionId: question.id,
      type: "answerChunkReceived",
    });

    const failed = lessonQuestionReducer(chunk, {
      questionId: question.id,
      reason: { kind: "unknown" },
      type: "answerFailed",
    });

    expect(failed.questions).toStrictEqual([question]);
    expect(failed.activeQuestionId).toBeNull();
    expect(failed.answerError).toBeNull();

    const replayed = lessonQuestionReducer(failed, {
      question: questionResource(),
      type: "questionCreated",
    });

    expect(replayed.questions).toStrictEqual([question]);
  });

  it("keeps an answer that started streaming before the thread's first read landed", () => {
    const question = questionResource();

    const created = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      question,
      type: "questionCreated",
    });

    const started = lessonQuestionReducer(created, {
      questionId: question.id,
      type: "answerStarted",
    });

    const loaded = lessonQuestionReducer(started, {
      hasMore: false,
      nextCursor: null,
      questions: [{ ...question, status: "running" }],
      type: "threadLoaded",
    });

    const chunk = lessonQuestionReducer(loaded, {
      chunk: "Gravity bends its path.",
      questionId: question.id,
      type: "answerChunkReceived",
    });

    const completed = lessonQuestionReducer(chunk, {
      questionId: question.id,
      type: "answerCompleted",
    });

    expect(completed.questions).toStrictEqual([
      { ...question, answer: "Gravity bends its path.", status: "completed" },
    ]);
  });

  it("keeps a retried answer when a read from before the retry still shows it failed", () => {
    const question = questionResource({ status: "failed" });

    const created = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      question,
      type: "questionCreated",
    });

    const retried = lessonQuestionReducer(created, {
      questionId: question.id,
      type: "answerStarted",
    });

    const loaded = lessonQuestionReducer(retried, {
      hasMore: false,
      nextCursor: null,
      questions: [question],
      type: "threadLoaded",
    });

    const chunk = lessonQuestionReducer(loaded, {
      chunk: "Try the second step first.",
      questionId: question.id,
      type: "answerChunkReceived",
    });

    const completed = lessonQuestionReducer(chunk, {
      questionId: question.id,
      type: "answerCompleted",
    });

    expect(completed.questions).toStrictEqual([
      { ...question, answer: "Try the second step first.", status: "completed" },
    ]);
  });

  it("keeps earlier pages and their cursor when reopening refreshes the latest page", () => {
    const older = questionResource({ id: "older" });
    const latest = questionResource({ id: "latest" });

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: true,
      nextCursor: latest.id,
      questions: [latest],
      type: "threadLoaded",
    });

    const earlier = lessonQuestionReducer(loaded, {
      hasMore: true,
      nextCursor: older.id,
      questions: [older],
      type: "earlierThreadLoaded",
    });

    const refreshed = lessonQuestionReducer(earlier, {
      hasMore: true,
      nextCursor: latest.id,
      questions: [{ ...latest, answer: "Saved", status: "completed" }],
      type: "threadLoaded",
    });

    expect(refreshed.questions).toContainEqual(older);
    expect(refreshed.questions).toContainEqual({ ...latest, answer: "Saved", status: "completed" });
    expect(refreshed.nextCursor).toBe(older.id);
    expect(refreshed.hasMore).toBe(true);
  });

  it("retains a cursor when more than a page of questions arrives between refreshes", () => {
    const old = questionResource({ id: "old", status: "completed" });
    const latest = questionResource({ id: "latest", status: "completed" });

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: false,
      nextCursor: null,
      questions: [old],
      type: "threadLoaded",
    });

    const refreshed = lessonQuestionReducer(loaded, {
      hasMore: true,
      nextCursor: latest.id,
      questions: [latest],
      type: "threadLoaded",
    });

    expect(refreshed.questions).toContainEqual(old);
    expect(refreshed.questions).toContainEqual(latest);
    expect(refreshed.nextCursor).toBe(latest.id);
    expect(refreshed.hasMore).toBe(true);
  });

  it("preserves the draft and lesson history when the panel is closed and reopened", () => {
    const opened = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      context: LESSON_CONTEXT,
      type: "open",
    });

    const drafted = lessonQuestionReducer(opened, {
      draft: "Can you give me an example?",
      type: "draftChanged",
    });

    const loaded = lessonQuestionReducer(drafted, {
      hasMore: false,
      nextCursor: null,
      questions: [questionResource({ answer: "Here is an example.", status: "completed" })],
      type: "threadLoaded",
    });

    const closed = lessonQuestionReducer(loaded, { type: "close" });
    const reopened = lessonQuestionReducer(closed, { context: LESSON_CONTEXT, type: "open" });

    expect(reopened.isOpen).toBe(true);
    expect(reopened.draft).toBe("Can you give me an example?");
    expect(reopened.questions).toHaveLength(1);
  });

  it("clears an unsent draft before opening a different learning context", () => {
    const firstContext = stepContext("0198ca70-9c50-7000-8000-000000000010");
    const secondContext = stepContext("0198ca70-9c50-7000-8000-000000000011");

    const opened = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      context: firstContext,
      type: "open",
    });

    const drafted = lessonQuestionReducer(opened, {
      draft: "Why does this step work?",
      type: "draftChanged",
    });

    const reopened = lessonQuestionReducer(drafted, { context: secondContext, type: "open" });

    expect(reopened.draft).toBe("");
  });

  it("streams an answer onto the durable question and completes it", () => {
    const question = questionResource();

    const created = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      question,
      type: "questionCreated",
    });

    const started = lessonQuestionReducer(created, {
      questionId: question.id,
      type: "answerStarted",
    });

    const firstChunk = lessonQuestionReducer(started, {
      chunk: "Gravity ",
      questionId: question.id,
      type: "answerChunkReceived",
    });

    const secondChunk = lessonQuestionReducer(firstChunk, {
      chunk: "bends the path.",
      questionId: question.id,
      type: "answerChunkReceived",
    });

    const completed = lessonQuestionReducer(secondChunk, {
      questionId: question.id,
      type: "answerCompleted",
    });

    expect(completed.questions[0]).toMatchObject({
      answer: "Gravity bends the path.",
      status: "completed",
    });

    expect(completed.activeQuestionId).toBeNull();
  });

  it("keeps a failed question available for an explicit retry", () => {
    const question = questionResource({ answer: "Partial", status: "running" });

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: false,
      nextCursor: null,
      questions: [question],
      type: "threadLoaded",
    });

    const failed = lessonQuestionReducer(loaded, {
      questionId: question.id,
      reason: { kind: "unknown" },
      type: "answerFailed",
    });

    const retried = lessonQuestionReducer(failed, {
      questionId: question.id,
      type: "answerStarted",
    });

    expect(failed.questions[0]).toMatchObject({ answer: "Partial", status: "failed" });

    expect(failed.answerError).toStrictEqual({
      questionId: question.id,
      reason: { kind: "unknown" },
    });

    expect(retried.questions[0]).toMatchObject({ answer: null, status: "running" });
    expect(retried.activeQuestionId).toBe(question.id);
  });

  it("reconciles a locally streaming answer with its durable thread state", () => {
    const question = questionResource();

    const created = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      question,
      type: "questionCreated",
    });

    const started = lessonQuestionReducer(created, {
      questionId: question.id,
      type: "answerStarted",
    });

    const reconciled = lessonQuestionReducer(started, {
      hasMore: false,
      nextCursor: null,
      questions: [questionResource({ answer: "Saved answer", status: "completed" })],
      type: "threadLoaded",
    });

    expect(reconciled.activeQuestionId).toBeNull();
    expect(reconciled.questions[0]).toMatchObject({ answer: "Saved answer", status: "completed" });
  });

  it("waits for a streamed answer's saved text before it links, and takes it from a later read", () => {
    const question = questionResource();

    const started = lessonQuestionReducer(
      lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, { question, type: "questionCreated" }),
      { questionId: question.id, type: "answerStarted" },
    );

    expect(started.streamedAnswerIds).toStrictEqual([question.id]);

    const stillRunning = lessonQuestionReducer(started, {
      questions: [questionResource({ answer: "Open [Today](/today)", status: "running" })],
      type: "latestThreadReconciled",
    });

    expect(stillRunning.streamedAnswerIds).toStrictEqual([question.id]);

    const recovered = lessonQuestionReducer(stillRunning, {
      questions: [
        questionResource({
          answer: "Open [Today](/today)",
          status: "completed",
          updatedAt: "2026-08-21T12:01:00.000Z",
        }),
      ],
      type: "latestThreadReconciled",
    });

    expect(recovered.streamedAnswerIds).toStrictEqual([]);
  });

  it("links a streamed answer once its saved text arrives, in place of what streamed", () => {
    const question = questionResource();

    const streamed = lessonQuestionReducer(
      lessonQuestionReducer(
        lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, { question, type: "questionCreated" }),
        { questionId: question.id, type: "answerStarted" },
      ),
      {
        chunk: "Open [a site](https://example.com)",
        questionId: question.id,
        type: "answerChunkReceived",
      },
    );

    const saved = lessonQuestionReducer(streamed, {
      answer: "Open a site",
      questionId: question.id,
      type: "answerSaved",
    });

    expect(saved.questions[0]?.answer).toBe("Open a site");
    expect(saved.streamedAnswerIds).toStrictEqual([]);
  });

  it("keeps saved questions visible when a background refresh fails", () => {
    const question = questionResource({ answer: "Saved answer", status: "completed" });

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: false,
      nextCursor: null,
      questions: [question],
      type: "threadLoaded",
    });

    const refreshing = lessonQuestionReducer(loaded, { type: "threadLoadStarted" });

    const failed = lessonQuestionReducer(refreshing, {
      reason: { kind: "unknown" },
      type: "threadLoadFailed",
    });

    expect(refreshing.loadStatus).toBe("ready");
    expect(failed.questions).toStrictEqual([question]);
    expect(failed.error).toBeNull();
  });

  it("merges an idempotent replay with its newer durable answer", () => {
    const pendingQuestion = questionResource();

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: false,
      nextCursor: null,
      questions: [pendingQuestion],
      type: "threadLoaded",
    });

    const replayed = lessonQuestionReducer(loaded, {
      question: questionResource({
        answer: "Completed in another tab",
        id: pendingQuestion.id,
        status: "completed",
      }),
      type: "questionCreated",
    });

    expect(replayed.questions).toHaveLength(1);

    expect(replayed.questions[0]).toMatchObject({
      answer: "Completed in another tab",
      status: "completed",
    });
  });

  it("prepends earlier history without duplicating the visible page", () => {
    const firstQuestion = questionResource({ id: "0198ca70-9c50-7000-8000-000000000001" });
    const secondQuestion = questionResource({ id: "0198ca70-9c50-7000-8000-000000000002" });
    const thirdQuestion = questionResource({ id: "0198ca70-9c50-7000-8000-000000000003" });

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: true,
      nextCursor: secondQuestion.id,
      questions: [secondQuestion, thirdQuestion],
      type: "threadLoaded",
    });

    const earlier = lessonQuestionReducer(loaded, {
      hasMore: false,
      nextCursor: null,
      questions: [firstQuestion, secondQuestion],
      type: "earlierThreadLoaded",
    });

    expect(earlier.questions.map((question) => question.id)).toStrictEqual([
      firstQuestion.id,
      secondQuestion.id,
      thirdQuestion.id,
    ]);

    expect(earlier.hasMore).toBe(false);
    expect(earlier.nextCursor).toBeNull();

    const reconciled = lessonQuestionReducer(earlier, {
      questions: [
        questionResource({
          answer: "Updated latest answer",
          id: thirdQuestion.id,
          status: "completed",
        }),
      ],
      type: "latestThreadReconciled",
    });

    expect(reconciled.questions.map((question) => question.id)).toStrictEqual([
      firstQuestion.id,
      secondQuestion.id,
      thirdQuestion.id,
    ]);

    expect(reconciled.questions[2]?.answer).toBe("Updated latest answer");
  });

  it("keeps a reopened older explanation in chronological order across page loads", () => {
    const explanation = questionResource({
      answer: "Original explanation",
      createdAt: "2026-08-21T10:00:00.000Z",
      id: "0198ca70-9c50-7000-8000-000000000004",
      status: "completed",
    });

    const middleQuestion = questionResource({
      createdAt: "2026-08-21T11:00:00.000Z",
      id: "0198ca70-9c50-7000-8000-000000000002",
      status: "completed",
    });

    const latestQuestion = questionResource({
      createdAt: "2026-08-21T12:00:00.000Z",
      id: "0198ca70-9c50-7000-8000-000000000003",
      status: "completed",
    });

    const loaded = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      hasMore: true,
      nextCursor: latestQuestion.id,
      questions: [latestQuestion],
      type: "threadLoaded",
    });

    const reopened = lessonQuestionReducer(loaded, {
      question: explanation,
      type: "questionCreated",
    });

    expect(reopened.questions.map((question) => question.id)).toStrictEqual([
      explanation.id,
      latestQuestion.id,
    ]);

    const earlier = lessonQuestionReducer(reopened, {
      hasMore: false,
      nextCursor: null,
      questions: [explanation, middleQuestion],
      type: "earlierThreadLoaded",
    });

    expect(earlier.questions.map((question) => question.id)).toStrictEqual([
      explanation.id,
      middleQuestion.id,
      latestQuestion.id,
    ]);

    const reconciled = lessonQuestionReducer(earlier, {
      questions: [{ ...explanation, answer: "Updated explanation" }],
      type: "latestThreadReconciled",
    });

    expect(reconciled.questions.map((question) => question.id)).toStrictEqual([
      explanation.id,
      middleQuestion.id,
      latestQuestion.id,
    ]);

    expect(reconciled.questions[0]?.answer).toBe("Updated explanation");
  });

  it("preserves a typed question when creating it fails", () => {
    const drafted = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      draft: "Why is my answer wrong?",
      type: "draftChanged",
    });

    const failed = lessonQuestionReducer(drafted, {
      reason: { kind: "unknown" },
      type: "questionCreateFailed",
    });

    expect(failed.draft).toBe("Why is my answer wrong?");
    expect(failed.error).toBe("create");
    expect(failed.requestError).toStrictEqual({ kind: "unknown" });
  });

  it("preserves a new draft typed while the previous question is being created", () => {
    const creating = lessonQuestionReducer(
      { ...INITIAL_LESSON_QUESTION_STATE, draft: "First question" },
      { question: "First question", type: "questionCreateStarted" },
    );

    const edited = lessonQuestionReducer(creating, {
      draft: "A follow-up typed while waiting",
      type: "draftChanged",
    });

    const created = lessonQuestionReducer(edited, {
      question: questionResource({ question: "First question" }),
      type: "questionCreated",
    });

    expect(created.draft).toBe("A follow-up typed while waiting");
  });

  it("keeps a question shown as sent when a history load that started before it arrives", () => {
    const creating = lessonQuestionReducer(
      { ...INITIAL_LESSON_QUESTION_STATE, draft: "Why?" },
      { question: "Why?", type: "questionCreateStarted" },
    );

    const loaded = lessonQuestionReducer(creating, {
      hasMore: false,
      nextCursor: null,
      questions: [],
      type: "threadLoaded",
    });

    expect(loaded.creating).toStrictEqual({ draft: "Why?", question: "Why?" });
    expect(loaded.draft).toBe("");
  });

  it("puts a turned-away suggestion in the composer, unless the learner typed there meanwhile", () => {
    const asked = lessonQuestionReducer(INITIAL_LESSON_QUESTION_STATE, {
      question: "Explain it more simply",
      suggestion: "simpler",
      type: "questionCreateStarted",
    });

    const returned = lessonQuestionReducer(asked, { type: "questionCreateConflicted" });

    expect(returned).toMatchObject({
      creating: null,
      draft: "Explain it more simply",
      suggestion: { question: "Explain it more simply", suggestion: "simpler" },
    });

    const typed = lessonQuestionReducer(asked, { draft: "Why a cloud?", type: "draftChanged" });
    const kept = lessonQuestionReducer(typed, { type: "questionCreateConflicted" });

    expect(kept).toMatchObject({ creating: null, draft: "Why a cloud?", suggestion: null });
  });
});

function canSend(state: LessonQuestionState, limited: boolean) {
  return getComposerAvailability({ isResolvingPreviousQuestion: false, limited, state }).canSend;
}

describe("a question the tutor limit refuses", () => {
  const DAY_LIMIT = {
    kind: "usageLimit",
    period: "day",
    receivedAt: Date.parse("2026-08-21T12:00:00.000Z"),
    tier: "free",
  } as const;

  const READY: LessonQuestionState = { ...INITIAL_LESSON_QUESTION_STATE, loadStatus: "ready" };

  function refuse(state: LessonQuestionState, question: string, suggestion?: "simpler") {
    const asked = lessonQuestionReducer(state, {
      question,
      suggestion,
      type: "questionCreateStarted",
    });

    return lessonQuestionReducer(asked, { reason: DAY_LIMIT, type: "questionCreateFailed" });
  }

  it("keeps the typed question in the composer, with Send off until the limit lifts", () => {
    const typed = lessonQuestionReducer(READY, {
      draft: "Why is the sky blue?",
      type: "draftChanged",
    });

    const refused = refuse(typed, "Why is the sky blue?");

    expect(refused.draft).toBe("Why is the sky blue?");
    expect(getQuestionRefusal(refused)).toStrictEqual(DAY_LIMIT);
    expect(canSend(refused, true)).toBe(false);
    expect(canSend(refused, false)).toBe(true);
  });

  it("keeps the limit while the learner edits the question it refused", () => {
    const typed = lessonQuestionReducer(READY, {
      draft: "Why is the sky blue?",
      type: "draftChanged",
    });

    const edited = lessonQuestionReducer(refuse(typed, "Why is the sky blue?"), {
      draft: "Why is the sky blue and not violet?",
      type: "draftChanged",
    });

    expect(edited.draft).toBe("Why is the sky blue and not violet?");
    expect(getQuestionRefusal(edited)).toStrictEqual(DAY_LIMIT);
    expect(canSend(edited, true)).toBe(false);
  });

  it("clears a send that failed for another reason once the learner edits the question", () => {
    const typed = lessonQuestionReducer(READY, { draft: "Why?", type: "draftChanged" });
    const asked = lessonQuestionReducer(typed, { question: "Why?", type: "questionCreateStarted" });

    const failed = lessonQuestionReducer(asked, {
      reason: { kind: "unknown" },
      type: "questionCreateFailed",
    });

    const edited = lessonQuestionReducer(failed, { draft: "Why not?", type: "draftChanged" });

    expect(getQuestionRefusal(failed)).toBeNull();
    expect(edited).toMatchObject({ error: null, requestError: null });
  });
});

function planChange(overrides: Partial<PlanChangeView>): PlanChangeView {
  return {
    canApply: true,
    canUndo: false,
    createdAt: "2026-08-21T12:00:00.000Z",
    effect: null,
    examDocument: "notice",
    id: "0198ca70-9c50-7000-8000-0000000000c1",
    kind: "edited",
    lessonsKnown: 0,
    officialDate: null,
    operations: [{ areas: ["Redação"], kind: "skipAreas" }],
    quote: "quote",
    reason: "One hour a day.",
    source: "planEdit",
    status: "proposed",
    ...overrides,
  };
}

describe("plan changes in the buddy's conversation", () => {
  it("shows a proposal under its answer, and once a newer change applies, the older one can't be undone", () => {
    const earlier = questionResource({
      id: "0198ca70-9c50-7000-8000-0000000000a1",
      planChange: planChange({ canUndo: true, id: "change-a", status: "applied" }),
      status: "completed",
    });

    const latest = questionResource({
      id: "0198ca70-9c50-7000-8000-0000000000a2",
      status: "running",
    });

    const loaded = lessonQuestionReducer(
      {
        ...INITIAL_LESSON_QUESTION_STATE,
        context: { conversationId: "0198ca70-9c50-7000-8000-0000000000c1", kind: "plan" },
      },
      { hasMore: false, nextCursor: null, questions: [earlier, latest], type: "threadLoaded" },
    );

    const proposed = lessonQuestionReducer(loaded, {
      change: planChange({ id: "change-b" }),
      questionId: latest.id,
      type: "planChangeProposed",
    });

    expect(proposed.questions.map((question) => question.planChange?.status)).toStrictEqual([
      "applied",
      "proposed",
    ]);

    const applied = lessonQuestionReducer(proposed, {
      change: planChange({ canUndo: true, id: "change-b", status: "applied" }),
      type: "planChangeAnswered",
    });

    expect(
      applied.questions.map((question) => ({
        canUndo: question.planChange?.canUndo,
        status: question.planChange?.status,
      })),
    ).toStrictEqual([
      { canUndo: false, status: "applied" },
      { canUndo: true, status: "applied" },
    ]);
  });
});

describe(lessonQuestionSessionsReducer, () => {
  it("keeps drafts and pagination in their own step when a response arrives after navigation", () => {
    const first = stepContext("0198ca70-9c50-7000-8000-000000000010");
    const second = stepContext("0198ca70-9c50-7000-8000-000000000020");

    const opened = lessonQuestionSessionsReducer(INITIAL_LESSON_QUESTION_SESSIONS, {
      action: { context: first, type: "open" },
      context: first,
    });

    const drafted = lessonQuestionSessionsReducer(opened, {
      action: { draft: "Explain this step", type: "draftChanged" },
      context: first,
    });

    const moved = lessonQuestionSessionsReducer(drafted, {
      action: { context: second, type: "open" },
      context: second,
    });

    const loaded = lessonQuestionSessionsReducer(moved, {
      action: {
        hasMore: true,
        nextCursor: "older",
        questions: [questionResource()],
        type: "threadLoaded",
      },
      context: first,
    });

    expect(getLessonQuestionSession({ context: second, sessions: loaded })).toMatchObject({
      draft: "",
      hasMore: false,
      questions: [],
    });

    const reopened = lessonQuestionSessionsReducer(loaded, {
      action: { context: first, type: "open" },
      context: first,
    });

    expect(getLessonQuestionSession({ context: first, sessions: reopened })).toMatchObject({
      draft: "Explain this step",
      hasMore: true,
      nextCursor: "older",
      questions: [questionResource()],
    });
  });

  it("shares a conversation between a step and its answer explanation", () => {
    const step = stepContext("0198ca70-9c50-7000-8000-000000000010");
    const answer = answerContext("option-a");

    const loaded = lessonQuestionSessionsReducer(INITIAL_LESSON_QUESTION_SESSIONS, {
      action: {
        hasMore: false,
        nextCursor: null,
        questions: [questionResource()],
        type: "threadLoaded",
      },
      context: step,
    });

    const opened = lessonQuestionSessionsReducer(loaded, {
      action: { context: answer, type: "open" },
      context: answer,
    });

    expect(getLessonQuestionSession({ context: answer, sessions: opened }).questions).toStrictEqual(
      [questionResource()],
    );

    expect(
      getLessonQuestionSession({ context: LESSON_CONTEXT, sessions: opened }).questions,
    ).toStrictEqual([]);
  });
});
