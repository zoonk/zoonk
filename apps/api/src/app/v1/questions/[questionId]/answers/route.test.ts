import { streamLessonQuestionAnswer } from "@zoonk/ai/tasks/lessons/lesson-question";
import { streamGoalTutorAnswer } from "@zoonk/ai/tasks/tutor/goal-tutor";
import { createCardTools } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { createLookUpTool } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import {
  claimLessonQuestionAnswer,
  completeLessonQuestionAnswer,
  failLessonQuestionAnswer,
  rememberLessonQuestionAnswer,
} from "@zoonk/core/lesson-questions/answer-lifecycle";
import { lookUpTutorData } from "@zoonk/core/lesson-questions/look-up-tutor-data";
import { offerTutorTool } from "@zoonk/core/lesson-questions/offer-tutor-tool";
import { proposeTutorPlanChange } from "@zoonk/core/lesson-questions/propose-tutor-plan-change";
import { type MemoryChange } from "@zoonk/core/memory/memory-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { isStepCount, simulateReadableStream, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { after } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { POST as postAnswer } from "./route";
import type * as NextServer from "next/server";

vi.mock("@zoonk/core/lesson-questions/propose-tutor-plan-change", () => ({
  proposeTutorPlanChange: vi.fn(),
}));

vi.mock("@zoonk/core/lesson-questions/offer-tutor-tool", () => ({ offerTutorTool: vi.fn() }));

vi.mock("@zoonk/core/lesson-questions/look-up-tutor-data", () => ({ lookUpTutorData: vi.fn() }));

vi.mock("next-intl/server", () => ({
  getExtracted:
    async () =>
    (message: string, values: Record<string, string> = {}) =>
      message.replaceAll(/\{(?<name>\w+)\}/gu, (_, name: string) => values[name] ?? ""),
}));

vi.mock("@zoonk/core/lesson-questions/answer-lifecycle", () => ({
  claimLessonQuestionAnswer: vi.fn(),
  completeLessonQuestionAnswer: vi.fn(),
  failLessonQuestionAnswer: vi.fn(),
  rememberLessonQuestionAnswer: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof NextServer>()),
  after: vi.fn(),
}));

const QUESTION_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";
const USER_ID = "019c9bd7-bf11-73cb-9cc8-fe3712981901";
const GOAL_ID = "019c9bd7-bf11-73cb-9cc8-fe3712981902";
const REPLACED_CHANGE_ID = "019c9bd7-bf11-73cb-9cc8-fe3712981903";
const LESSON_SNAPSHOT = { scope: { kind: "lesson" } };
const ANSWER = "A grounded answer";
const EMPTY_ANSWER_MESSAGE = "AI provider returned an empty lesson question answer";
const afterTasks: Promise<unknown>[] = [];

const providerStreamOf =
  (text: string): MockLanguageModelV4["doStream"] =>
  async () => ({
    stream: simulateReadableStream({
      chunks: [
        {
          id: "response-id",
          modelId: "openai/gpt-6-luna",
          timestamp: new Date("2026-09-04T12:00:00.000Z"),
          type: "response-metadata",
        },
        { id: "answer", type: "text-start" },
        { delta: text, id: "answer", type: "text-delta" },
        { id: "answer", type: "text-end" },
        {
          finishReason: { raw: undefined, unified: "stop" },
          type: "finish",
          usage: {
            inputTokens: { cacheRead: undefined, cacheWrite: undefined, noCache: 80, total: 80 },
            outputTokens: { reasoning: undefined, text: 12, total: 12 },
          },
        },
      ],
    }),
  });

const successfulProviderStream = providerStreamOf(ANSWER);

const PROVENANCE = {
  generatedAt: "2026-09-04T12:00:01.000Z",
  latencyMs: 900,
  model: "anthropic/claude-haiku-4.5",
  promptVersion: "prompt-version-test",
  provider: "anthropic",
  requestedModel: "openai/gpt-6-luna",
  runId: "run-answer-test",
  usage: {},
};

/** What `createAnswerStream` reports: whether any of the answer's words streamed. */
function watchWords() {
  const progress = { wroteWords: false };

  return {
    onChunk: ({ chunk }: { chunk: { text?: string; type: string } }) => {
      progress.wroteWords ||= chunk.type === "text-delta" && Boolean(chunk.text);
    },
    wroteWords: () => progress.wroteWords,
  };
}

