import "server-only";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type PracticeScene } from "./practice-page";
import { hasUnsaidQuote } from "./practice-quotes";
import {
  type PracticeSaid,
  formatPracticeList,
  formatPracticeTranscript,
} from "./practice-transcript";
import promptTemplate from "./review-practice.prompt.md";

/**
 * Luna passed every check on this task's cases, in 3.1 s p50. Flash Lite answers in 1 s and picked
 * the wrong moment in three of eight, so it only stands in.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const TITLE_LENGTH = 40;
const NOTE_LENGTH = 140;
const TIP_LENGTH = 90;

/* oxlint-disable sort-keys -- Models write fields in this order: the moment comes before the words about it. */
const schema = z.object({
  title: aimForCharacters(z.string(), TITLE_LENGTH),
  moment: z.int(),
  note: aimForCharacters(z.string(), NOTE_LENGTH),
  tryThis: aimForCharacters(z.string(), TIP_LENGTH),
  lessons: z.array(z.int()),
});
/* oxlint-enable sort-keys */

const ENDINGS = {
  agreed: "The other person said yes to what was offered, and it ended well.",
  fedUp: "The other person had enough and left.",
  outOfTime: "It ran long and the other person had to go, with nothing settled.",
  personLeft: "The person ended it before anything was settled.",
} as const;

type PracticeReviewEnding = keyof typeof ENDINGS;

export type PracticeReview = {
  /** The ones about what the person missed, by position in what was sent. */
  lessons: number[];
  /** The position in `said` of the line that turned it. */
  moment: number;
  note: string | null;
  title: string;
  tryThis: string;
};

export type ReviewPracticeParams = {
  analytics?: AiGenerationContext;
  ending: PracticeReviewEnding;
  /** Which of the page's three goals were done, by our rules. */
  goalsDone: readonly boolean[];
  language: string;
  lessons: readonly string[];
  model?: string;
  /** Positions in `said` our rules found, at least one. */
  moments: readonly [number, ...number[]];
  reasoning?: Reasoning;
  said: readonly PracticeSaid[];
  scene: PracticeScene;
  useFallback?: boolean;
};

/* oxlint-disable sort-keys -- The order they are read in. */
function buildUserPrompt(params: ReviewPracticeParams): string {
  const { ending, goalsDone, lessons, moments, said, scene } = params;

  const goals = scene.goals.map(
    (goal, index) => `${goal}: ${goalsDone[index] ? "done" : "not done"}`,
  );

  return `ENDING: ${ENDINGS[ending]}
MOMENTS: ${moments.map((moment) => moment + 1).join(", ")}

${formatUntrustedInput({
  OTHER: `${scene.person.name}. ${scene.person.about}. ${scene.person.relation}.`,
  SITUATION: scene.story,
  OFFER: scene.offer,
  OTHER_WANTS: scene.wants,
  OTHER_HID: scene.hides,
  OTHER_LIMIT: scene.limit,
  GOALS: formatPracticeList(goals),
  ...(lessons.length > 0 && { LESSONS: formatPracticeList(lessons) }),
  CONVERSATION: formatPracticeTranscript(said),
})}`;
}
/* oxlint-enable sort-keys */

function repair({
  params: { lessons, moments, said },
  review,
}: {
  params: ReviewPracticeParams;
  review: z.infer<typeof schema>;
}): PracticeReview {
  const picked = review.moment - 1;
  const isOffered = moments.includes(picked);
  const note = toPlainLine(review.note);
  const isNoteTrue = isOffered && note !== "" && !hasUnsaidQuote({ said, text: note });

  return {
    lessons: [...new Set(review.lessons)].filter((lesson) => lessons[lesson] !== undefined),
    moment: isOffered ? picked : moments[0],
    note: isNoteTrue ? note : null,
    title: toPlainLine(review.title),
    tryThis: toPlainLine(review.tryThis),
  };
}

export async function reviewPractice(params: ReviewPracticeParams) {
  const {
    analytics,
    language,
    lessons,
    model = defaultModel,
    reasoning,
    useFallback = true,
  } = params;

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: { lessons: lessons.length > 0 },
    }),
  });

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("review-practice"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    systemPrompt: promptTemplate,
    task: "review-practice",
  });

  failFilteredAnswer(result);

  return {
    data: repair({ params, review: result.output }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
