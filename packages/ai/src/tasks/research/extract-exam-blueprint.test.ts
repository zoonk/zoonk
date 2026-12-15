import { generateText, streamText } from "ai";
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { isTimeoutError } from "../../evaluate/evaluation-timeout";
import { captureAiGeneration } from "../../provenance/ai-generation-sink";
import { extractExamBlueprint } from "./extract-exam-blueprint";
import type * as Ai from "ai";

vi.mock("../../provenance/ai-generation-sink", () => ({ captureAiGeneration: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./extract-exam-blueprint.prompt.md", () => ({ default: "Read the exam's documents." }));
vi.mock("./extract-question-formats.prompt.md", () => ({ default: "List the formats." }));
vi.mock("./find-written-task-subjects.prompt.md", () => ({ default: "Tie tasks to subjects." }));
vi.mock("./read-written-grading.prompt.md", () => ({ default: "Read how answers are marked." }));
vi.mock("./read-subject-topics.prompt.md", () => ({ default: "Copy one subject's topics." }));

vi.mock("./extract-exam-blueprint-reading-again.prompt.md", () => ({
  default: "Include what LEFT_OUT lists.",
}));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof Ai>()),
  generateText: vi.fn(),
  streamText: vi.fn(),
}));

const notice = {
  file: null,
  images: [],
  text: "Edital nº 1: a prova objetiva terá 120 questões.",
  title: "Edital",
  url: "https://example.gov.br/edital.pdf",
};

function failedStream(error: Error): ReturnType<typeof streamText> {
  const failed = Promise.reject(error);
  failed.catch(() => null);

  return {
    finalStep: failed,
    finishReason: Promise.resolve("error"),
    output: failed,
    steps: failed,
    usage: failed,
  } as unknown as ReturnType<typeof streamText>;
}

const USAGE = {
  inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 10, total: 10 },
  outputTokens: { reasoning: 0, text: 10, total: 10 },
};

function readSubject(name: string) {
  return {
    choiceGroup: null,
    group: "Conhecimentos básicos",
    name,
    onlyFor: [],
    otherGroups: [],
    partOf: null,
    passages: [{ document: 1, passage: name }],
    questions: 60,
    shortName: name,
    weight: null,
  };
}

const reading = {
  choiceGroups: [],
  dates: [],
  edition: {
    oneDatePerCandidate: false,
    passages: [],
    questionCount: 120,
    timeZone: null,
    year: 2026,
  },
  mock: null,
  reusePolicy: { document: null, passage: null, pastQuestions: "unknown" },
  rules: [],
  subjects: [readSubject("Língua Portuguesa"), readSubject("Direito Constitucional")],
  testedLanguage: null,
  topicFrequency: [],
};

const topicsBySubject: Record<string, string[]> = {
  "Direito Constitucional": ["1 Constituição", "2 Direitos fundamentais"],
  "Língua Portuguesa": ["1 Compreensão de textos", "2 Ortografia"],
};

async function answerReading(raw?: string): Promise<void> {
  const model = new MockLanguageModelV4({
    doStream: {
      stream: convertArrayToReadableStream([
        { id: "answer", type: "text-start" as const },
        { delta: JSON.stringify(reading), id: "answer", type: "text-delta" as const },
        { id: "answer", type: "text-end" as const },
        {
          finishReason: raw
            ? { raw, unified: "content-filter" as const }
            : { raw: "stop", unified: "stop" as const },
          type: "finish" as const,
          usage: USAGE,
        },
      ]),
    },
  });

  const actual = await vi.importActual<typeof Ai>("ai");
  vi.mocked(streamText).mockImplementation((options) => actual.streamText({ ...options, model }));
}

function promptText(prompt: Parameters<typeof generateText>[0]["prompt"]): string {
  if (!Array.isArray(prompt)) {
    return prompt ?? "";
  }

  return prompt
    .flatMap((message) =>
      typeof message.content === "string"
        ? [message.content]
        : message.content.flatMap((part) => (part.type === "text" ? [part.text] : [])),
    )
    .join("\n");
}