function createTestGeneration(
  doStream: MockLanguageModelV4["doStream"] = successfulProviderStream,
) {
  const words = watchWords();

  const generation = streamText({
    model: new MockLanguageModelV4({ doStream, modelId: "openai/gpt-6-luna", provider: "gateway" }),
    onChunk: words.onChunk,
    onError: vi.fn(),
    prompt: "Test lesson question",
  });

  return { generation, provenance: Promise.resolve(PROVENANCE), wroteWords: words.wroteWords };
}

async function readUntil({
  read = "",
  reader,
  text,
}: {
  read?: string;
  reader: ReadableStreamDefaultReader<string>;
  text: string;
}): Promise<string> {
  if (read.includes(text)) {
    return read;
  }

  const { done, value } = await reader.read();

  if (done) {
    throw new Error(`The stream ended before ${text}`);
  }

  return readUntil({ read: read + value, reader, text });
}

const PROPOSED_CHANGE: PlanChangeView = {
  canApply: true,
  canUndo: false,
  createdAt: "2026-09-04T12:00:00.000Z",
  effect: { lessonsAdded: 0, lessonsRemoved: 4, topics: ["Redação"] },
  examDocument: "notice",
  id: "019c9bd7-bf11-73cb-9cc8-fe371298190d",
  kind: "edited",
  lessonsKnown: 0,
  officialDate: null,
  operations: [{ areas: ["Redação"], kind: "skipAreas" }],
  quote: "quote",
  reason: "Redação is out.",
  source: "planEdit",
  status: "proposed",
};

const STEP_USAGE = {
  inputTokens: { cacheRead: undefined, cacheWrite: undefined, noCache: 50, total: 50 },
  outputTokens: { reasoning: undefined, text: 6, total: 6 },
};

type ProviderStreamPart =
  Awaited<ReturnType<MockLanguageModelV4["doStream"]>>["stream"] extends ReadableStream<infer Part>
    ? Part
    : never;

const OFFERED_TEST = {
  chapterId: "019c9bd7-bf11-73cb-9cc8-fe371298190e",
  chapterTitle: "Citações diretas e autoria",
  goalId: "019c9bd7-bf11-73cb-9cc8-fe371298190f",
  kind: "chapterTest" as const,
  lessonsLeft: 6,
};

const OFFERED_MOCK = {
  access: "open" as const,
  goalId: "019c9bd7-bf11-73cb-9cc8-fe371298190f",
  kind: "mockExam" as const,
  subjects: ["Matemática"],
};

const MOCK_CALL: ProviderStreamPart = {
  input: JSON.stringify({ area: null, country: null, goal: null, tool: "mockExam", topic: null }),
  toolCallId: "call-mock",
  toolName: "offerAppTool",
  type: "tool-call",
};

const SECOND_STEP_WORDS: ProviderStreamPart[] = [
  { id: "answer", type: "text-start" as const },
  { delta: "Tap Apply to free your Saturdays.", id: "answer", type: "text-delta" as const },
  { id: "answer", type: "text-end" as const },
];

const SKIP_WRITING = {
  activities: null,
  aim: null,
  amount: null,
  areas: ["Redação"],
  bias: null,
  date: null,
  days: null,
  focus: null,
  fullCourse: null,
  kind: "skipAreas",
  lessons: null,
  mockCadence: null,
  off: null,
  start: null,
  until: null,
  words: null,
  writtenCadence: null,
} as const;

const ENTRIES = [{ kind: "skipAreas", result: "included" }] as const;

const CHANGE_AND_TEST_CALLS: ProviderStreamPart[] = [
  {
    input: JSON.stringify({ changes: [SKIP_WRITING] }),
    toolCallId: "call-1",
    toolName: "proposePlanChange",
    type: "tool-call",
  },
  {
    input: JSON.stringify({
      area: "Língua Inglesa",
      country: null,
      goal: null,
      tool: "chapterTest",
      topic: null,
    }),
    toolCallId: "call-2",
    toolName: "offerAppTool",
    type: "tool-call",
  },
];

