import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./read-school-question.prompt.md";
import {
  QUESTION_GAPS,
  QUESTION_REFUSALS,
  SCHOOL_POINTS,
  SCHOOL_QUERY_KINDS,
  SCHOOL_SPLITS,
  SCHOOL_TIMES,
  type SchoolQueryKind,
} from "./school-query-words";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

/** Which query to run and nothing else: a number has no place to be written in. */
const schema = z.object({
  askBack: z.enum(QUESTION_GAPS).nullable(),
  by: z.enum(SCHOOL_SPLITS).nullable(),
  classes: z.array(z.string()).describe("Keys from CLASSES"),
  grades: z.array(z.string()).describe("Keys from GRADES"),
  kind: z.enum(SCHOOL_QUERY_KINDS).nullable(),
  point: z.enum(SCHOOL_POINTS).nullable(),
  refuse: z.enum(QUESTION_REFUSALS).nullable(),
  subjects: z.array(z.string()).describe("Keys from SUBJECTS"),
  term: z.string().nullable().describe("A key from TERMS"),
  topic: z.string().nullable().describe("The words or the code QUESTION uses for it"),
  when: z.enum(SCHOOL_TIMES).nullable(),
});

export type SchoolQuestionSchema = z.infer<typeof schema>;

type Named = { key: string; name: string };

export type ReadSchoolQuestionParams = {
  analytics?: AiGenerationContext;
  classes: Named[];
  grades: Named[];
  /** What this person may ask about. */
  kinds: SchoolQueryKind[];
  model?: string;
  /** With every person's name taken out. */
  question: string;
  reasoning?: Reasoning;
  subjects: Named[];
  /** `is` says which one is on, and which one came before it. */
  terms: (Named & { ends: string; is: "last term" | "this term" | null; starts: string })[];
  /** With its weekday, by the school's own clock. */
  today: string;
  useFallback?: boolean;
};

export async function readSchoolQuestion({
  analytics,
  classes,
  grades,
  kinds,
  model = defaultModel,
  question,
  reasoning = "low",
  subjects,
  terms,
  today,
  useFallback = true,
}: ReadSchoolQuestionParams) {
  const userPrompt = formatUntrustedInput({
    CLASSES: JSON.stringify(classes),
    GRADES: JSON.stringify(grades),
    KINDS: JSON.stringify(kinds),
    QUESTION: question,
    SUBJECTS: JSON.stringify(subjects),
    TERMS: JSON.stringify(terms),
    TODAY: today,
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("read-school-question"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: false,
    systemPrompt,
    task: "read-school-question",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
