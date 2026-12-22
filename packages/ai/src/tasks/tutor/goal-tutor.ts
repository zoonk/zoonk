import "server-only";
import { generateText, isStepCount, streamText } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration, streamTaskGeneration } from "../../provenance/run-task-generation";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import {
  type AddressForm,
  addressFormTemplate,
  getAddressFormPrompt,
} from "../_utils/address-form";
import { createAnswerStream } from "../_utils/answer-stream";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import callRulesPrompt from "../lessons/call-screen-rules.prompt.md";
import { type LessonQuestionPriorTurn } from "../lessons/lesson-question";
import { type PlanScopeContext, type TutorScreenContext } from "../lessons/lesson-question-context";
import screenRulesPrompt from "../lessons/lesson-screen-rules.prompt.md";
import {
  getLessonScreenVariants,
  getScreenPromptLanguages,
} from "../lessons/lesson-screen-variants";
import callScreenPrompt from "./goal-tutor-call.prompt.md";
import {
  type OfferGoalAppTool,
  type ProposeGoalPlanChange,
  type ProposeTeachingChange,
  createCardTools,
} from "./goal-tutor-cards";
import chapterScreenPrompt from "./goal-tutor-chapter.prompt.md";
import examGoalPrompt from "./goal-tutor-exam.prompt.md";
import itemScreenPrompt from "./goal-tutor-item.prompt.md";
import { selectTutorLanguage } from "./goal-tutor-language";
import lessonScreenPrompt from "./goal-tutor-lesson.prompt.md";
import { LOOKUP_DEADLINE_MS, type LookUpGoalData, createLookUpTool } from "./goal-tutor-lookup";
import { createGoalTutorMessages, serializeGoalTutorMessages } from "./goal-tutor-messages";
import mockScreenPrompt from "./goal-tutor-mock.prompt.md";
import { type GoalTutorLinks, formatGoalTutorPageGuide } from "./goal-tutor-pages";
import { type FirstStep, decideFirstStep } from "./goal-tutor-search";
import subjectScreenPrompt from "./goal-tutor-subject.prompt.md";
import { SEARCH_DEADLINE_MS, createSearchWebTool } from "./goal-tutor-web-search";
import systemPrompt from "./goal-tutor.prompt.md";
import { type LearnerNeeds, getLearnerNeedsPrompt } from "./learner-needs";
import learnerNeedsPrompt from "./learner-needs.prompt.md";

/**
 * Luna matched Gemini 3.8 Flash on the goal-tutor eval at a twentieth of the cost (7 Oct 2026),
 * with 91% of its input read from OpenAI's prompt cache on real threads. On 4 cases Sonnet 5.6
 * proposed what the learner asked for, as 5.5 did, at 4.1 s p50 against 6.7 s (22 Dec 2026).
 */
export const GOAL_TUTOR_MODEL = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.8-flash", "anthropic/claude-sonnet-5.6"] as const;
const GOAL_TUTOR_TASK = "goal-tutor";

/**
 * A search, a lookup, a round of card tools, the answer, and one more round for an app tool after a
 * change (`changeFirst`). A search is a step of its own: its tool runs in the app.
 */
const MAX_STEPS = 5;

/**
 * Left to its own judgment the buddy answered from outdated law (STF, ADI 1194), so a classifier
 * (`decideFirstStep`) makes the first step search. The model only proposes the queries: what
 * goes out holds none of the learner's data.
 */
const SEARCH_TOOL = "searchWeb";
const LOOKUP_TOOL = "lookUp";
const EMPTY_ANSWER_MESSAGE = "AI provider returned an empty goal tutor answer";

type GoalTutorInput = {
  addressForm?: AddressForm;
  analytics?: AiGenerationContext;
  contextSnapshot: PlanScopeContext;
  /** Only when memory is on. */
  learnerMemory?: readonly string[];
  learnerNeeds?: LearnerNeeds;
  /** Never sent to a web search, and never in the model's context. */
  learnerNames?: readonly string[];
  practitioner?: boolean;
  /** The buddy links only what it's given, copied as it reads it. */
  links: GoalTutorLinks;
  /** Only the model sees what it finds. */
  lookUp: LookUpGoalData;
  offerAppTool: OfferGoalAppTool;
  priorTurns: readonly LessonQuestionPriorTurn[];
  proposePlanChange: ProposeGoalPlanChange;
  proposeTeachingChange?: ProposeTeachingChange;
  question: string;
};