function createGoalTutorGeneration({
  calls = CHANGE_AND_TEST_CALLS,
  links,
  lookUp,
  offerAppTool,
  proposePlanChange,
  intro = "Sure.",
  silent = false,
}: Parameters<typeof streamGoalTutorAnswer>[0] & {
  calls?: ProviderStreamPart[];
  intro?: string;
  silent?: boolean;
}) {
  const steps: ProviderStreamPart[][] = [
    [
      ...(silent
        ? []
        : [
            { id: "intro", type: "text-start" as const },
            { delta: intro, id: "intro", type: "text-delta" as const },
            { id: "intro", type: "text-end" as const },
          ]),
      ...calls,
      {
        finishReason: {
          raw: undefined,
          unified: calls.length > 0 ? ("tool-calls" as const) : ("stop" as const),
        },
        type: "finish" as const,
        usage: STEP_USAGE,
      },
    ],
    [
      ...(silent ? [] : SECOND_STEP_WORDS),
      {
        finishReason: { raw: undefined, unified: "stop" as const },
        type: "finish" as const,
        usage: STEP_USAGE,
      },
    ],
  ];

  const doStream: MockLanguageModelV4["doStream"] = async () => ({
    stream: simulateReadableStream({ chunks: steps.shift() ?? [] }),
  });

  const words = watchWords();

  const generation = streamText({
    model: new MockLanguageModelV4({
      doStream,
      modelId: "google/gemini-3.8-flash",
      provider: "gateway",
    }),
    onChunk: words.onChunk,
    onError: vi.fn(),
    prompt: "No studying on Saturdays",
    stopWhen: isStepCount(2),
    tools: {
      ...createCardTools({ offerAppTool, proposePlanChange }),
      lookUp: createLookUpTool({ links, lookUp }),
    },
  });

  return {
    generation,
    provenance: Promise.resolve(PROVENANCE),
    wroteWords: words.wroteWords,
  } as unknown as ReturnType<typeof streamGoalTutorAnswer>;
}

async function createAnswerResponse() {
  return postAnswer(new Request(`http://localhost/v1/questions/${QUESTION_ID}/answers`), {
    params: Promise.resolve({ questionId: QUESTION_ID }),
  });
}

