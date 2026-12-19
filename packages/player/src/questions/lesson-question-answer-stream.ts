import { type LessonQuestionMemoryChange } from "@zoonk/core/lesson-questions/contract";
import {
  type TeachingChangeView,
  type TutorFigureView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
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

function readCardPart({
  checks,
  chunk,
  onFigure,
  onTeachingChange,
}: { checks: AnswerChecks; chunk: UIMessageChunk & { data: unknown } } & Pick<
  AnswerStreamHandlers,
  "onFigure" | "onTeachingChange"
>): boolean {
  if (chunk.type === checks.LESSON_QUESTION_FIGURE_PART) {
    const figure = checks.tutorFigureSchema.safeParse(chunk.data);

    if (figure.success) {
      onFigure(figure.data);
    }

    return true;
  }

  if (chunk.type === checks.LESSON_QUESTION_TEACHING_CHANGE_PART) {
    const change = checks.teachingChangeSchema.safeParse(chunk.data);

    if (change.success) {
      onTeachingChange(change.data);
    }

    return true;
  }

  return false;
}

function readDataPart({
  checks,
  chunk,
  onMemory,
  onPlanChange,
  onPlanChangesReplaced,
  onSavedAnswer,
  onToolOffer,
  ...cards
}: { checks: AnswerChecks; chunk: UIMessageChunk } & AnswerStreamHandlers) {
  if (!("data" in chunk) || readCardPart({ checks, chunk, ...cards })) {
    return;
  }

  if (chunk.type === checks.LESSON_QUESTION_SAVED_ANSWER_PART) {
    const saved = checks.savedAnswerSchema.safeParse(chunk.data);

    if (saved.success) {
      onSavedAnswer(saved.data.answer);
    }

    return;
  }

  if (chunk.type === checks.LESSON_QUESTION_REPLACED_CHANGES_PART) {
    const replaced = checks.replacedPlanChangesSchema.safeParse(chunk.data);

    if (replaced.success) {
      onPlanChangesReplaced(replaced.data.ids);
    }

    return;
  }

  if (chunk.type === checks.LESSON_QUESTION_TOOL_OFFER_PART) {
    const offer = checks.tutorToolOfferSchema.safeParse(chunk.data);

    if (offer.success) {
      onToolOffer(offer.data);
    }

    return;
  }

  if (chunk.type === checks.LESSON_QUESTION_PLAN_CHANGE_PART) {
    const change = checks.planChangeSchema.safeParse(chunk.data);

    if (change.success) {
      onPlanChange(change.data);
    }

    return;
  }

  if (chunk.type !== checks.LESSON_QUESTION_MEMORY_PART) {
    return;
  }

  const parsed = checks.lessonQuestionMemoryChangesSchema.safeParse(chunk.data);

  if (parsed.success) {
    onMemory(parsed.data);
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