export type GenerateGoalTutorAnswerParams = GoalTutorInput & {
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function createTools(input: GoalTutorInput) {
  const { analytics, contextSnapshot, learnerMemory, learnerNames, links, lookUp } = input;

  return {
    [SEARCH_TOOL]: createSearchWebTool({ analytics, contextSnapshot, learnerMemory, learnerNames }),
    ...createCardTools(input),
    [LOOKUP_TOOL]: createLookUpTool({ links, lookUp }),
  };
}

/**
 * A lookup and a search have deadlines, past which the buddy answers without them; the card tools
 * wait for core, whose result the card shows.
 */
const TOOL_TIMEOUT = { tools: { lookUpMs: LOOKUP_DEADLINE_MS, searchWebMs: SEARCH_DEADLINE_MS } };

const CARD_TOOLS = ["offerAppTool", "proposePlanChange"] as const;

type PreparedStep = {
  stepNumber: number;
  steps: readonly { toolCalls: readonly { toolName: string }[] }[];
};

function calledAny({ names, steps }: { names: readonly string[]; steps: PreparedStep["steps"] }) {
  return steps.some((step) => step.toolCalls.some((call) => names.includes(call.toolName)));
}

/**
 * Every step sends the same tools and thinking, which a provider's cache keys on, except that steps
 * after a search or a lookup can't search: after a lookup, this keeps the model from even proposing
 * what it found. A request for a new goal gets its card before any words and never searches, even
 * when the search classifier would: setup reads the exam's notice, not the buddy. The last step only answers, so a message never ends on
 * tool calls.
 */
function createPrepareStep({
  firstStep,
  toolNames,
}: {
  firstStep: Promise<FirstStep>;
  toolNames: (keyof ReturnType<typeof createTools>)[];
}) {
  return async ({ stepNumber, steps }: PreparedStep) => {
    if (stepNumber === MAX_STEPS - 1) {
      return { toolChoice: "none" as const };
    }

    const { newGoal, search } = await firstStep;

    if (newGoal && !calledAny({ names: CARD_TOOLS, steps })) {
      return { activeTools: [...CARD_TOOLS], toolChoice: "required" as const };
    }

    if (stepNumber === 0 && search) {
      return { toolChoice: { toolName: SEARCH_TOOL, type: "tool" } as const };
    }

    const noSearch = newGoal || calledAny({ names: [SEARCH_TOOL, LOOKUP_TOOL], steps });

    return noSearch ? { activeTools: toolNames.filter((name) => name !== SEARCH_TOOL) } : {};
  };
}

/** A goal's kind stays the same for a whole conversation, so its messages share a cached prompt. */
const examSystemPrompt = `${systemPrompt}\n${examGoalPrompt}`;

const lessonPrompt = `${lessonScreenPrompt}\n${screenRulesPrompt}`;

/** A thread stays on one screen, so its messages share a cached prompt. */
const SCREEN_PROMPTS = {
  answer: lessonPrompt,
  call: `${callScreenPrompt}\n${callRulesPrompt}`,
  chapter: chapterScreenPrompt,
  item: itemScreenPrompt,
  lesson: lessonPrompt,
  mock: mockScreenPrompt,
  step: lessonPrompt,
  subject: subjectScreenPrompt,
} satisfies Record<TutorScreenContext["scope"]["kind"], string>;

function getPageGuide({
  contextSnapshot,
  links,
}: Pick<GoalTutorInput, "contextSnapshot" | "links">) {
  const guide = formatGoalTutorPageGuide({
    pages: links.pages,
    selectedGoal: contextSnapshot.selectedGoal === true,
  });

  return `## The app's pages\n\n${guide}\n`;
}

function getSystemPrompt({
  addressForm,
  contextSnapshot,
  learnerNeeds,
  links,
  practitioner,
}: Pick<
  GoalTutorInput,
  "addressForm" | "contextSnapshot" | "learnerNeeds" | "links" | "practitioner"
>): string {
  const template = contextSnapshot.goal.kind === "exam" ? examSystemPrompt : systemPrompt;

  const goalPrompt = selectTutorLanguage({
    language: contextSnapshot.language,
    practitioner,
    targetLanguage: contextSnapshot.course?.targetLanguage,
    template,
    variety: contextSnapshot.goal.variety !== undefined,
  });

  const withPages = `${goalPrompt}\n${getPageGuide({ contextSnapshot, links })}`;
  const { screen } = contextSnapshot;

  const screenPrompt = screen
    ? fillPromptLanguages({
        learnerLanguage: contextSnapshot.language,
        ...getScreenPromptLanguages(screen),
        template: selectPromptVariants({
          template: SCREEN_PROMPTS[screen.scope.kind],
          variants: getLessonScreenVariants({ context: screen, practitioner, search: true }),
        }),
      })
    : "";

  return [
    withPages,
    screenPrompt,
    getLearnerNeedsPrompt({ needs: learnerNeeds, template: learnerNeedsPrompt }),
    getAddressFormPrompt(addressForm),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Every variant's rules, so editing any of them changes the prompt version. */
function getGoalTutorPromptVersionText({
  contextSnapshot,
  links,
}: Pick<GoalTutorInput, "contextSnapshot" | "links">): string {
  return [
    getSystemPrompt({ contextSnapshot, links }),
    getSystemPrompt({ contextSnapshot, links, practitioner: true }),
    learnerNeedsPrompt,
    addressFormTemplate,
  ].join("\n");
}

/**
 * A language goal's doubts are about the language itself, which never changes, so they skip the
 * classifier's half second; the buddy can still search, or offer a new goal, on its own.
 */
function needsFirstStepDecision(contextSnapshot: PlanScopeContext): boolean {
  return contextSnapshot.goal.kind !== "language";
}

function createGenerationOptions({
  analytics,
  model,
  reasoning,
  useFallback,
  ...input
}: GoalTutorInput & { model: string; reasoning?: Reasoning; useFallback: boolean }) {
  const firstStep = needsFirstStepDecision(input.contextSnapshot)
    ? decideFirstStep({
        analytics,
        areas: input.contextSnapshot.setup?.areas.map((area) => area.name) ?? [],
        earlierQuestion: input.priorTurns.at(-1)?.question ?? null,
        goal: input.contextSnapshot.goal.title,
        question: input.question,
        screen: input.contextSnapshot.screen,
      })
    : Promise.resolve({ newGoal: false, search: false });

  const tools = createTools({ ...input, analytics });
  const serviceTier = taskServiceTier(GOAL_TUTOR_TASK);

  return {
    instructions: getSystemPrompt(input),
    messages: createGoalTutorMessages(input),
    model,
    prepareStep: createPrepareStep({
      firstStep,
      toolNames: Object.keys(tools).filter((name): name is keyof typeof tools => name in tools),
    }),
    providerOptions: buildProviderOptions({ fallbackModels, model, serviceTier, useFallback }),
    reasoning,
    stopWhen: isStepCount(MAX_STEPS),
    timeout: TOOL_TIMEOUT,
    tools,
  };
}

/** Every step's words, so the text before and after a proposal both reach the learner. */
export function joinStepTexts(steps: readonly { text: string }[]): string {
  return steps
    .map((step) => step.text.trim())
    .filter(Boolean)
    .join("\n\n");
}

/** For evals: the same prompt, tools and steps, without streaming. */
export async function generateGoalTutorAnswer({
  analytics,
  model = GOAL_TUTOR_MODEL,
  reasoning,
  useFallback = true,
  ...input
}: GenerateGoalTutorAnswerParams) {
  const context = { contentScope: "personal" as const, ...analytics };

  const options = createGenerationOptions({
    ...input,
    analytics: context,
    model,
    reasoning,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics: context,
    generate: () => generateText(options),
    systemPrompt: getGoalTutorPromptVersionText(input),
    task: GOAL_TUTOR_TASK,
  });

  const answer = joinStepTexts(result.steps);

  if (!answer) {
    throw new Error(EMPTY_ANSWER_MESSAGE);
  }

  // What actually went out to the search provider, so evals see when the buddy looked a fact up
  // and with which words.
  const searches = result.steps.flatMap((step) =>
    step.staticToolResults.flatMap((toolResult) =>
      toolResult.toolName === SEARCH_TOOL && toolResult.output.status === "found"
        ? toolResult.output.searched.map((searched) => JSON.stringify(searched))
        : [],
    ),
  );

  return {
    data: { answer, searches },
    provenance,
    systemPrompt: options.instructions,
    usage: result.usage,
    userPrompt: serializeGoalTutorMessages(options.messages),
  };
}

/**
 * A plan change is applied only after the learner's tap. `provenance` resolves once the answer
 * ends and rejects when the stream fails.
 */
export function streamGoalTutorAnswer({ analytics, ...input }: GoalTutorInput) {
  const context = { contentScope: "personal" as const, ...analytics };
  const answerStream = createAnswerStream({ task: GOAL_TUTOR_TASK, tools: TOOL_TIMEOUT.tools });

  const { generation, provenance } = streamTaskGeneration({
    analytics: context,
    model: GOAL_TUTOR_MODEL,
    stream: () =>
      streamText({
        ...createGenerationOptions({
          ...input,
          analytics: context,
          model: GOAL_TUTOR_MODEL,
          useFallback: true,
        }),
        ...answerStream.options,
      }),
    systemPrompt: getGoalTutorPromptVersionText(input),
    task: GOAL_TUTOR_TASK,
  });

  return {
    generation,
    provenance: provenance satisfies Promise<TaskProvenance>,
    wroteWords: answerStream.wroteWords,
  };
}
