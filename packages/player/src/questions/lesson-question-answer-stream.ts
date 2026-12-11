import {
  LESSON_QUESTION_MEMORY_PART,
  LESSON_QUESTION_PLAN_CHANGE_PART,
  LESSON_QUESTION_REPLACED_CHANGES_PART,
  LESSON_QUESTION_SAVED_ANSWER_PART,
  LESSON_QUESTION_TOOL_OFFER_PART,
  type LessonQuestionMemoryChange,
  lessonQuestionMemoryChangesSchema,
  replacedPlanChangesSchema,
  savedAnswerSchema,
} from "@zoonk/core/lesson-questions/contract";
import {
  type TutorToolOffer,
  tutorToolOfferSchema,
} from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { planChangeSchema } from "@zoonk/core/plans/plan-change-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { safeAsync } from "@zoonk/utils/error";
import { type UIMessageChunk } from "ai";
import {
  type LessonQuestionApiError,
  type LessonQuestionApiResult,
  type LessonQuestionConnection,
  getApiError,
  getConnectionFetch,
  questionUrl,
} from "./lesson-question-api";

function questionAnswerUrl({
  connection,
  questionId,
}: {
  connection: LessonQuestionConnection;
  questionId: string;
}) {
  return new URL(
    `${questionUrl({ connection, questionId }).pathname}/answers`,
    connection.apiUrl,
  ).toString();
}

class LessonQuestionAnswerRequestError extends Error {
  readonly apiError: LessonQuestionApiError;

  constructor(apiError: LessonQuestionApiError) {
    super("Lesson question answer request failed");
    this.apiError = apiError;
    this.name = "LessonQuestionAnswerRequestError";
  }
}

function fetchLessonQuestionAnswer(connection: LessonQuestionConnection): typeof fetch {
  return async (input, init) => {
    const response = await getConnectionFetch(connection)(input, init);

    if (!response.ok) {
      throw new LessonQuestionAnswerRequestError(await getApiError(response));
    }

    return response;
  };
}

type AnswerStreamHandlers = {
  onChunk: (chunk: string) => void;
  onMemory: (changes: LessonQuestionMemoryChange[]) => void;
  onPlanChange: (change: PlanChangeView) => void;
  onPlanChangesReplaced: (changeIds: string[]) => void;
  onToolOffer: (offer: TutorToolOffer) => void;
  /** The server sends `finish` once the answer is saved; memory changes may still follow. */
  onSaved: () => void;
  onSavedAnswer: (answer: string) => void;
};

function readDataPart({
  chunk,
  onMemory,
  onPlanChange,
  onPlanChangesReplaced,
  onSavedAnswer,
  onToolOffer,
}: { chunk: UIMessageChunk } & AnswerStreamHandlers) {
  if (!("data" in chunk)) {
    return;
  }

  if (chunk.type === LESSON_QUESTION_SAVED_ANSWER_PART) {
    const saved = savedAnswerSchema.safeParse(chunk.data);

    if (saved.success) {
      onSavedAnswer(saved.data.answer);
    }

    return;
  }

  if (chunk.type === LESSON_QUESTION_REPLACED_CHANGES_PART) {
    const replaced = replacedPlanChangesSchema.safeParse(chunk.data);

    if (replaced.success) {
      onPlanChangesReplaced(replaced.data.ids);
    }

    return;
  }

  if (chunk.type === LESSON_QUESTION_TOOL_OFFER_PART) {
    const offer = tutorToolOfferSchema.safeParse(chunk.data);

    if (offer.success) {
      onToolOffer(offer.data);
    }

    return;
  }

  if (chunk.type === LESSON_QUESTION_PLAN_CHANGE_PART) {
    const change = planChangeSchema.safeParse(chunk.data);

    if (change.success) {
      onPlanChange(change.data);
    }

    return;
  }

  if (chunk.type !== LESSON_QUESTION_MEMORY_PART) {
    return;
  }

  const parsed = lessonQuestionMemoryChangesSchema.safeParse(chunk.data);

  if (parsed.success) {
    onMemory(parsed.data);
  }
}

async function readAnswerStream({
  reader,
  ...handlers
}: AnswerStreamHandlers & {
  reader: ReadableStreamDefaultReader<UIMessageChunk>;
}): Promise<number> {
  const result = await reader.read();

  if (result.done) {
    return 0;
  }

  if (result.value.type === "error") {
    throw new Error(result.value.errorText);
  }

  if (result.value.type === "finish") {
    handlers.onSaved();
  }

  if (result.value.type !== "text-delta") {
    readDataPart({ chunk: result.value, ...handlers });
    return readAnswerStream({ reader, ...handlers });
  }

  handlers.onChunk(result.value.delta);

  return result.value.delta.length + (await readAnswerStream({ reader, ...handlers }));
}

/** `onSaved` precedes memory updates; a stream cut after it still counts as answered. */
export async function streamLessonQuestionAnswerRequest({
  connection,
  onChunk,
  onPlanChange,
  onPlanChangesReplaced,
  onSaved,
  onSavedAnswer,
  onToolOffer,
  questionId,
}: {
  connection: LessonQuestionConnection;
  onChunk: (chunk: string) => void;
  onPlanChange: (change: PlanChangeView) => void;
  onPlanChangesReplaced: (changeIds: string[]) => void;
  onSaved: () => void;
  onSavedAnswer: (answer: string) => void;
  onToolOffer: (offer: TutorToolOffer) => void;
  questionId: string;
}): Promise<LessonQuestionApiResult<{ memoryChanges: LessonQuestionMemoryChange[] }>> {
  const { DefaultChatTransport } = await import("ai");

  const transport = new DefaultChatTransport({
    api: questionAnswerUrl({ connection, questionId }),
    fetch: fetchLessonQuestionAnswer(connection),
    headers: connection.getHeaders,
  });

  const { data: stream, error } = await safeAsync(() =>
    transport.sendMessages({
      abortSignal: undefined,
      chatId: questionId,
      messageId: undefined,
      messages: [],
      trigger: "submit-message",
    }),
  );

  if (error instanceof LessonQuestionAnswerRequestError) {
    return { error: error.apiError, status: "error" };
  }

  if (error || !stream) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  let memoryChanges: LessonQuestionMemoryChange[] = [];
  let saved = false;

  const { data: characterCount, error: streamError } = await safeAsync(() =>
    readAnswerStream({
      onChunk,
      onMemory: (changes) => {
        memoryChanges = changes;
      },
      onPlanChange,
      onPlanChangesReplaced,
      onSaved: () => {
        saved = true;
        onSaved();
      },
      onSavedAnswer,
      onToolOffer,
      reader: stream.getReader(),
    }),
  );

  if (!saved && (streamError || !characterCount)) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  return { data: { memoryChanges }, status: "success" };
}
