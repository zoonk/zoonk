import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { Output, type TextPart, streamText } from "ai";
import { z } from "zod";
import { toDeadlineError } from "../../evaluate/evaluation-timeout";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { streamTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { choiceGroupSchema } from "./blueprint-choice-schema";
import { readFollowUps } from "./blueprint-follow-ups";
import { pointsScoringShape } from "./blueprint-points-schema";
import { type ReadGrading, writtenTaskSchema } from "./blueprint-written-schema";
import { cited, citedMany } from "./cited-passages";
import readingAgainPrompt from "./extract-exam-blueprint-reading-again.prompt.md";
import systemPrompt from "./extract-exam-blueprint.prompt.md";
import { type QuestionFormat } from "./extract-question-formats";
import { getReadingReasoning } from "./reading-reasoning";
import { type ResearchDocument, toDocumentParts } from "./research-documents";
import { type SubjectTopics, isTopicsCorrection, withEmptyTopics } from "./subject-topics";
import { withWrittenTestSubjects } from "./written-test-subjects";

/**
 * On 12 notices (8 Nov 2026), Flash scored 9.61 on the 10 it read, at $149.75/1k, and kept the CGU
 * specialty facts Luna (9.29 on 11, $21.59/1k) missed, which every learner of that exam would
 * lose. Luna read the ENEM matrix Gemini stopped on; Haiku 5.5 parsed only 4. Gemini 4 Hydrogen tied
 * Flash on short documents, but its content filter refused both long-notice runs (18 Nov 2026).
 */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["openai/gpt-6-luna"] as const;

/**
 * The reading streams, so a long one never waits on response headers (three SAT readings hit the
 * five-minute header timeout). Its length follows the provider's speed, so one that sends nothing
 * this long has stalled and the step retries it.
 */
const READING_TIMEOUT = { chunkMs: 60_000, firstChunkMs: 150_000 };

/**
 * Gemini ends a reading that copies a long syllabus word for word as a recitation (5 Oct 2026). The
 * gateway only falls back on errors, so the workflow can resume a recitation with a different reader.
 */
const CONTENT_FILTER = "content-filter";

const navigationSchema = z.object({
  answerChanges: z.number().int().nullable(),
  forwardOnly: z.boolean(),
  itemSeconds: z.number().int().nullable(),
  mustAnswer: z.boolean(),
});

const extractionSchema = z.object({
  /** Empty when candidates take one option of every choice. */
  choiceGroups: z.array(choiceGroupSchema),
  dates: z.array(
    z.object({
      ...cited,
      date: z.string(),
      kind: z.enum(["registrationStart", "registrationEnd", "exam", "results", "other"]),
      label: z.string(),
      startTime: z.string().nullable(),
    }),
  ),
  edition: z.object({
    ...citedMany,
    oneDatePerCandidate: z.boolean(),
    questionCount: z.number().int().nullable(),
    timeZone: z.string().nullable(),
    year: z.number().int().nullable(),
  }),
  mock: z
    .object({
      ...citedMany,
      adaptive: z.boolean(),
      order: z.string().nullable(),
      scoring: z.object({
        description: z.string(),
        ...pointsScoringShape,
        method: z.enum(["raw", "wrongCancelsRight", "itemResponseTheory", "scaled", "other"]),
        /** The result depends on the other candidates (a percentile, a standardized score). */
        relative: z.boolean(),
        /** For `wrongCancelsRight` (0.25 for +4 and -1); null when the notice gives no numbers. */
        wrongPenalty: z.number().nullable(),
      }),
      sections: z.array(
        z.object({
          ...citedMany,
          breakAfterMinutes: z.number().int().nullable(),
          day: z.number().int().nullable(),
          kind: z.enum(["objective", "written", "listening", "speaking", "practical"]),
          minutes: z.number().int().nullable(),
          /** Equal, separately timed modules the documents split the section into; code stores each one. */
          modules: z.number().int().nullable(),
          name: z.string(),
          navigation: navigationSchema.nullable(),
          questions: z.number().int().nullable(),
          session: z.string().nullable(),
          /** Empty for an objective section. */
          tasks: z.array(writtenTaskSchema),
          tools: z.string().nullable(),
        }),
      ),
      timeLimitMinutes: z.number().int().nullable(),
      totalQuestions: z.number().int().nullable(),
    })
    .nullable(),
  reusePolicy: z.object({
    document: z.number().int().nullable(),
    passage: z.string().nullable(),
    pastQuestions: z.enum(["allowedWithCitation", "notAllowed", "unknown"]),
  }),
  rules: z.array(
    z.object({
      ...cited,
      /** `passMark` is said once where learners look for it. */
      kind: z.enum(["passMark", "other"]),
      text: z.string(),
    }),
  ),
  subjects: z.array(
    z.object({
      ...citedMany,
      /** For one of several subjects candidates take some of (ENEM's foreign language); else null. */
      choiceGroup: z.string().nullable(),
      group: z.string().nullable(),
      name: z.string(),
      /** The options of a choice whose candidates alone sit it (a specialty's own general part); else empty. */
      onlyFor: z.array(z.string()),
      /** The other parts that test it too, when the notice tests it in more than one; else empty. */
      otherGroups: z.array(z.string()),
      /** The subject whose question count includes this one's. */
      partOf: z.string().nullable(),
      questions: z.number().int().nullable(),
      /** What learners call a long-named subject. */
      shortName: z.string(),
      weight: z.number().nullable(),
    }),
  ),
  /** Null when the exam tests subjects, a language among them included. */
  testedLanguage: z.object({ ...cited, language: z.string() }).nullable(),
  topicFrequency: z.array(
    z.object({
      ...cited,
      appearances: z.number().int().nullable(),
      basis: z.string(),
      level: z.enum(["high", "medium", "low"]),
      subject: z.string(),
      topic: z.string(),
    }),
  ),
});

type Reading = z.infer<typeof extractionSchema>;

/**
 * The reading's subjects with the topics each one's own read copied (`readSubjectTopics`), and the
 * formats their own read found (`extractQuestionFormats`).
 */
type Extraction = Omit<Reading, "subjects"> & {
  formats: QuestionFormat[];
  subjects: (Reading["subjects"][number] & SubjectTopics)[];
};

type Mock = NonNullable<Extraction["mock"]>;
type Scale = NonNullable<Mock["scoring"]["scale"]>;
type Section = Mock["sections"][number];
type Task = Section["tasks"][number];
type WrittenFields = "handwritten" | "lines" | "officialIdentifier" | "points";

export type BlueprintExtraction = Omit<Extraction, "mock"> & {
  mock:
    | (Omit<Mock, "scoring" | "sections"> & {
        scoring: Omit<Mock["scoring"], "scale"> & {
          scale: (Omit<Scale, "table"> & { table?: Scale["table"] }) | null;
        };
        sections: (Omit<Section, "session" | "tasks"> & {
          session?: Section["session"];
          tasks: (Omit<Task, WrittenFields> &
            Partial<Pick<Task, WrittenFields>> & {
              /** How its answers are marked, read after the reading. */
              grading?: ReadGrading | null;
              /** The subjects, groups or choices its questions are on, read after the reading. */
              subjects?: string[];
            })[];
        })[];
      })
    | null;
};

/** `unconfirmed`: what a reading stated that no check could confirm from what it quoted. */
export type ReadingCorrection =
  | { document: number; kind: "missingSubject"; name: string; passage: string }
  | { document: number; kind: "missingCount"; passage: string; questions: number; subject: string }
  | { kind: "countsOffTotal"; sum: number; total: number }
  | { kind: "wholeExamSubjects"; subjects: string[]; total: number }
  | { kind: "unconfirmed"; part: "examDate" | "scale" | "topics"; subject: string | null };

export type ExtractExamBlueprintParams = {
  exam: string;
  documents: ResearchDocument[];
  corrections?: ReadingCorrection[];
  /** The subject names a stored reading of these same documents gave, which plans already use. */
  namedSubjects?: string[];
  /** False leaves the formats and the written tasks' subjects to their own reads, as the API's steps do. */
  readFollowUps?: boolean;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
};

/**
 * Never fills a gap from the model's own knowledge. Each subject's topics are read on their own after
 * the reading, which lists the subjects. The question formats are too, tied to the parts it found;
 * so are the subjects each written task is on (`readFollowUps` says which failures fail it).
 */
export async function extractExamBlueprint(
  params: ExtractExamBlueprintParams,
): Promise<
  Omit<Awaited<ReturnType<typeof readBlueprint>>, "data"> & { data: BlueprintExtraction }
> {
  const reading = await readBlueprint(params);
  // The written tests the mock adds as subjects get their topics read too, as in the API's steps.
  const extraction = withWrittenTestSubjects(withEmptyTopics({ ...reading.data, formats: [] }));

  const data =
    params.readFollowUps === false ? extraction : await readFollowUps({ extraction, params });

  return { ...reading, data };
}

export class ContentFilteredError extends Error {
  readonly fallbackModel: string | undefined;

  readonly model: string;
  readonly rawFinishReason: string | undefined;
  readonly runId: string;

  constructor(model: string, rawFinishReason: string | undefined, runId: string) {
    super(
      `${model} stopped the blueprint reading for its content (${rawFinishReason ?? "unknown"}).`,
    );

    this.name = "ContentFilteredError";
    this.model = model;
    this.rawFinishReason = rawFinishReason;
    this.runId = runId;

    this.fallbackModel =
      rawFinishReason === "RECITATION" &&
      (model === defaultModel || model === defaultModel.split("/")[1])
        ? fallbackModels[0]
        : undefined;
  }
}

function describeUnconfirmed(
  correction: Extract<ReadingCorrection, { kind: "unconfirmed" }>,
): string {
  return correction.part === "scale"
    ? "- The scale the exam's result is reported on: no passage of `mock` states it. Quote in `mock.passages` the sentence that states the scale and the one that states the passing score."
    : "- The exam's day: its passage doesn't state everything its date says. Give it the passage that states the day, and a `label` in that passage's words.";
}

function describeWholeExamSubjects(
  correction: Extract<ReadingCorrection, { kind: "wholeExamSubjects" }>,
): string {
  const names = correction.subjects.map((name) => `"${name}"`).join(", ");
  return `- ${names} each have all ${correction.total} of the exam's questions, so no candidate sits them all. When the documents say candidates take one of them, each is a whole version of the exam: give them one \`choiceGroup\`, the documents' name for the choice, and quote in each one's \`passages\` the line that says candidates take one. When they don't, read each one's questions again.`;
}

function describeCorrection(correction: ReadingCorrection): string {
  if (correction.kind === "missingSubject") {
    return `- The subject "${correction.name}", named in document ${correction.document}: "${correction.passage}"`;
  }

  if (correction.kind === "missingCount") {
    return `- ${correction.questions} questions for "${correction.subject}", stated in document ${correction.document}: "${correction.passage}"`;
  }

  if (correction.kind === "unconfirmed") {
    return describeUnconfirmed(correction);
  }

  if (correction.kind === "wholeExamSubjects") {
    return describeWholeExamSubjects(correction);
  }

  return `- The subjects' questions add up to ${correction.sum}, but the exam has ${correction.total}. When candidates of different options sit different subjects outside their own test, each subject not every candidate sits lists its options in \`onlyFor\`.`;
}

/** Its input goes after the documents, since it changes with every reading. */
function toEarlierReading({
  corrections,
  namedSubjects,
}: {
  corrections: readonly ReadingCorrection[];
  namedSubjects: readonly string[];
}): { instructions: string; parts: TextPart[] } {
  const entries: [string, string][] = [
    ["LEFT_OUT", corrections.map((correction) => describeCorrection(correction)).join("\n")],
    ["NAMED_BEFORE", namedSubjects.map((name) => `- ${name}`).join("\n")],
  ];

  const fields = Object.fromEntries(entries.filter(([, text]) => text));

  return Object.keys(fields).length === 0
    ? { instructions: systemPrompt, parts: [] }
    : {
        instructions: `${systemPrompt}\n${readingAgainPrompt}`,
        parts: [{ text: formatUntrustedInput(fields), type: "text" }],
      };
}

async function readBlueprint({
  analytics,
  corrections: allCorrections = [],
  documents,
  exam,
  model = defaultModel,
  namedSubjects = [],
  reasoning,
  serviceTier,
  useFallback = true,
}: ExtractExamBlueprintParams) {
  const intro = `EXAM: ${exam}\nDOCUMENTS: ${documents.length}`;
  const corrections = allCorrections.filter((correction) => !isTopicsCorrection(correction));
  const { instructions, parts } = toEarlierReading({ corrections, namedSubjects });
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const streamErrors: unknown[] = [];

  const run = streamTaskGeneration({
    analytics,
    model,
    stream: () =>
      streamText({
        instructions,
        model,
        onError: ({ error }) => {
          streamErrors.push(error);
        },
        output: Output.object({ schema: extractionSchema }),
        prompt: [
          {
            content: [{ text: intro, type: "text" }, ...toDocumentParts(documents), ...parts],
            role: "user",
          },
        ],
        providerOptions,
        reasoning: getReadingReasoning({ documents, reasoning }),
        timeout: READING_TIMEOUT,
      }),
    systemPrompt: instructions,
    task: "extract-exam-blueprint",
  });

  const result = await safeAsync(() =>
    Promise.all([run.generation.output, run.provenance, run.generation.usage]),
  );

  const finish = await safeAsync(async () => run.generation.finishReason);

  if (finish.data === CONTENT_FILTER) {
    const raw = await safeAsync(async () => run.generation.rawFinishReason);
    const recorded = await safeAsync(async () => run.provenance);
    throw new ContentFilteredError(recorded.data?.model ?? model, raw.data ?? undefined, run.runId);
  }

  if (result.error) {
    // A stream reports the provider's error apart from its own "no output".
    throw toDeadlineError(streamErrors[0] ?? result.error);
  }

  const [output, provenance, usage] = result.data;
  return { data: output, provenance, systemPrompt: instructions, usage, userPrompt: intro };
}
