import { Output, type TextPart, generateText } from "ai";
import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import taskPrompt from "./read-subject-topics.prompt.md";
import { type ResearchDocument, toDocumentParts } from "./research-documents";
import { type SubjectTopics, type TopicSubject } from "./subject-topics";

/**
 * Each subject's syllabus is read on its own: a long notice's whole syllabus (787 topics in the
 * TJPB's) and Gemini 3.8 Flash's thinking overran its 65,535 output tokens in one reading (5 Dec
 * 2026). On 6 cases run twice from the documents' text (5 Dec 2026), Luna at low reasoning and
 * Gemini 3.8 Flash at low both scored 10.00, Luna at $2.96/1k and Flash at $22.29/1k, which copied
 * 227 of the TJPB's Judiciária topics where Luna copied 271.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.8-flash"] as const;
const defaultReasoning: Reasoning = "low";
const TIMEOUT_MS = 180_000;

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
  ].filter(Boolean);

  return details.length > 0 ? `${subject.name} (${details.join("; ")})` : subject.name;
}

/** After the documents, so every subject's read of one exam shares the cached prefix. */
function toSubjectPart({
  earlierUnconfirmed,
  subject,
  subjects,
}: Pick<ReadSubjectTopicsParams, "earlierUnconfirmed" | "subject" | "subjects">): TextPart {
  const target = subjects[subject];

  if (!target) {
    throw new Error(`No subject ${subject} among the reading's ${subjects.length}`);
  }

  const text = formatUntrustedInput({
    SUBJECT: describeSubject(target),
    SUBJECTS: subjects.map((item) => `- ${describeSubject(item)}`).join("\n"),
    ...(earlierUnconfirmed ? { EARLIER_TOPICS: "none of them is in the documents" } : {}),
  });

  return { text, type: "text" };
}

/** One subject's topics, headings and matrix, copied from its syllabus in the documents. */
export async function readSubjectTopics({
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
  const intro = `EXAM: ${exam}\nDOCUMENTS: ${documents.length}`;

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: taskPrompt,
        model,
        output: Output.object({ schema: topicsSchema }),
        prompt: [
          {
            content: [
              { text: intro, type: "text" },
              // A syllabus sits in the annexes: the TJPB's specialties start at character 135,103.
              ...toDocumentParts(documents, { wholeText: true }),
              toSubjectPart({ earlierUnconfirmed, subject, subjects }),
            ],
            role: "user",
          },
        ],
        providerOptions: buildProviderOptions({ fallbackModels, model, serviceTier, useFallback }),
        reasoning,
        timeout: { totalMs: TIMEOUT_MS },
      }),
    libraryInput: true,
    systemPrompt: taskPrompt,
    task: "read-subject-topics",
  });

  const data: SubjectTopics = result.output;
  return { data, provenance, systemPrompt: taskPrompt, usage: result.usage, userPrompt: intro };
}
