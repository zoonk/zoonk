import {
  type CreateLessonQuestionInput,
  type LessonQuestionResource,
  type LessonScreenSuggestion,
  createLessonQuestionInputSchema,
} from "@zoonk/core/lesson-questions/contract";
import { httpStatus } from "@zoonk/utils/http-status";
import { type LessonQuestionConnection } from "./lesson-question-api";

function isInScope({ question, url }: { question: LessonQuestionResource; url: URL }) {
  const stepId = url.searchParams.get("stepId");
  const contextKind = url.searchParams.get("contextKind");

  if (stepId && (!("stepId" in question.context) || question.context.stepId !== stepId)) {
    return false;
  }

  return !contextKind || question.context.kind === contextKind;
}

/** @internal The player's test API stub stores questions the same way. */
export function getContextSummary(
  context: CreateLessonQuestionInput["context"],
): LessonQuestionResource["context"] {
  if (context.kind === "item") {
    return { answered: context.answered, kind: context.kind };
  }

  if (context.kind !== "step" && context.kind !== "answer") {
    return { kind: context.kind };
  }

  return { kind: context.kind, stepId: context.stepId, stepNumber: context.stepNumber };
}

/** @internal The player's test API stub reads a thread the same way. */
export function getThreadPage({
  pageSize,
  questions,
  url,
}: {
  pageSize: number | undefined;
  questions: LessonQuestionResource[];
  url: URL;
}) {
  const inScope = questions.filter((question) => isInScope({ question, url }));
  const cursor = url.searchParams.get("cursor");
  const cursorIndex = cursor ? inScope.findIndex((question) => question.id === cursor) : -1;
  const pageEnd = cursorIndex >= 0 ? cursorIndex : inScope.length;
  const pageStart = pageSize ? Math.max(0, pageEnd - pageSize) : 0;
  const page = inScope.slice(pageStart, pageEnd);
  const hasMore = pageStart > 0;

  return { hasMore, nextCursor: hasMore ? (page[0]?.id ?? null) : null, questions: page };
}

/** What an example tutor says: a prepared answer to each suggestion, and one to anything typed. */
export type ExampleTutorAnswers = {
  suggestions: Record<LessonScreenSuggestion, string>;
  typed: string;
};

const QUESTION_PATH = /^\/v1\/questions\/(?<questionId>[^/]+)(?<answers>\/answers)?$/u;

const ANSWER_STREAM_HEADERS = {
  "Cache-Control": "no-cache",
  "Content-Type": "text/event-stream",
  "x-vercel-ai-ui-message-stream": "v1",
};

function answerStream(answer: string) {
  const events = [
    { type: "start" },
    { id: "answer", type: "text-start" },
    { delta: answer, id: "answer", type: "text-delta" },
    { id: "answer", type: "text-end" },
    { type: "finish" },
  ];

  const body = [...events.map((event) => JSON.stringify(event)), "[DONE]"]
    .map((data) => `data: ${data}\n\n`)
    .join("");

  return new Response(body, { headers: ANSWER_STREAM_HEADERS, status: 200 });
}

/**
 * A tutor that answers on the device with words the host already has: no request leaves the page and
 * nothing is saved.
 */
export function getPreparedTutorConnection(
  answerTo: (asked: Pick<CreateLessonQuestionInput, "context" | "suggestion">) => string,
): LessonQuestionConnection {
  const threadId = crypto.randomUUID();
  const asked: { answer: string; question: LessonQuestionResource }[] = [];

  function find(questionId: string) {
    return asked.find((entry) => entry.question.id === questionId);
  }

  async function create(request: Request) {
    const input = createLessonQuestionInputSchema.parse(await request.json());
    const createdAt = new Date().toISOString();

    const question: LessonQuestionResource = {
      answer: null,
      context: getContextSummary(input.context),
      createdAt,
      figure: null,
      id: crypto.randomUUID(),
      planChange: null,
      question: input.question,
      status: "pending",
      teachingChange: null,
      toolOffer: null,
      updatedAt: createdAt,
    };

    asked.push({ answer: answerTo(input), question });

    return Response.json(
      { ...question, missionMoment: null, onboardingMissions: null },
      { status: 201 },
    );
  }

  function answer(questionId: string) {
    const entry = find(questionId);

    if (!entry) {
      return Response.json(null, { status: httpStatus.notFound });
    }

    entry.question = { ...entry.question, answer: entry.answer, status: "completed" };
    return answerStream(entry.answer);
  }

  function thread(url: URL) {
    const questions = asked.map((entry) => entry.question);

    return Response.json(
      questions.length === 0
        ? null
        : {
            id: threadId,
            lessonId: null,
            ...getThreadPage({ pageSize: undefined, questions, url }),
          },
    );
  }

  const exampleFetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const match = QUESTION_PATH.exec(url.pathname);
    const questionId = match?.groups?.questionId;

    if (!questionId) {
      return request.method === "POST" ? create(request) : thread(url);
    }

    if (match.groups?.answers) {
      return answer(questionId);
    }

    const entry = find(questionId);

    return entry
      ? Response.json(entry.question)
      : Response.json(null, { status: httpStatus.notFound });
  };

  return {
    apiUrl: "https://tutor.example",
    fetch: exampleFetch,
    getHeaders: () => Promise.resolve({}),
  };
}

/** For a lesson nobody signed in to, such as an example on a public page. */
export function getExampleTutorConnection(answers: ExampleTutorAnswers): LessonQuestionConnection {
  return getPreparedTutorConnection(({ suggestion }) =>
    suggestion ? answers.suggestions[suggestion] : answers.typed,
  );
}
