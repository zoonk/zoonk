import { type LessonQuestionMemoryChange } from "@zoonk/core/lesson-questions/contract";
import {
  type TeachingChangeView,
  type TutorFigureView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { safeAsync } from "@zoonk/utils/error";
import { type UIMessageChunk } from "ai";
import { type z } from "zod";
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

function loadAnswerChecks() {
  return import("./lesson-question-checks");
}

type AnswerChecks = Awaited<ReturnType<typeof loadAnswerChecks>>;

type AnswerStreamHandlers = {
  onChunk: (chunk: string) => void;
  onFigure: (figure: TutorFigureView) => void;
  onMemory: (changes: LessonQuestionMemoryChange[]) => void;
  onPlanChange: (change: PlanChangeView) => void;
  onPlanChangesReplaced: (changeIds: string[]) => void;
  onTeachingChange: (change: TeachingChangeView) => void;
  onToolOffer: (offer: TutorToolOffer) => void;
  /** The server sends `finish` once the answer is saved; memory changes may still follow. */
  onSaved: () => void;
  onSavedAnswer: (answer: string) => void;
};

function forward<Value>({
  data,
  onRead,
  schema,
}: {
  data: unknown;
  onRead: (value: Value) => void;
  schema: z.ZodType<Value>;
}) {
  const parsed = schema.safeParse(data);

  if (parsed.success) {
    onRead(parsed.data);
  }
}

function readDataPart({
  checks,
  chunk,
  ...handlers
}: { checks: AnswerChecks; chunk: UIMessageChunk } & AnswerStreamHandlers) {
  if (!("data" in chunk)) {
    return;
  }

  const { data, type } = chunk;

  switch (type) {
    case checks.LESSON_QUESTION_FIGURE_PART:
      forward({ data, onRead: handlers.onFigure, schema: checks.tutorFigureSchema });
      break;
    case checks.LESSON_QUESTION_TEACHING_CHANGE_PART:
      forward({ data, onRead: handlers.onTeachingChange, schema: checks.teachingChangeSchema });
      break;
    case checks.LESSON_QUESTION_SAVED_ANSWER_PART:
      forward({
        data,
        onRead: ({ answer }) => handlers.onSavedAnswer(answer),
        schema: checks.savedAnswerSchema,
      });

      break;
    case checks.LESSON_QUESTION_REPLACED_CHANGES_PART:
      forward({
        data,
        onRead: ({ ids }) => handlers.onPlanChangesReplaced(ids),
        schema: checks.replacedPlanChangesSchema,
      });

      break;
    case checks.LESSON_QUESTION_TOOL_OFFER_PART:
      forward({ data, onRead: handlers.onToolOffer, schema: checks.tutorToolOfferSchema });
      break;
    case checks.LESSON_QUESTION_PLAN_CHANGE_PART:
      forward({ data, onRead: handlers.onPlanChange, schema: checks.planChangeSchema });
      break;
    case checks.LESSON_QUESTION_MEMORY_PART:
      forward({
        data,
        onRead: handlers.onMemory,
        schema: checks.lessonQuestionMemoryChangesSchema,
      });

      break;
    default:
  }
}

async function readAnswerStream({
  checks,
  reader,
  ...handlers
}: AnswerStreamHandlers & {
  checks: AnswerChecks;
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
    readDataPart({ checks, chunk: result.value, ...handlers });
    return readAnswerStream({ checks, reader, ...handlers });
  }

  handlers.onChunk(result.value.delta);

  return result.value.delta.length + (await readAnswerStream({ checks, reader, ...handlers }));
}

/** `onSaved` precedes memory updates; a stream cut after it still counts as answered. */
export async function streamLessonQuestionAnswerRequest({
  connection,
  onChunk,
  onFigure,
  onPlanChange,
  onPlanChangesReplaced,
  onSaved,
  onSavedAnswer,
  onTeachingChange,
  onToolOffer,
  questionId,
}: Omit<AnswerStreamHandlers, "onMemory"> & {
  connection: LessonQuestionConnection;
  questionId: string;
}): Promise<LessonQuestionApiResult<{ memoryChanges: LessonQuestionMemoryChange[] }>> {
  const { data: loaded } = await safeAsync(() => Promise.all([import("ai"), loadAnswerChecks()]));

  if (!loaded) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  const [{ DefaultChatTransport }, checks] = loaded;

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
      checks,
      onChunk,
      onFigure,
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
      onTeachingChange,
      onToolOffer,
      reader: stream.getReader(),
    }),
  );

  if (!saved && (streamError || !characterCount)) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  return { data: { memoryChanges }, status: "success" };
}
