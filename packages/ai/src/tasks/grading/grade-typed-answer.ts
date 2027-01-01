import "server-only";
import { getBaseLanguage, usesNonLatinScript } from "@zoonk/utils/languages";
import { getReadingScripts } from "@zoonk/utils/reading-script";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { decodeHtmlEntities } from "../_utils/html-entities";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import regionalFormsPrompt from "../_utils/regional-forms.prompt.md";
import { runObjectTask } from "../_utils/run-object-task";
import languagePracticePrompt from "./grade-typed-answer-language-practice.prompt.md";
import basePrompt from "./grade-typed-answer.prompt.md";
import {
  type TypedAnswerMatch,
  matchTypedAnswer,
  normalizeTypedAnswer,
} from "./typed-answer-match";

/**
 * In its eval, Luna and Haiku 5.5 got nearly every verdict right, Luna for less. Both now and then
 * claim a key point the answer never stated. Read side by side, Luna's feedback was as clear and
 * shorter, and Haiku's invented corrections for standard English.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite"] as const;
const INCOMPLETE_GRADE_MESSAGE = "AI provider didn't grade every key point of a typed answer";

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the model judges the whole answer before its key points can read as a checklist, then each key point from the answer's own words, and writes the feedback last, so it says that verdict. */
const keyPointsSchema = z.array(z.object({ number: z.number().int(), met: z.boolean() }));

const schema = z.object({
  isCorrect: z.boolean(),
  keyPoints: keyPointsSchema,
  feedback: z.string(),
});

const languagePracticeSchema = z.object({
  isCorrect: z.boolean(),
  keyPoints: keyPointsSchema,
  corrections: z.array(z.object({ wrong: z.string(), right: z.string() })),
  spelling: z.string().nullable(),
  feedback: z.string(),
});
/* oxlint-enable eslint/sort-keys */

type ModelGrade = z.infer<typeof schema> & {
  corrections?: TypedAnswerCorrection[];
  spelling?: string | null;
};

const languagePracticeSystemPrompt = `${basePrompt}\n${languagePracticePrompt}\n${regionalFormsPrompt}`;

export type TypedAnswerCorrection = { wrong: string; right: string };

/** `typo`: a spelling slip; `rounded`: a number rounded to the places typed. */
export type TypedAnswerGradeMethod = "exact" | "typo" | "rounded" | "model";

export type TypedAnswerGrade = {
  /**
   * In language practice, no form mistake may be left. A right answer may leave out a key point
   * that was only a detail.
   */
  isCorrect: boolean;
  /** Full credit for a code match; otherwise the share of key points met, 0 to 1. */
  score: number;
  /** Judged by meaning; null when code matched the answer without judging its ideas. */
  keyPoints: { text: string; met: boolean }[] | null;
  /** Language practice only; empty otherwise. */
  corrections: TypedAnswerCorrection[];
  /** Null when code matched the answer, since there is nothing to explain. */
  feedback: string | null;
  method: TypedAnswerGradeMethod;
  /**
   * The answer with its slips fixed. In language practice the model writes it and still decides
   * whether a slip changed the word's form, so a grade can have a spelling and still be wrong.
   */
  spelling: string | null;
};

export type GradeTypedAnswerParams = {
  question: string;
  keyPoints: string[];
  /** Compared in code before any model runs. */
  acceptedAnswers?: string[];
  sampleAnswer?: string | null;
  answer: string;
  language: string;
  /**
   * The language the answer is written in, whatever the key points' language. Set only in language
   * practice, where a spelling that changes a word's form is a mistake, not a slip.
   */
  practicedLanguage?: string | null;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function toGrade({
  corrections,
  feedback,
  isCorrect,
  keyPoints,
  method,
  metNumbers,
  spelling,
}: {
  corrections: TypedAnswerCorrection[];
  feedback: string | null;
  isCorrect: boolean;
  keyPoints: string[];
  method: TypedAnswerGradeMethod;
  metNumbers: ReadonlySet<number>;
  spelling: string | null;
}): TypedAnswerGrade {
  const graded = keyPoints.map((text, index) => ({ met: metNumbers.has(index + 1), text }));
  const metCount = graded.filter((keyPoint) => keyPoint.met).length;

  return {
    corrections,
    feedback,
    isCorrect: isCorrect && corrections.length === 0,
    keyPoints: graded,
    method,
    score: graded.length === 0 ? 0 : metCount / graded.length,
    spelling,
  };
}

/** Code already ignores case, spacing and punctuation, so a correction of only those isn't one. */
function changesTheAnswer(correction: TypedAnswerCorrection): boolean {
  return normalizeTypedAnswer(correction.wrong) !== normalizeTypedAnswer(correction.right);
}

/**
 * The model's, not the accepted answer code matched as a typo: "querés" is one letter from
 * "quieres" but no slip, and a fix keeps the learner's variety and wording.
 */
function getSlipFix({ answer, spelling }: { answer: string; spelling?: string | null }) {
  return spelling && changesTheAnswer({ right: spelling, wrong: answer }) ? spelling : null;
}

/** The model called an answer right that is spelled almost like the accepted one, so it was a slip. */
function getCloseSpelling({ isCorrect, match }: { isCorrect: boolean; match: TypedAnswerMatch }) {
  return isCorrect && (match.kind === "slip" || match.kind === "close")
    ? match.acceptedAnswer
    : null;
}

function getFormCorrections({
  corrections,
  practicedLanguage,
}: {
  corrections: TypedAnswerCorrection[];
  practicedLanguage?: string | null;
}): TypedAnswerCorrection[] {
  return practicedLanguage ? corrections.filter((correction) => changesTheAnswer(correction)) : [];
}

/**
 * A grade that leaves a key point without a verdict (or grades one twice) didn't grade the answer:
 * reading the missing ones as not met would call a right answer wrong and save it as a mistake.
 */
function gradesEveryKeyPoint({
  graded,
  keyPointCount,
}: {
  graded: readonly { number: number }[];
  keyPointCount: number;
}): boolean {
  const numbers = new Set(graded.map((keyPoint) => keyPoint.number));

  return (
    graded.length === keyPointCount &&
    numbers.size === keyPointCount &&
    [...numbers].every((number) => number >= 1 && number <= keyPointCount)
  );
}

function formatKeyPoints(keyPoints: string[]): string {
  return keyPoints.map((keyPoint, index) => `${index + 1}. ${keyPoint}`).join("\n");
}

function buildSystemPrompt({ language, practicedLanguage }: GradeTypedAnswerParams): string {
  return fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: practicedLanguage ?? undefined,
    template: practicedLanguage
      ? selectPromptVariants({
          template: languagePracticeSystemPrompt,
          variants: {
            kana: getBaseLanguage(practicedLanguage) === "ja",
            romanized:
              usesNonLatinScript(practicedLanguage) &&
              getReadingScripts(practicedLanguage).length === 0,
            twoScripts: getReadingScripts(practicedLanguage).length > 0,
          },
        })
      : basePrompt,
  });
}

