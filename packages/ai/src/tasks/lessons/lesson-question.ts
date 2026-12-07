import "server-only";
import { type Reasoning, buildProviderOptions } from "@zoonk/ai/provider-options";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { generateText, streamText } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration, streamTaskGeneration } from "../../provenance/run-task-generation";
import { type TaskProvenance } from "../../provenance/task-provenance";
import {
  type AddressForm,
  addressFormTemplate,
  getAddressFormPrompt,
} from "../_utils/address-form";
import { createAnswerStream } from "../_utils/answer-stream";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import {
  type LearnerNeeds,
  getLearnerNeedsLines,
  getLearnerNeedsPrompt,
} from "../tutor/learner-needs";
import learnerNeedsPrompt from "../tutor/learner-needs.prompt.md";
import callRulesPrompt from "./call-screen-rules.prompt.md";
import beyondLessonPrompt from "./lesson-question-beyond.prompt.md";
import callPrompt from "./lesson-question-call.prompt.md";
import chapterPrompt from "./lesson-question-chapter.prompt.md";
import {
  type LessonQuestionContextSnapshot,
  type PlanScopeContext,
} from "./lesson-question-context";
import lessonPrompt from "./lesson-question-lesson.prompt.md";
import mockPrompt from "./lesson-question-mock.prompt.md";
import systemPrompt from "./lesson-question.prompt.md";
import screenRulesPrompt from "./lesson-screen-rules.prompt.md";
import { getLessonScreenVariants, getScreenPromptLanguages } from "./lesson-screen-variants";

export const LESSON_QUESTION_MODEL = "openai/gpt-6-luna";
/**
 * Haiku first: in the memory eval it was the fallback that never forced an unrelated memory fact
 * into an answer.
 */
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite"] as const;
const EMPTY_ANSWER_MESSAGE = "AI provider returned an empty lesson question answer";
const LESSON_QUESTION_TASK = "lesson-question";

export type LessonQuestionPriorTurn = { answer: string; question: string };

type LessonTutorContextSnapshot = Exclude<LessonQuestionContextSnapshot, PlanScopeContext>;

const lessonScopePrompt = `${lessonPrompt}\n${screenRulesPrompt}`;

const SCOPE_PROMPTS = {
  answer: lessonScopePrompt,
  call: `${beyondLessonPrompt}\n${callPrompt}\n${callRulesPrompt}`,
  chapter: `${beyondLessonPrompt}\n${chapterPrompt}`,
  lesson: lessonScopePrompt,
  mock: `${beyondLessonPrompt}\n${mockPrompt}`,
  step: lessonScopePrompt,
} satisfies Record<LessonTutorContextSnapshot["scope"]["kind"], string>;

function getSystemPrompt({
  addressForm,
  contextSnapshot,
  learnerNeeds,
  practitioner,
}: {
  addressForm?: AddressForm;
  contextSnapshot: LessonTutorContextSnapshot;
  learnerNeeds?: LearnerNeeds;
  practitioner?: boolean;
}): string {
  const tutorPrompt = selectPromptVariants({
    template: `${systemPrompt}\n${SCOPE_PROMPTS[contextSnapshot.scope.kind]}`,
    variants: getLessonScreenVariants({ context: contextSnapshot, practitioner }),
  });

  const languages =
    "language" in contextSnapshot
      ? { learnerLanguage: contextSnapshot.language }
      : {
          learnerLanguage: contextSnapshot.course.language,
          targetLanguage: contextSnapshot.course.targetLanguage ?? undefined,
        };

  return fillPromptLanguages({
    ...languages,
    ...getScreenPromptLanguages(contextSnapshot),
    letters: "onRequest",
    template: [
      tutorPrompt,
      getLearnerNeedsPrompt({ needs: learnerNeeds, template: learnerNeedsPrompt }),
      getAddressFormPrompt(addressForm),
    ]
      .filter(Boolean)
      .join("\n"),
  });
}

/** Every variant's rules, so editing any of them changes the prompt version. */
function getLessonQuestionPromptVersionText(contextSnapshot: LessonTutorContextSnapshot): string {
  return [
    getSystemPrompt({ contextSnapshot }),
    getSystemPrompt({ contextSnapshot, practitioner: true }),
    learnerNeedsPrompt,
    addressFormTemplate,
  ].join("\n");
}

export function getLessonQuestionPromptVersion(
  contextSnapshot: LessonTutorContextSnapshot,
): string {
  return getPromptVersion({ systemPrompt: getLessonQuestionPromptVersionText(contextSnapshot) });
}

export type LessonQuestionAnswerCompletion = {
  answer: string;
  finishReason: string;
  generatedAt: string;
  model: string;
  promptVersion: string;
  provider: string;
  runId: string;
};

type StreamLessonQuestionAnswerParams = {
  /** Left out for an answer shared across learners, which stays neutral. */
  addressForm?: AddressForm;
  analytics?: AiGenerationContext;
  contextSnapshot: LessonTutorContextSnapshot;
  /** Only when memory is on. */
  learnerMemory?: readonly string[];
  learnerNeeds?: LearnerNeeds;
  /** The learner works in the field the screen teaches. A shared answer sets it from the course alone. */
  practitioner?: boolean;
  priorTurns: readonly LessonQuestionPriorTurn[];
  question: string;
};

