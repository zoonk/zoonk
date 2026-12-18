import {
  type CreateLessonQuestionInput,
  type CreatedLessonQuestion,
  type GetLessonQuestionThreadInput,
  type LearnedSuggestion,
  type LessonQuestionResource,
  type LessonQuestionThreadResource,
  type TutorTarget,
} from "@zoonk/core/lesson-questions/contract";
import {
  type TeachingChangeAnswerView,
  type TeachingChangeDecision,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { type LessonQuestionUsageRefusal, isRefusal } from "./lesson-question-usage";
import { getTutorQuestionsPath } from "./tutor-questions-path";

export type LessonQuestionConnection = {
  apiUrl: string;
  /** Answers in place of the API, such as an example tutor on the device (`getExampleTutorConnection`). */
  fetch?: typeof fetch;
  getHeaders: () => Promise<Record<string, string>>;
};

export function getConnectionFetch(connection: LessonQuestionConnection): typeof fetch {
  return connection.fetch ?? fetch;
}

type LessonQuestionApiErrorKind =
  | "authentication"
  | "subscription"
  | "unavailable"
  | "invalid"
  | "conflict"
  | "unknown";

export type LessonQuestionApiError =
  | LessonQuestionUsageRefusal
  | { kind: LessonQuestionApiErrorKind };

export type LessonQuestionApiResult<Value> =
  | { data: Value; status: "success" }
  | { error: LessonQuestionApiError; status: "error" };

const HTTP_STATUS_BAD_REQUEST = 400;
const HTTP_STATUS_UNAUTHORIZED = 401;
const HTTP_STATUS_NOT_FOUND = 404;
const HTTP_STATUS_UNPROCESSABLE_ENTITY = 422;

export async function getApiError(response: Response): Promise<LessonQuestionApiError> {
  if (response.status === HTTP_STATUS_UNAUTHORIZED) {
    return { kind: "authentication" };
  }

  if (isRefusal(response)) {
    const { data: refusal } = await safeAsync(() => import("./lesson-question-refusal"));
    return refusal ? refusal.getRefusalError(response) : { kind: "unknown" };
  }

  if (response.status === HTTP_STATUS_NOT_FOUND) {
    return { kind: "unavailable" };
  }

  if (response.status === httpStatus.conflict) {
    return { kind: "conflict" };
  }

  if (
    response.status === HTTP_STATUS_BAD_REQUEST ||
    response.status === HTTP_STATUS_UNPROCESSABLE_ENTITY
  ) {
    return { kind: "invalid" };
  }

  return { kind: "unknown" };
}

function questionsUrl({
  connection,
  contextKind,
  cursor,
  mistakeId,
  stepId,
  target,
}: { connection: LessonQuestionConnection; target: TutorTarget } & GetLessonQuestionThreadInput) {
  const url = new URL(getTutorQuestionsPath(target), connection.apiUrl);

  if (cursor) {
    url.searchParams.set("cursor", cursor);
  }

  if (stepId) {
    url.searchParams.set("stepId", stepId);
  }

  if (mistakeId) {
    url.searchParams.set("mistakeId", mistakeId);
  }

  if (contextKind) {
    url.searchParams.set("contextKind", contextKind);
  }

  return url.toString();
}

export function questionUrl({
  connection,
  questionId,
}: {
  connection: LessonQuestionConnection;
  questionId: string;
}) {
  return new URL(`/v1/questions/${encodeURIComponent(questionId)}`, connection.apiUrl);
}

/** The answers' checks load with a request, so a page with an Ask button doesn't carry them. */
function loadChecks() {
  return safeAsync(() => import("./lesson-question-checks"));
}

async function getJsonHeaders(connection: LessonQuestionConnection) {
  return { ...(await connection.getHeaders()), "Content-Type": "application/json" };
}

export async function getLessonQuestionThreadRequest({
  connection,
  contextKind,
  cursor,
  mistakeId,
  signal,
  stepId,
  target,
}: {
  connection: LessonQuestionConnection;
  signal?: AbortSignal;
  target: TutorTarget;
} & GetLessonQuestionThreadInput): Promise<
  LessonQuestionApiResult<LessonQuestionThreadResource | null>
> {
  const checks = loadChecks();

  const { data: response, error } = await safeAsync(async () =>
    getConnectionFetch(connection)(
      questionsUrl({ connection, contextKind, cursor, mistakeId, stepId, target }),
      { cache: "no-store", headers: await connection.getHeaders(), signal },
    ),
  );

  if (error || !response) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  if (!response.ok) {
    return { error: await getApiError(response), status: "error" };
  }

  const { data: body, error: bodyError } = await safeAsync<unknown>(() => response.json());
  const { data: loaded } = await checks;
  const parsed = loaded?.lessonQuestionThreadResponseSchema.safeParse(body);

  if (bodyError || !parsed?.success) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  return { data: parsed.data, status: "success" };
}

export async function createLessonQuestionRequest({
  connection,
  input,
  target,
}: {
  connection: LessonQuestionConnection;
  input: CreateLessonQuestionInput;
  target: TutorTarget;
}): Promise<LessonQuestionApiResult<CreatedLessonQuestion>> {
  const checks = loadChecks();

  const { data: response, error } = await safeAsync(async () =>
    getConnectionFetch(connection)(questionsUrl({ connection, target }), {
      body: JSON.stringify(input),
      cache: "no-store",
      headers: await getJsonHeaders(connection),
      method: "POST",
    }),
  );

  if (error || !response) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  if (!response.ok) {
    return { error: await getApiError(response), status: "error" };
  }

  const { data: body, error: bodyError } = await safeAsync<unknown>(() => response.json());
  const { data: loaded } = await checks;
  const parsed = loaded?.createdLessonQuestionSchema.safeParse(body);

  if (bodyError || !parsed?.success) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  return { data: parsed.data, status: "success" };
}

export async function getLessonQuestionRequest({
  connection,
  questionId,
  signal,
}: {
  connection: LessonQuestionConnection;
  questionId: string;
  signal?: AbortSignal;
}): Promise<LessonQuestionApiResult<LessonQuestionResource>> {
  const url = questionUrl({ connection, questionId });

  const checks = loadChecks();

  const { data: response, error } = await safeAsync(async () =>
    getConnectionFetch(connection)(url, {
      cache: "no-store",
      headers: await connection.getHeaders(),
      signal,
    }),
  );

  if (error || !response) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  if (!response.ok) {
    return { error: await getApiError(response), status: "error" };
  }

  const { data: body, error: bodyError } = await safeAsync<unknown>(() => response.json());
  const { data: loaded } = await checks;
  const parsed = loaded?.lessonQuestionResourceSchema.safeParse(body);

  if (bodyError || !parsed?.success) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  return { data: parsed.data, status: "success" };
}

/** Applies or undoes a teaching change the buddy proposed; the answer is the change as it stands. */
export async function decideTeachingChangeRequest({
  changeId,
  connection,
  decision,
}: {
  changeId: string;
  connection: LessonQuestionConnection;
  decision: TeachingChangeDecision;
}): Promise<LessonQuestionApiResult<TeachingChangeAnswerView>> {
  const url = new URL(
    `/v1/teaching-changes/${encodeURIComponent(changeId)}/decisions`,
    connection.apiUrl,
  );

  const checks = loadChecks();

  const { data: response, error } = await safeAsync(async () =>
    getConnectionFetch(connection)(url, {
      body: JSON.stringify(decision),
      headers: await getJsonHeaders(connection),
      method: "POST",
    }),
  );

  if (error || !response) {
    return { error: { kind: "unknown" }, status: "error" };
  }

  if (!response.ok) {
    return { error: await getApiError(response), status: "error" };
  }

  const { data: body } = await safeAsync<unknown>(() => response.json());
  const { data: loaded } = await checks;
  const parsed = loaded?.teachingChangeAnswerSchema.safeParse(body);

  return parsed?.success
    ? { data: parsed.data, status: "success" }
    : { error: { kind: "unknown" }, status: "error" };
}

/** The fourth suggestion a lesson screen offers this learner; null keeps the comparison. */
export async function getLearnedSuggestionRequest({
  connection,
  signal,
  stepId,
}: {
  connection: LessonQuestionConnection;
  signal?: AbortSignal;
  stepId: string;
}): Promise<LearnedSuggestion | null> {
  const url = new URL(
    `/v1/library/steps/${encodeURIComponent(stepId)}/learned-suggestion`,
    connection.apiUrl,
  );

  const { data: response } = await safeAsync(async () =>
    getConnectionFetch(connection)(url, { headers: await connection.getHeaders(), signal }),
  );

  if (!response?.ok) {
    return null;
  }

  const [{ data: body }, { data: checks }] = await Promise.all([
    safeAsync<unknown>(() => response.json()),
    loadChecks(),
  ]);

  return checks?.learnedSuggestionSchema.nullable().safeParse(body).data ?? null;
}