function askedSubject(prompt: Parameters<typeof generateText>[0]["prompt"]): string | undefined {
  return /name="SUBJECT">\n(?<name>[^(\n]+)/u.exec(promptText(prompt))?.groups?.name?.trim();
}

const choiceFormat = {
  count: { per: "exam", unit: "questions", value: 120 },
  countPassage: null,
  description: "Cinco alternativas, uma correta.",
  document: 1,
  entry: null,
  kind: "multipleChoice",
  markingPassage: null,
  options: 5,
  partialCredit: null,
  passage: "a prova objetiva terá 120 questões",
  sections: ["Conhecimentos básicos"],
  select: null,
};

function answerFor(options: Parameters<typeof generateText>[0]) {
  if (options.instructions === "List the formats.") {
    return { formats: [choiceFormat] };
  }

  const topics = topicsBySubject[askedSubject(options.prompt) ?? ""];
  return topics ? { matrix: [], topicHeadings: [], topics } : null;
}

/** Answers each subject's topics read and the formats read; every other read fails. */
async function answerTopicReads(): Promise<void> {
  const actual = await vi.importActual<typeof Ai>("ai");

  vi.mocked(generateText).mockImplementation((options) => {
    const answer = answerFor(options);

    if (!answer) {
      return Promise.reject(new Error("Not a topics or formats read"));
    }

    const model = new MockLanguageModelV4({
      doGenerate: {
        content: [{ text: JSON.stringify(answer), type: "text" }],
        finishReason: { raw: "stop", unified: "stop" },
        usage: USAGE,
        warnings: [],
      },
    });

    return actual.generateText({ ...options, model });
  });
}

function readFailing(corrections?: Parameters<typeof extractExamBlueprint>[0]["corrections"]) {
  return extractExamBlueprint({
    corrections,
    documents: [notice],
    exam: "PF, Agente",
    useFallback: false,
  }).catch(() => null);
}

describe(extractExamBlueprint, () => {
  it.each(["RECITATION", "SAFETY"])(
    "records a paid %s stop even with a parseable answer",
    async (reason) => {
      await answerReading(reason);
      vi.mocked(streamText).mockClear();

      await expect(
        extractExamBlueprint({ documents: [notice], exam: "PF", readFollowUps: false }),
      ).rejects.toMatchObject({ rawFinishReason: reason });

      expect(streamText).toHaveBeenCalledOnce();

      expect(captureAiGeneration).toHaveBeenLastCalledWith(
        expect.objectContaining({
          failed: true,
          provenance: expect.objectContaining({
            usage: expect.objectContaining({ outputTokens: 10 }),
          }),
        }),
      );
    },
  );

  it("reports a reading whose deadline ran out while the provider's retries waited as a timeout", async () => {
    // The reading's own deadline (`timeout`) ending a retry's wait: the AI SDK throws an
    // AbortError, which a workflow step takes for a cancellation and never retries.
    const aborted = new DOMException("Delay was aborted", "AbortError");

    vi.mocked(streamText).mockImplementation((options) => {
      void options.onError?.({ error: aborted });
      return failedStream(aborted);
    });

    vi.mocked(generateText).mockRejectedValue(new Error("The narrow read failed too"));

    const thrown = await extractExamBlueprint({ documents: [notice], exam: "PF, Agente" }).catch(
      (error: unknown) => error,
    );

    expect(isTimeoutError(thrown)).toBe(true);
  });

  it("keeps any other failure as the provider reported it", async () => {
    const refused = new Error("The provider refused the request");

    vi.mocked(streamText).mockImplementation((options) => {
      void options.onError?.({ error: refused });
      return failedStream(refused);
    });

    await expect(
      extractExamBlueprint({ documents: [notice], exam: "PF, Agente", useFallback: false }),
    ).rejects.toBe(refused);
  });

  it("reads each subject's topics on their own, so a long syllabus never cuts the reading off", async () => {
    await answerReading();
    await answerTopicReads();

    const { data } = await extractExamBlueprint({ documents: [notice], exam: "PF, Agente" });

    expect(data.subjects.map(({ name, topics }) => ({ name, topics }))).toStrictEqual([
      { name: "Língua Portuguesa", topics: topicsBySubject["Língua Portuguesa"] },
      { name: "Direito Constitucional", topics: topicsBySubject["Direito Constitucional"] },
    ]);
  });

  it("takes the exam's formats from their own read alone", async () => {
    await answerReading();
    await answerTopicReads();

    const { data } = await extractExamBlueprint({ documents: [notice], exam: "PF, Agente" });

    expect(data.formats).toStrictEqual([choiceFormat]);
  });

  it("tells a reading again what an earlier one stated that no check could confirm", async () => {
    await answerReading();
    await answerTopicReads();
    vi.mocked(streamText).mockClear();
    vi.mocked(generateText).mockClear();

    await extractExamBlueprint({
      corrections: [
        { kind: "unconfirmed", part: "scale", subject: null },
        { kind: "unconfirmed", part: "topics", subject: "Língua Portuguesa" },
      ],
      documents: [notice],
      exam: "PF, Agente",
    });

    const toldAgain = vi
      .mocked(generateText)
      .mock.calls.filter(([call]) => promptText(call.prompt).includes("EARLIER_TOPICS"))
      .map(([call]) => askedSubject(call.prompt));

    expect(toldAgain).toStrictEqual(["Língua Portuguesa"]);
  });

  it("names the subjects that each hold the whole exam when it reads again", async () => {
    vi.mocked(streamText).mockClear();
    vi.mocked(streamText).mockImplementation(() => failedStream(new Error("Refused")));
    vi.mocked(generateText).mockRejectedValue(new Error("The narrow read failed too"));

    await readFailing([
      { kind: "wholeExamSubjects", subjects: ["Civil", "Mechanical"], total: 110 },
    ]);

    const [options] = vi.mocked(streamText).mock.calls.at(-1) ?? [];

    expect(JSON.stringify(options?.prompt)).toContain(
      String.raw`\"Civil\", \"Mechanical\" each have all 110 of the exam's questions`,
    );
  });
});
