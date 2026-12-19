import { safeAsync } from "@zoonk/utils/error";
import { type ModelMessage, NoObjectGeneratedError, Output, type TextPart, generateText } from "ai";
import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import taskPrompt from "./read-subject-topics.prompt.md";
import { type ResearchDocument, toDocumentParts } from "./research-documents";
import { type SubjectTopics, type TopicSubject, toReadableTopics } from "./subject-topics";

/**
 * Each subject's syllabus is read on its own: a long notice's whole syllabus (787 topics in the
 * TJPB's) and Gemini 3.8 Flash's thinking overran its 65,535 output tokens in one reading (5 Dec
 * 2026). On 9 cases run three times from the documents' text (12 Dec 2026), Gemini 3.8 Flash and
 * GPT-6.1 Terra at low reasoning were right in all 27 runs, at $21.46/1k and $28.50/1k, and copied
 * the ЕГЭ physics codifier's 50 topics word for word (Flash once 49). Luna at low listed the ENEM
 * humanities matrix's description items as topics under its contents in 2 of 3 runs, copied as few
 * as 32 of the codifier's topics word for word, and once left out parts of the Judiciária and TI
 * specialties. On the earlier prompt, Luna at medium, Claude Haiku 5.5 and Claude Sonnet 5.5 all
 * got the matrix wrong too. A topic left out is lost to every learner of the exam, so Flash, with
 * Terra when Flash fails or refuses.
 */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;
const defaultReasoning: Reasoning = "low";
/**
 * A notice's subjects are read at once, so one long syllabus waits on the provider's load: a TJPB
 * read passed 180 seconds (5 Dec 2026) where the topics alone take about a minute. It stays under
 * the five-minute wait for response headers an answer that doesn't stream has.
 */
const TIMEOUT_MS = 290_000;
/** A warm-up took 3 seconds on a 42k-token notice and 12 on a 181k one; past this, reads go uncached. */
const WARM_UP_TIMEOUT_MS = 30_000;

const topicsSchema = z.object({
  matrix: z.array(z.string()),
  topicHeadings: z.array(z.object({ firstTopic: z.string(), name: z.string() })),
  topics: z.array(z.string()),
}) satisfies z.ZodType<SubjectTopics>;

export type ReadSubjectTopicsParams = {
  analytics?: AiGenerationContext;
  documents: ResearchDocument[];
  /** True when an earlier reading's topics for this subject weren't in the documents word for word. */
  earlierUnconfirmed?: boolean;
  exam: string;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  /** Every subject the reading found, so the read keeps to its own syllabus. */
  subjects: TopicSubject[];
  /** The index in `subjects` of the one to read. */
  subject: number;
  useFallback?: boolean;
};

function describeSubject(subject: TopicSubject): string {
  const details = [
    subject.group ? `group: ${subject.group}` : null,
    subject.choiceGroup ? `choiceGroup: ${subject.choiceGroup}` : null,
    subject.onlyFor?.length ? `onlyFor: ${subject.onlyFor.join(", ")}` : null,
  ].filter(Boolean);

  return details.length > 0 ? `${subject.name} (${details.join("; ")})` : subject.name;
}

function toIntro({ documents, exam }: Pick<ReadSubjectTopicsParams, "documents" | "exam">) {
  return `EXAM: ${exam}\nDOCUMENTS: ${documents.length}`;
}

/**
 * Gemini reads from its cache only up to the end of a turn an earlier call sent, so the documents end
 * a turn of their own, before the subject: on the OAB's notice (19 Dec 2026), reads of different
 * subjects whose subject sat in the documents' turn read nothing from the cache, even minutes after
 * an earlier read finished.
 */
function toDocumentTurns({
  documents,
  intro,
}: Pick<ReadSubjectTopicsParams, "documents"> & { intro: string }): ModelMessage[] {
  return [
    {
      content: [
        { text: intro, type: "text" },
        // A syllabus sits in the annexes: the TJPB's specialties start at character 135,103.
        ...toDocumentParts(documents, { wholeText: true }),
      ],
      role: "user",
    },
    { content: "Which subject's topics should I copy?", role: "assistant" },
  ];
}