function buildUserPrompt(params: GradeTypedAnswerParams): string {
  const answerBlock = formatUntrustedInput({ LEARNER_ANSWER: params.answer });

  const practiced = params.practicedLanguage
    ? `\n    PRACTICED_LANGUAGE: ${getPromptLanguageName({ language: params.practicedLanguage, userLanguage: params.language })}`
    : "";

  return `
    FEEDBACK_LANGUAGE: ${getPromptLanguageName({ language: params.language })}${practiced}
    QUESTION: ${params.question}
    KEY_POINTS:
${formatKeyPoints(params.keyPoints)}
    ACCEPTED_ANSWERS: ${(params.acceptedAnswers ?? []).join(" | ") || "none"}
    SAMPLE_ANSWER: ${params.sampleAnswer ?? "none"}

${answerBlock}
  `;
}

/**
 * A spelling slip or a rounded number is right unless the learner is practicing a language, where
 * writing the word or the number heard is the skill itself.
 */
function getCodeMethod({
  match,
  practicedLanguage,
}: {
  match: TypedAnswerMatch;
  practicedLanguage?: string | null;
}): TypedAnswerGradeMethod | null {
  if (match.kind === "exact") {
    return "exact";
  }

  return (match.kind === "typo" || match.kind === "rounded") && !practicedLanguage
    ? match.kind
    : null;
}

/**
 * A grade that skips a key point throws instead of counting it as missed, so a grading failure
 * never reads as the learner's mistake.
 */
export async function gradeTypedAnswer(params: GradeTypedAnswerParams) {
  const { analytics, keyPoints, model = defaultModel, reasoning, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);

  const match = matchTypedAnswer({
    acceptedAnswers: params.acceptedAnswers ?? [],
    answer: params.answer,
    language: params.practicedLanguage ?? params.language,
  });

  const codeMethod = getCodeMethod({ match, practicedLanguage: params.practicedLanguage });

  if (codeMethod) {
    const data: TypedAnswerGrade = {
      corrections: [],
      feedback: null,
      isCorrect: true,
      keyPoints: null,
      method: codeMethod,
      score: 1,
      spelling: match.kind === "typo" ? match.acceptedAnswer : null,
    };

    return { data, provenance: null, systemPrompt, usage: null, userPrompt };
  }

  const { provenance, result } = await runObjectTask<ModelGrade>({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema: params.practicedLanguage ? languagePracticeSchema : schema,
    serviceTier: taskServiceTier("grade-typed-answer"),
    systemPrompt,
    task: "grade-typed-answer",
    useFallback,
    userPrompt,
  });

  if (!gradesEveryKeyPoint({ graded: result.output.keyPoints, keyPointCount: keyPoints.length })) {
    throw new Error(INCOMPLETE_GRADE_MESSAGE);
  }

  const metNumbers = new Set(
    result.output.keyPoints.filter((keyPoint) => keyPoint.met).map((keyPoint) => keyPoint.number),
  );

  return {
    data: toGrade({
      corrections: getFormCorrections({
        corrections: result.output.corrections ?? [],
        practicedLanguage: params.practicedLanguage,
      }),
      feedback: decodeHtmlEntities(result.output.feedback),
      isCorrect: result.output.isCorrect,
      keyPoints,
      metNumbers,
      method: "model",
      spelling: params.practicedLanguage
        ? getSlipFix({ answer: params.answer, spelling: result.output.spelling })
        : getCloseSpelling({ isCorrect: result.output.isCorrect, match }),
    }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