describe("lesson question answer route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    afterTasks.length = 0;

    vi.mocked(after).mockImplementation((task) => {
      afterTasks.push(Promise.resolve(typeof task === "function" ? task() : task));
    });

    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID },
        contextSnapshot: LESSON_SNAPSHOT,
        learnerMemory: [],
        priorTurns: [],
        question: "Can you explain this?",
        questionId: QUESTION_ID,
        revision: 1,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(streamLessonQuestionAnswer).mockImplementation(() => createTestGeneration());

    vi.mocked(completeLessonQuestionAnswer).mockResolvedValue({ status: "updated" });

    vi.mocked(rememberLessonQuestionAnswer).mockResolvedValue([]);
  });

  it("streams UI message events and persists the completed answer", async () => {
    const response = await createAnswerResponse();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store, no-transform");
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(response.headers.get("x-vercel-ai-ui-message-stream")).toBe("v1");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(after).toHaveBeenCalledOnce();

    const body = await response.text();
    await Promise.all(afterTasks);

    expect(body).toContain(`"delta":"${ANSWER}"`);
    expect(body).toContain("data: [DONE]");

    expect(completeLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith({
      answer: ANSWER,
      finishReason: "stop",
      generatedAt: PROVENANCE.generatedAt,
      model: PROVENANCE.model,
      promptVersion: PROVENANCE.promptVersion,
      provider: PROVENANCE.provider,
      questionId: QUESTION_ID,
      revision: 1,
      runId: PROVENANCE.runId,
      shareAnswer: false,
    });
  });

  it("writes a shared answer without the learner's memory and saves it for everyone", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID },
        contextSnapshot: LESSON_SNAPSHOT,
        learnerMemory: [],
        priorTurns: [],
        question: "Explain this more simply",
        questionId: QUESTION_ID,
        revision: 1,
        shareAnswer: true,
      },
      status: "ready",
    } as never);

    const response = await createAnswerResponse();
    await response.text();
    await Promise.all(afterTasks);

    expect(streamLessonQuestionAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: { contentScope: "shared", distinctId: USER_ID },
        learnerMemory: [],
      }),
    );

    expect(completeLessonQuestionAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ questionId: QUESTION_ID, shareAnswer: true }),
    );

    expect(rememberLessonQuestionAnswer).not.toHaveBeenCalled();
  });

  it("writes for a practitioner when the claim says so", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID },
        contextSnapshot: LESSON_SNAPSHOT,
        learnerMemory: [],
        practitioner: true,
        priorTurns: [],
        question: "I want to go deeper",
        questionId: QUESTION_ID,
        revision: 1,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    const response = await createAnswerResponse();
    await response.text();
    await Promise.all(afterTasks);

    expect(streamLessonQuestionAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ practitioner: true }),
    );
  });

  it("finishes the answer once it's saved, then sends what it changed in memory", async () => {
    const fact = {
      category: "goals" as const,
      confidence: 0.9,
      createdAt: new Date("2026-09-04T12:00:00.000Z"),
      expiresAt: null,
      id: "019c9bd7-bf11-73cb-9cc8-fe371298190c",
      origin: "said" as const,
      sensitive: false,
      source: { id: QUESTION_ID, kind: "chat" as const },
      statement: "Preparing for a nursing exam",
      updatedAt: new Date("2026-09-04T12:00:00.000Z"),
    };

    const saving = Promise.withResolvers<null>();
    const memory = Promise.withResolvers<MemoryChange[]>();
    const order: string[] = [];

    vi.mocked(completeLessonQuestionAnswer).mockImplementation(async () => {
      await saving.promise;
      order.push("saved");
      return { planChange: null, status: "updated" as const };
    });

    vi.mocked(rememberLessonQuestionAnswer).mockReturnValue(memory.promise);

    const response = await createAnswerResponse();
    const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();

    if (!reader) {
      throw new Error("Expected a streamed answer body");
    }

    const reading = readUntil({ reader, text: '"type":"finish"' }).then((read) => {
      order.push("finish");
      return read;
    });

    await vi.waitFor(() => expect(completeLessonQuestionAnswer).toHaveBeenCalledOnce());
    saving.resolve(null);

    await expect(reading).resolves.toContain(`"delta":"${ANSWER}"`);
    expect(order).toStrictEqual(["saved", "finish"]);

    expect(rememberLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith({
      questionId: QUESTION_ID,
    });

    memory.resolve([{ action: "added", fact, previous: null }]);

    const afterFinish = await readUntil({ reader, text: "[DONE]" });
    await Promise.all(afterTasks);

    expect(afterFinish).toContain('"type":"data-memory"');
    expect(afterFinish).toContain('"statement":"Preparing for a nursing exam"');
  });

  it("keeps a saved answer done when memory can't learn from it", async () => {
    const sent = recordFailureReports();
    vi.mocked(rememberLessonQuestionAnswer).mockRejectedValue(new Error("Session store down"));

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    expect(body).toContain('"type":"finish"');
    expect(body).toContain("data: [DONE]");
    expect(body).not.toContain('"type":"data-memory"');
    expect(failLessonQuestionAnswer).not.toHaveBeenCalled();
    expect(sent).toStrictEqual([]);
  });

  it("finishes persistence after the response stream is canceled", async () => {
    const continueGeneration = Promise.withResolvers<null>();

    const controlledProviderStream: MockLanguageModelV4["doStream"] = async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ id: "answer", type: "text-start" });
          controller.enqueue({ delta: "Partial answer", id: "answer", type: "text-delta" });

          void continueGeneration.promise.then(() => {
            controller.enqueue({ delta: " completed", id: "answer", type: "text-delta" });
            controller.enqueue({ id: "answer", type: "text-end" });

            controller.enqueue({
              finishReason: { raw: undefined, unified: "stop" },
              type: "finish",
              usage: {
                inputTokens: {
                  cacheRead: undefined,
                  cacheWrite: undefined,
                  noCache: 10,
                  total: 10,
                },
                outputTokens: { reasoning: undefined, text: 4, total: 4 },
              },
            });

            controller.close();
          });
        },
      }),
    });

    vi.mocked(streamLessonQuestionAnswer).mockImplementation(() =>
      createTestGeneration(controlledProviderStream),
    );

    const response = await createAnswerResponse();
    const reader = response.body?.getReader();

    if (!reader) {
      throw new Error("Expected a streamed answer body");
    }

    await reader.read();
    await reader.cancel();

    expect(completeLessonQuestionAnswer).not.toHaveBeenCalled();

    continueGeneration.resolve(null);
    await Promise.all(afterTasks);

    expect(completeLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        answer: "Partial answer completed",
        questionId: QUESTION_ID,
        revision: 1,
      }),
    );
  });

  it("reports an exhausted provider failure once, marked retryable, without logging request content", async () => {
    const sent = recordFailureReports();
    const logged = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")];

    const providerError = Object.assign(new Error("Provider failed"), {
      requestBodyValues: { prompt: "private lesson and learner question" },
    });

    const failedProviderStream: MockLanguageModelV4["doStream"] = async () => ({
      stream: simulateReadableStream({ chunks: [{ error: providerError, type: "error" }] }),
    });

    vi.mocked(streamLessonQuestionAnswer).mockImplementation(() =>
      createTestGeneration(failedProviderStream),
    );

    const response = await createAnswerResponse();

    await expect(response.text()).rejects.toThrow(EMPTY_ANSWER_MESSAGE);

    await Promise.all(afterTasks);

    expect(sent).toStrictEqual([
      {
        error: new Error(EMPTY_ANSWER_MESSAGE),
        key: undefined,
        operation: "Tutor answer failed",
        tags: undefined,
      },
    ]);

    expect(logged.flatMap((spy): unknown[] => spy.mock.calls.flat())).not.toContain(providerError);

    expect(failLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith({
      answerShown: false,
      questionId: QUESTION_ID,
      revision: 1,
    });
  });

  it.each(["notFound", "stale", "unauthorized"] as const)(
    "marks the answer retryable without a report when completion persistence returns %s",
    async (status) => {
      const sent = recordFailureReports();
      vi.mocked(completeLessonQuestionAnswer).mockResolvedValue({ status });
      const response = await createAnswerResponse();

      await expect(response.text()).rejects.toThrow(
        `Lesson question answer was not persisted: ${status}`,
      );

      await Promise.all(afterTasks);

      expect(sent).toStrictEqual([]);

      expect(failLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith({
        answerShown: true,
        questionId: QUESTION_ID,
        revision: 1,
      });
    },
  );

  it("streams the plan change the buddy proposed beside a feature's card and saves the words of both steps", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "No studying on Saturdays",
        questionId: QUESTION_ID,
        revision: 2,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(proposeTutorPlanChange).mockResolvedValue({
      cautions: [],
      change: PROPOSED_CHANGE,
      entries: [...ENTRIES],
      replaced: [REPLACED_CHANGE_ID],
      status: "proposed",
    });

    vi.mocked(offerTutorTool).mockResolvedValue({ offer: OFFERED_TEST, status: "offered" });
    const modelRead: unknown[] = [];

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({
        ...input,
        offerAppTool: async (offer) => {
          const result = await input.offerAppTool(offer);
          modelRead.push(result);
          return result;
        },
        proposePlanChange: async (request) => {
          const result = await input.proposePlanChange(request);
          modelRead.push(result);
          return result;
        },
      }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    expect(streamLessonQuestionAnswer).not.toHaveBeenCalled();

    expect(streamGoalTutorAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: { contentScope: "personal", distinctId: USER_ID, goalId: GOAL_ID },
      }),
    );

    expect(proposeTutorPlanChange).toHaveBeenCalledExactlyOnceWith({
      questionId: QUESTION_ID,
      requests: [SKIP_WRITING],
      revision: 2,
    });

    expect(offerTutorTool).toHaveBeenCalledOnce();
    expect(modelRead).toHaveLength(2);

    expect(modelRead[0]).toStrictEqual({
      cautions: [],
      changes: "Redação left out of the plan",
      effect: { lessonCount: { count: 4, kind: "fewer" }, topics: ["Redação"] },
      entries: ENTRIES,
      officialExamDate: null,
      status: "proposed",
    });

    expect(body).toContain('"type":"data-plan-change"');

    expect(body).toContain(
      `{"data":{"ids":["${REPLACED_CHANGE_ID}"]},"type":"data-plan-changes-replaced"}`,
    );

    expect(body).toContain('"type":"data-tool-offer"');
    expect(body).not.toContain('"type":"tool-');
    expect(body).toContain(String.raw`"delta":"\n\n"`);

    expect(completeLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        answer: "Sure.\n\nTap Apply to free your Saturdays.",
        questionId: QUESTION_ID,
        revision: 2,
      }),
    );
  });

  it("sends only the chunk types v2.13.0 of the apps was built to read, in its order", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "No studying on Saturdays",
        questionId: QUESTION_ID,
        revision: 2,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(proposeTutorPlanChange).mockResolvedValue({
      cautions: [],
      change: PROPOSED_CHANGE,
      entries: [...ENTRIES],
      replaced: [REPLACED_CHANGE_ID],
      status: "proposed",
    });

    vi.mocked(offerTutorTool).mockResolvedValue({ offer: OFFERED_TEST, status: "offered" });
    vi.mocked(streamGoalTutorAnswer).mockImplementation(createGoalTutorGeneration);

    vi.mocked(rememberLessonQuestionAnswer).mockResolvedValue([
      { action: "removed", fact: null } as never,
    ]);

    const response = await createAnswerResponse();
    const body = await response.text();
    const frames = body.split("\n\n").filter(Boolean);
    await Promise.all(afterTasks);

    expect(frames.at(-1)).toBe("data: [DONE]");

    const chunks = frames
      .slice(0, -1)
      .map((frame) =>
        z
          .looseObject({ delta: z.string().optional(), type: z.string() })
          .parse(JSON.parse(frame.replace(/^data: /u, ""))),
      );

    expect(
      chunks.filter(({ type }) => type === "text-delta").every(({ delta }) => delta !== undefined),
    ).toBe(true);

    expect(chunks.map(({ type }) => type)).toStrictEqual([
      "start",
      "start-step",
      "text-start",
      "text-delta",
      "text-end",
      "data-plan-change",
      "data-plan-changes-replaced",
      "data-tool-offer",
      "finish-step",
      "start-step",
      "text-start",
      "text-delta",
      "text-delta",
      "text-end",
      "finish-step",
      "data-saved-answer",
      "finish",
      "data-memory",
    ]);
  });

  it("shows the plan change beside a feature the model offered first", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { language: "en", scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "I want a mock exam, and no studying on Saturdays",
        questionId: QUESTION_ID,
        revision: 6,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(proposeTutorPlanChange).mockResolvedValue({
      cautions: [],
      change: PROPOSED_CHANGE,
      entries: [...ENTRIES],
      replaced: [],
      status: "proposed",
    });

    vi.mocked(offerTutorTool).mockResolvedValue({ offer: OFFERED_MOCK, status: "offered" });

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({
        ...input,
        calls: [MOCK_CALL, ...CHANGE_AND_TEST_CALLS.slice(0, 1)],
      }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    expect(offerTutorTool).toHaveBeenCalledOnce();
    expect(proposeTutorPlanChange).toHaveBeenCalledOnce();
    expect(body).toContain('"type":"data-plan-change"');
    expect(body).toContain('"type":"data-tool-offer"');
  });

  it("saves a buddy answer with only the links it was given, and sends it as saved before it finishes", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { language: "en", scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "Where do I turn sounds off?",
        questionId: QUESTION_ID,
        revision: 3,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    const written =
      "Open [Settings](/settings), not [this site](https://example.com) or [a challenge](/challenge/0199a8f2-6a1e-7c3d-9b0a-1d2e3f4a5b6c).";

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({ ...input, calls: [], intro: written }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    const saved = "Open [Settings](/settings), not this site or a challenge.";

    expect(completeLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ answer: saved, questionId: QUESTION_ID, revision: 3 }),
    );

    const savedPart = JSON.stringify({ data: { answer: saved }, type: "data-saved-answer" });

    expect(body).toContain(savedPart);
    expect(body.indexOf(savedPart)).toBeGreaterThan(body.indexOf("this site"));
    expect(body.indexOf(savedPart)).toBeLessThan(body.indexOf('"type":"finish"'));
  });

  it("saves a lesson tutor's answer with its web links only: it's given no app link to keep", async () => {
    vi.mocked(streamLessonQuestionAnswer).mockImplementation(() =>
      createTestGeneration(
        providerStreamOf("See [the chapter](/plan/basics) or [the source](https://example.com)."),
      ),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    const saved = "See the chapter or [the source](https://example.com).";

    expect(completeLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ answer: saved }),
    );

    expect(body).toContain(JSON.stringify({ data: { answer: saved }, type: "data-saved-answer" }));
  });

  it("confirms in words what a buddy that only acted put under its answer, and saves it", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { language: "en", scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "No studying on Saturdays, and is my English too basic?",
        questionId: QUESTION_ID,
        revision: 3,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(proposeTutorPlanChange).mockResolvedValue({
      cautions: [],
      change: PROPOSED_CHANGE,
      entries: [...ENTRIES],
      replaced: [],
      status: "proposed",
    });

    vi.mocked(offerTutorTool).mockResolvedValue({ offer: OFFERED_TEST, status: "offered" });

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({ ...input, silent: true }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    const confirmation =
      "I’ve put the change to your plan below. Nothing changes until you apply it.\n\nBelow is a short test on Citações diretas e autoria: passing it skips the lessons you already know.";

    expect(body).toContain('"type":"data-plan-change"');
    expect(body).toContain('"type":"data-tool-offer"');
    expect(body).toContain(JSON.stringify(confirmation).slice(1, -1));
    expect(body.indexOf("I've put the change")).toBeLessThan(body.indexOf('"type":"finish"'));
    expect(failLessonQuestionAnswer).not.toHaveBeenCalled();

    expect(completeLessonQuestionAnswer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ answer: confirmation, questionId: QUESTION_ID, revision: 3 }),
    );
  });

  it.each([
    {
      core: { offer: OFFERED_MOCK, status: "offered" as const },
      plan: "in the learner's plan: open",
      read: { offered: { subjects: ["Matemática"] }, status: "offered", tool: "mockExam" },
      sent: true,
    },
    {
      core: {
        offer: { ...OFFERED_MOCK, access: "plusRequired" as const },
        status: "offered" as const,
      },
      plan: "not in the learner's plan: locked, never hidden",
      read: {
        offered: { subjects: ["Matemática"] },
        plusRequired: true,
        status: "offered",
        tool: "mockExam",
      },
      sent: true,
    },
    {
      core: { reason: "noMock" as const, status: "unavailable" as const },
      plan: "nothing to build one from yet: no card",
      read: { reason: "noMock", status: "unavailable", tool: "mockExam" },
      sent: false,
    },
  ])("offers a mock exam $plan", async ({ core, read, sent }) => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { language: "en", scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "I want to practice with a mock exam",
        questionId: QUESTION_ID,
        revision: 4,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(offerTutorTool).mockResolvedValue(core);
    const modelRead: unknown[] = [];

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({
        ...input,
        calls: [MOCK_CALL],
        offerAppTool: async (offer) => {
          const result = await input.offerAppTool(offer);
          modelRead.push(result);
          return result;
        },
      }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    expect(offerTutorTool).toHaveBeenCalledExactlyOnceWith({
      area: null,
      country: null,
      goalWords: null,
      questionId: QUESTION_ID,
      revision: 4,
      tool: "mockExam",
      topic: null,
    });

    expect(modelRead).toStrictEqual([read]);

    expect(body.includes('"type":"data-tool-offer"')).toBe(sent);
    expect(body.includes('"kind":"mockExam"')).toBe(sent);
  });

  it("starts a new goal with the learner's words and keeps one card per message", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { language: "en", scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "I also want to learn the guitar. Is Yousician good?",
        questionId: QUESTION_ID,
        revision: 5,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(offerTutorTool).mockResolvedValue({
      offer: { access: "open", course: null, goal: "Learn to play the guitar", kind: "startGoal" },
      status: "offered",
    });

    const modelRead: unknown[] = [];

    const startGoalCall: ProviderStreamPart = {
      input: JSON.stringify({
        area: null,
        country: null,
        goal: "Learn to play the guitar",
        tool: "startGoal",
        topic: "Guitar",
      }),
      toolCallId: "call-goal",
      toolName: "offerAppTool",
      type: "tool-call",
    };

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({
        ...input,
        calls: [startGoalCall, MOCK_CALL],
        offerAppTool: async (offer) => {
          const result = await input.offerAppTool(offer);
          modelRead.push(result);
          return result;
        },
      }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    expect(offerTutorTool).toHaveBeenCalledExactlyOnceWith({
      area: null,
      country: null,
      goalWords: "Learn to play the guitar",
      questionId: QUESTION_ID,
      revision: 5,
      tool: "startGoal",
      topic: "Guitar",
    });

    expect(modelRead).toStrictEqual([{ offered: {}, status: "offered", tool: "startGoal" }]);

    expect(body).toContain('"kind":"startGoal"');
    expect(body).not.toContain('"kind":"mockExam"');
  });

  it("answers a question from a chapter inside a goal as the buddy, with the plan and the chapter", async () => {
    const chapter = { chapter: { title: "Research methods" }, scope: { kind: "chapter" } };
    const snapshot = { language: "pt", scope: { kind: "plan" }, screen: chapter };

    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: snapshot,
        learnerMemory: [],
        priorTurns: [],
        question: "Dá para começar o estudo de caso já?",
        questionId: QUESTION_ID,
        revision: 1,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({ ...input, calls: [] }),
    );

    const response = await createAnswerResponse();
    await response.text();
    await Promise.all(afterTasks);

    expect(streamLessonQuestionAnswer).not.toHaveBeenCalled();

    expect(streamGoalTutorAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: { contentScope: "personal", distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: snapshot,
      }),
    );
  });

  it("writes a lesson screen's shared answer from the screen alone, never the learner's plan", async () => {
    const snapshot = { language: "pt", scope: { kind: "plan" }, screen: LESSON_SNAPSHOT };

    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: snapshot,
        learnerMemory: [],
        priorTurns: [],
        question: "Explain this more simply",
        questionId: QUESTION_ID,
        revision: 1,
        shareAnswer: true,
      },
      status: "ready",
    } as never);

    const response = await createAnswerResponse();
    await response.text();
    await Promise.all(afterTasks);

    expect(streamGoalTutorAnswer).not.toHaveBeenCalled();

    expect(streamLessonQuestionAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: { contentScope: "shared", distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: LESSON_SNAPSHOT,
      }),
    );
  });

  it("keeps what the buddy looked up on the server and tells the model what it found", async () => {
    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { language: "pt", scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "como estou em constitucional?",
        questionId: QUESTION_ID,
        revision: 3,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    const found = {
      status: "found" as const,
      subjects: [
        {
          answers: { right: 18, total: 30 },
          chapters: [],
          lessonsStudied: 4,
          lessonsTestedOut: 0,
          lessonsTotal: 22,
          moreChapters: 0,
          name: "Direito Constitucional private-progress",
          nextDate: null,
          openMistakes: 5,
          topics: 15,
          topicsStudied: 3,
        },
      ],
      what: "subjectProgress" as const,
    };

    vi.mocked(lookUpTutorData).mockResolvedValue(found);
    const modelRead: unknown[] = [];

    const lookUpCall: ProviderStreamPart = {
      input: JSON.stringify({
        area: "Direito Constitucional",
        query: null,
        what: "subjectProgress",
      }),
      toolCallId: "call-lookup",
      toolName: "lookUp",
      type: "tool-call",
    };

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({
        ...input,
        calls: [lookUpCall],
        lookUp: async (request) => {
          const result = await input.lookUp(request);
          modelRead.push(result);
          return result;
        },
      }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    expect(lookUpTutorData).toHaveBeenCalledExactlyOnceWith({
      area: "Direito Constitucional",
      query: null,
      questionId: QUESTION_ID,
      revision: 3,
      what: "subjectProgress",
    });

    expect(modelRead).toStrictEqual([found]);
    expect(body).not.toContain("private-progress");
    expect(body).not.toContain('"type":"tool-');
  });

  it("tells the model a lookup failed and still answers, without showing the error", async () => {
    const sent = recordFailureReports();

    vi.mocked(claimLessonQuestionAnswer).mockResolvedValue({
      claim: {
        analytics: { distinctId: USER_ID, goalId: GOAL_ID },
        contextSnapshot: { language: "pt", scope: { kind: "plan" } },
        learnerMemory: [],
        priorTurns: [],
        question: "o que o edital cobra?",
        questionId: QUESTION_ID,
        revision: 4,
        shareAnswer: false,
      },
      status: "ready",
    } as never);

    vi.mocked(lookUpTutorData).mockRejectedValue(new Error("connection reset private-detail"));
    const modelRead: unknown[] = [];

    vi.mocked(streamGoalTutorAnswer).mockImplementation((input) =>
      createGoalTutorGeneration({
        ...input,
        calls: [
          {
            input: JSON.stringify({ area: null, query: null, what: "noticeTopics" }),
            toolCallId: "call-lookup",
            toolName: "lookUp",
            type: "tool-call",
          },
        ],
        lookUp: async (request) => {
          const result = await input.lookUp(request);
          modelRead.push(result);
          return result;
        },
      }),
    );

    const response = await createAnswerResponse();
    const body = await response.text();
    await Promise.all(afterTasks);

    expect(modelRead).toStrictEqual([
      { reason: "error", status: "unavailable", what: "noticeTopics" },
    ]);

    expect(sent).toStrictEqual([]);

    expect(body).not.toContain("private-detail");
    expect(completeLessonQuestionAnswer).toHaveBeenCalledOnce();
  });
});