function toSubjectPart({
  earlierUnconfirmed,
  subject,
  subjects,
}: Pick<ReadSubjectTopicsParams, "earlierUnconfirmed" | "subject" | "subjects">): TextPart {
  const target = subjects[subject];

  if (!target) {
    throw new Error(`No subject ${subject} among the reading's ${subjects.length}`);
  }

  const passages = target.passages ?? [];

  const text = formatUntrustedInput({
    SUBJECT: describeSubject(target),
    ...(passages.length > 0
      ? {
          SUBJECT_PASSAGES: passages
            .map(({ document, passage }) => `- Document ${document}: ${passage}`)
            .join("\n"),
        }
      : {}),
    SUBJECTS: subjects.map((item) => `- ${describeSubject(item)}`).join("\n"),
    ...(earlierUnconfirmed ? { EARLIER_TOPICS: "none of them is in the documents" } : {}),
  });

  return { text, type: "text" };
}

/**
 * One subject's topics, headings and matrix, copied from its syllabus in the documents. Gemini can
 * stop a word-for-word copy as a recitation, and the gateway falls back only on errors, so that
 * subject is read again with the next model.
 */
export async function readSubjectTopics(params: ReadSubjectTopicsParams) {
  const { model = defaultModel, useFallback = true } = params;
  const read = await safeAsync(() => readTopics({ ...params, model, useFallback }));

  if (read.data) {
    return read.data;
  }

  const next = useFallback ? fallbackModels.find((candidate) => candidate !== model) : undefined;

  const isFiltered =
    NoObjectGeneratedError.isInstance(read.error) && read.error.finishReason === "content-filter";

  if (isFiltered && next) {
    return readTopics({ ...params, model: next, useFallback: false });
  }

  throw read.error;
}

async function readTopics({
  analytics,
  documents,
  earlierUnconfirmed = false,
  exam,
  model = defaultModel,
  reasoning = defaultReasoning,
  serviceTier,
  subject,
  subjects,
  useFallback = true,
}: ReadSubjectTopicsParams) {
  const intro = toIntro({ documents, exam });
  const subjectPart = toSubjectPart({ earlierUnconfirmed, subject, subjects });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: taskPrompt,
          model,
          output: Output.object({ schema: topicsSchema }),
          prompt: [
            ...toDocumentTurns({ documents, intro }),
            { content: [subjectPart], role: "user" },
          ],
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier,
            useFallback,
          }),
          reasoning,
          timeout: { totalMs: TIMEOUT_MS },
        }),
      ),
    libraryInput: true,
    systemPrompt: taskPrompt,
    task: "read-subject-topics",
  });

  failFilteredAnswer(result);
  const data: SubjectTopics = toReadableTopics(result.output);
  return { data, provenance, systemPrompt: taskPrompt, usage: result.usage, userPrompt: intro };
}

/**
 * Calls sent at once never read each other's cache, so before a notice's subjects are read at once,
 * one quick read that answers nothing writes the documents' turn to it. It sends the same schema,
 * which Gemini puts before the documents: without it, the reads after it read nothing. On the OAB's
 * notice (19 Dec 2026) it took 3.4 seconds, and the 5 reads after it each read 40,050 of their 42,733
 * tokens from the cache; 4 reads sent at once without it read none. The cache lasts under two
 * minutes, so it's written just before the reads. A warm-up that fails or runs late only loses the cache.
 */
export async function warmSubjectTopics({
  analytics,
  documents,
  exam,
  serviceTier,
}: Pick<ReadSubjectTopicsParams, "analytics" | "documents" | "exam" | "serviceTier">) {
  await safeAsync(() =>
    runTaskGeneration({
      analytics,
      generate: () =>
        generateText({
          instructions: taskPrompt,
          model: defaultModel,
          output: Output.object({ schema: topicsSchema }),
          prompt: [
            ...toDocumentTurns({ documents, intro: toIntro({ documents, exam }) }),
            { content: "None of them: answer with empty lists.", role: "user" },
          ],
          providerOptions: buildProviderOptions({
            fallbackModels: [],
            model: defaultModel,
            serviceTier,
            useFallback: false,
          }),
          reasoning: "minimal",
          timeout: { totalMs: WARM_UP_TIMEOUT_MS },
        }),
      libraryInput: true,
      systemPrompt: taskPrompt,
      task: "read-subject-topics",
    }),
  );
}
