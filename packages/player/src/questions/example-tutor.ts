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

type StreamPart = { type: string } & Record<string, string>;

const FIRST_PARTS: StreamPart[] = [{ type: "start" }, { id: "answer", type: "text-start" }];
const LAST_PARTS: StreamPart[] = [{ id: "answer", type: "text-end" }, { type: "finish" }];

function toEvent(part: StreamPart): string {
  return `data: ${JSON.stringify(part)}\n\n`;
}

/** The words as they come, in the stream the chat reads. `onEnd` gets the whole answer. */
function streamAnswer(words: ReadableStream<string>, onEnd: (answer: string) => void): Response {
  let answer = "";

  const events = words.pipeThrough(
    new TransformStream<string, string>({
      flush: (controller) => {
        onEnd(answer);
        controller.enqueue(`${LAST_PARTS.map((part) => toEvent(part)).join("")}data: [DONE]\n\n`);
      },
      start: (controller) => {
        controller.enqueue(FIRST_PARTS.map((part) => toEvent(part)).join(""));
      },
      transform: (delta, controller) => {
        answer += delta;
        controller.enqueue(toEvent({ delta, id: "answer", type: "text-delta" }));
      },
    }),
  );

  return new Response(events.pipeThrough(new TextEncoderStream()), {
    headers: ANSWER_STREAM_HEADERS,
    status: 200,
  });
}

/** An answer said before this one, so a follow-up is understood. */
type EarlierAnswer = { answer: string; question: string };

/**
 * A tutor whose talk lives on the page: nothing is saved, and it's gone with the page. `answerTo` streams the words,
 * or answers with a failed response, which the chat shows and lets somebody send again.
 */
export function getPageTutorConnection(
  answerTo: (
    asked: CreateLessonQuestionInput,
    earlier: EarlierAnswer[],
  ) => Promise<ReadableStream<string> | Response>,
): LessonQuestionConnection {
  const threadId = crypto.randomUUID();
  const asked: { input: CreateLessonQuestionInput; question: LessonQuestionResource }[] = [];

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

    asked.push({ input, question });

    return Response.json(
      { ...question, missionMoment: null, onboardingMissions: null },
      { status: 201 },
    );
  }

  async function answer(questionId: string) {
    const entry = find(questionId);

    if (!entry) {
      return Response.json(null, { status: httpStatus.notFound });
    }

    const earlier = asked.flatMap(({ question }) =>
      question.answer ? [{ answer: question.answer, question: question.question }] : [],
    );

    const words = await answerTo(entry.input, earlier);

    return words instanceof Response
      ? words
      : streamAnswer(words, (said) => {
          entry.question = { ...entry.question, answer: said, status: "completed" };
        });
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

  const pageFetch: typeof fetch = async (input, init) => {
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
    fetch: pageFetch,
    getHeaders: () => Promise.resolve({}),
  };
}

/** A tutor that answers on the device with words the host already has: no request leaves the page. */
export function getPreparedTutorConnection(
  answerTo: (asked: Pick<CreateLessonQuestionInput, "context" | "suggestion">) => string,
): LessonQuestionConnection {
  return getPageTutorConnection((asked) =>
    Promise.resolve(
      new ReadableStream<string>({
        start(controller) {
          controller.enqueue(answerTo(asked));
          controller.close();
        },
      }),
    ),
  );
}

/** For a lesson nobody signed in to, such as an example on a public page. */
export function getExampleTutorConnection(answers: ExampleTutorAnswers): LessonQuestionConnection {
  return getPreparedTutorConnection(({ suggestion }) =>
    suggestion ? answers.suggestions[suggestion] : answers.typed,
  );
}