export type GenerateLessonQuestionAnswerParams = {
  addressForm?: AddressForm;
  analytics?: AiGenerationContext;
  contextSnapshot: LessonTutorContextSnapshot;
  learnerMemory?: readonly string[];
  learnerNeeds?: LearnerNeeds;
  model?: string;
  practitioner?: boolean;
  priorTurns: readonly LessonQuestionPriorTurn[];
  question: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

export type LessonQuestionAnswerSchema = { answer: string };

function toHistoryMessages(priorTurns: readonly LessonQuestionPriorTurn[]) {
  return priorTurns.flatMap(({ answer, question }) => [
    { content: question, role: "user" as const },
    { content: answer, role: "assistant" as const },
  ]);
}

function createLearnerMemoryLines(learnerMemory: readonly string[]): string[] {
  if (learnerMemory.length === 0) {
    return [];
  }

  return ["<LEARNER_MEMORY>", ...learnerMemory.map((fact) => `- ${fact}`), "</LEARNER_MEMORY>"];
}

function createCurrentQuestionMessage({
  contextSnapshot,
  learnerMemory,
  learnerNeeds,
  question,
}: {
  contextSnapshot: LessonTutorContextSnapshot;
  learnerMemory: readonly string[];
  learnerNeeds?: LearnerNeeds;
  question: string;
}) {
  return {
    content: [
      "<CURRENT_CONTEXT>",
      JSON.stringify(contextSnapshot),
      "</CURRENT_CONTEXT>",
      ...createLearnerMemoryLines(learnerMemory),
      ...getLearnerNeedsLines(learnerNeeds),
      "<LEARNER_QUESTION>",
      question,
      "</LEARNER_QUESTION>",
    ].join("\n"),
    role: "user" as const,
  };
}

function createLessonQuestionMessages({
  contextSnapshot,
  learnerMemory,
  learnerNeeds,
  priorTurns,
  question,
}: {
  contextSnapshot: LessonTutorContextSnapshot;
  learnerMemory: readonly string[];
  learnerNeeds?: LearnerNeeds;
  priorTurns: readonly LessonQuestionPriorTurn[];
  question: string;
}) {
  return [
    ...toHistoryMessages(priorTurns),
    createCurrentQuestionMessage({ contextSnapshot, learnerMemory, learnerNeeds, question }),
  ];
}

function createLessonQuestionGenerationOptions({
  addressForm,
  contextSnapshot,
  learnerMemory = [],
  learnerNeeds,
  model,
  practitioner,
  priorTurns,
  question,
  reasoning,
  useFallback,
}: Omit<GenerateLessonQuestionAnswerParams, "analytics" | "model" | "useFallback"> & {
  model: string;
  useFallback: boolean;
}) {
  return {
    instructions: getSystemPrompt({ addressForm, contextSnapshot, learnerNeeds, practitioner }),
    messages: createLessonQuestionMessages({
      contextSnapshot,
      learnerMemory,
      learnerNeeds,
      priorTurns,
      question,
    }),
    model,
    providerOptions: buildProviderOptions({ fallbackModels, model, useFallback }),
    reasoning,
  };
}

function serializeLessonQuestionMessages(
  messages: ReturnType<typeof createLessonQuestionMessages>,
): string {
  return messages.map(({ content, role }) => `${role.toUpperCase()}:\n${content}`).join("\n\n");
}

export async function generateLessonQuestionAnswer({
  addressForm,
  analytics,
  contextSnapshot,
  learnerMemory,
  learnerNeeds,
  model = LESSON_QUESTION_MODEL,
  practitioner,
  priorTurns,
  question,
  reasoning,
  useFallback = true,
}: GenerateLessonQuestionAnswerParams) {
  const generationOptions = createLessonQuestionGenerationOptions({
    addressForm,
    contextSnapshot,
    learnerMemory,
    learnerNeeds,
    model,
    practitioner,
    priorTurns,
    question,
    reasoning,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics: { contentScope: "personal", ...analytics },
    generate: () => generateText(generationOptions),
    systemPrompt: getLessonQuestionPromptVersionText(contextSnapshot),
    task: LESSON_QUESTION_TASK,
  });

  if (!result.text.trim()) {
    throw new Error(EMPTY_ANSWER_MESSAGE);
  }

  return {
    data: { answer: result.text },
    provenance,
    systemPrompt: generationOptions.instructions,
    usage: result.usage,
    userPrompt: serializeLessonQuestionMessages(generationOptions.messages),
  };
}

/**
 * `provenance` resolves once the answer ends; it rejects when the stream fails, which the adapter
 * reads from the stream itself.
 */
export function streamLessonQuestionAnswer({
  addressForm,
  analytics,
  contextSnapshot,
  learnerMemory,
  learnerNeeds,
  practitioner,
  priorTurns,
  question,
}: StreamLessonQuestionAnswerParams): {
  generation: ReturnType<typeof streamText>;
  provenance: Promise<TaskProvenance>;
  wroteWords: () => boolean;
} {
  const answerStream = createAnswerStream({ task: LESSON_QUESTION_TASK });

  const { generation, provenance } = streamTaskGeneration({
    analytics: { contentScope: "personal", ...analytics },
    model: LESSON_QUESTION_MODEL,
    stream: () =>
      streamText({
        ...createLessonQuestionGenerationOptions({
          addressForm,
          contextSnapshot,
          learnerMemory,
          learnerNeeds,
          model: LESSON_QUESTION_MODEL,
          practitioner,
          priorTurns,
          question,
          useFallback: true,
        }),
        ...answerStream.options,
      }),
    systemPrompt: getLessonQuestionPromptVersionText(contextSnapshot),
    task: LESSON_QUESTION_TASK,
  });

  return { generation, provenance, wroteWords: answerStream.wroteWords };
}
