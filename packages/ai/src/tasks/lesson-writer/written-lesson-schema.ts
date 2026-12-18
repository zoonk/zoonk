import { z } from "zod";
import { imageRequestSchema, numberedImageRequestSchema } from "../images/image-request-schema";
import { GENERATED_ITEM_SCHEMAS } from "../items/item-schemas";
import {
  type LessonScreen,
  type LessonScreenKind,
  isPlannedActivity,
} from "../lesson-spec/lesson-spec-rules";
import { writtenLessonVisualOf, writtenVisualSchema } from "../visuals/visual-schema";

export const MIN_OPTIONS = 2;
export const MAX_GUESS_OPTIONS = 4;
export const MAX_CHECK_OPTIONS = 5;
const MAX_DECISION_OPTIONS = 3;
const MIN_WORKED_STEPS = 2;

export const LESSON_MAP_SHAPES = ["hub", "nested"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the kind comes first, then the setup, then the answers. */

const visual = writtenVisualSchema.nullable();

const hookGuessScreen = z.object({
  kind: z.literal("hookGuess"),
  question: z.string(),
  options: z
    .array(z.object({ text: z.string(), isCorrect: z.boolean() }))
    .min(MIN_OPTIONS)
    .max(MAX_GUESS_OPTIONS),
  reveal: z.string(),
  image: imageRequestSchema,
  visual,
});

const hookTextScreen = z.object({
  kind: z.literal("hookText"),
  text: z.string(),
  image: imageRequestSchema,
  visual,
});

const explanationScreen = z.object({
  kind: z.literal("explanation"),
  title: z.string(),
  text: z.string(),
  /** The idea in a moment of daily life, shown to every learner without one from their own life. */
  everydayExample: z.string().nullable(),
  image: imageRequestSchema,
  visual,
  /** `content` is `{ fields, data }` as JSON text, which code validates like an activity's. */
  explore: z.object({ template: z.string(), content: z.string() }).nullable(),
});

const workedExampleScreen = z.object({
  kind: z.literal("workedExample"),
  title: z.string(),
  problem: z.string(),
  steps: z.array(z.object({ text: z.string(), math: z.string().nullable() })).min(MIN_WORKED_STEPS),
  result: z.string(),
  image: imageRequestSchema,
  visual,
});

const checkScreen = z.object({
  kind: z.literal("check"),
  context: z.string().nullable(),
  question: z.string(),
  options: z
    .array(
      z.object({
        text: z.string(),
        isCorrect: z.boolean(),
        reason: z.string(),
        picture: imageRequestSchema,
      }),
    )
    .min(MIN_OPTIONS)
    .max(MAX_CHECK_OPTIONS),
  image: numberedImageRequestSchema,
  visual,
});

/**
 * Code recomputes the answer, turns each common mistake into a wrong option and stores the problem
 * as an item, so reviews can use new numbers.
 */
const mathCheckScreen = z.object({
  kind: z.literal("mathCheck"),
  context: z.string().nullable(),
  question: z.string(),
  math: GENERATED_ITEM_SCHEMAS.numeric.shape.math,
  /** Why the right answer is right, with `{name}` placeholders instead of computed numbers. */
  correctReason: z.string(),
  image: imageRequestSchema,
});

const typedAnswerScreen = z.object({
  kind: z.literal("typedAnswer"),
  context: z.string().nullable(),
  question: z.string(),
  keyPoints: z.array(z.string()).min(1),
  sampleAnswer: z.string(),
  acceptedAnswers: z.array(z.string()),
  visual,
});

const CONSEQUENCE_KINDS = ["computed", "quoted", "shown"] as const;

/**
 * The learner's unscored move in a situation, before the idea is explained. Each option's
 * consequence is computed (its arithmetic shown), quoted (a sentence of a teaching screen, copied
 * exactly, that code checks) or shown (what the move made). Code drops a consequence it can't
 * prove and falls back to a guess.
 */
const quotedSentence = z.object({
  screen: z.number().int(),
  quote: z.string(),
  source: z.string().nullable(),
  limit: z.string().nullable(),
});

const consequence = z.object({
  kind: z.enum(CONSEQUENCE_KINDS),
  text: z.string(),
  quote: quotedSentence.nullable(),
});

const decisionOption = z.object({ text: z.string(), isSound: z.boolean(), consequence });

/** No picture: the learner acts on it, and a picture that fails to draw would leave them blind. */
const decisionScreen = z.object({
  kind: z.literal("decision"),
  instruction: z.string(),
  context: z.string().nullable(),
  options: z.array(decisionOption).min(MIN_OPTIONS).max(MAX_DECISION_OPTIONS),
  visual,
});

/** Reopens its decision; code copies the decision and gives it this instruction. */
const wayBackScreen = z.object({ kind: z.literal("wayBack"), instruction: z.string() });

/** `content` is JSON text, since each template has its own fields that code validates. */
const activityScreen = z.object({
  kind: z.literal("activity"),
  template: z.string(),
  content: z.string(),
});

/**
 * The earlier screen's sentence that decides the right answer, copied exactly so the app can mark
 * it beside a wrong answer. Code drops a quote that isn't on that screen.
 */
const basis = z.object({ screen: z.number().int(), quote: z.string() }).nullable();

const checkScreenWithBasis = checkScreen.extend({ basis, standsAlone: z.boolean().nullable() });
const mathCheckScreenWithBasis = mathCheckScreen.extend({ basis });
const typedAnswerScreenWithBasis = typedAnswerScreen.extend({ basis });

/** The lesson map; code cleans it without cutting ideas (`normalizeLessonMap`). */
export const lessonMapSchema = z.object({
  shape: z.enum(LESSON_MAP_SHAPES),
  ideas: z.array(z.object({ label: z.string(), text: z.string() })),
});

/* oxlint-enable eslint/sort-keys */

/** One schema per written kind, so variants can ask for exactly the kind they rewrite. */
export const WRITTEN_SCREEN_SCHEMAS = {
  activity: activityScreen,
  check: checkScreen,
  decision: decisionScreen,
  explanation: explanationScreen,
  hookGuess: hookGuessScreen,
  hookText: hookTextScreen,
  mathCheck: mathCheckScreen,
  typedAnswer: typedAnswerScreen,
  wayBack: wayBackScreen,
  workedExample: workedExampleScreen,
} as const;

/**
 * What a lesson call can write: a chart or plot drawn from a table only with `DATA`, and a typed
 * answer only for exams that ask short written answers, so a call never reads shapes core rejects.
 */
export type WrittenLessonScope = { data: boolean; shortAnswers: boolean; situations: boolean };

function screenUnion<LEAD extends z.ZodRawShape>({
  data,
  lead,
  shortAnswers,
  situations,
}: WrittenLessonScope & { lead: LEAD }) {
  const drawing = writtenLessonVisualOf({ data }).nullable();

  const withLead = <SHAPE extends z.ZodRawShape>(screen: z.ZodObject<SHAPE>) =>
    z.object({ ...lead, ...screen.shape });

  const drawn = <SHAPE extends z.ZodRawShape>(screen: z.ZodObject<SHAPE>) =>
    withLead(screen.extend({ visual: drawing }));

  return z.union([
    drawn(hookGuessScreen),
    drawn(hookTextScreen),
    drawn(explanationScreen),
    drawn(workedExampleScreen),
    drawn(checkScreenWithBasis),
    withLead(mathCheckScreenWithBasis),
    ...(shortAnswers ? [drawn(typedAnswerScreenWithBasis)] : []),
    withLead(activityScreen),
    ...(situations ? [drawn(decisionScreen), withLead(wayBackScreen)] : []),
  ]);
}

export function writtenLessonSchemaOf(scope: WrittenLessonScope) {
  return z.object({
    screens: z.array(screenUnion({ ...scope, lead: {} })),
    summary: lessonMapSchema,
  });
}

/** A screen with its number first, the shape the fix reads its lesson in and answers in. */
export function numberedScreenSchemaOf(scope: WrittenLessonScope) {
  return screenUnion({ ...scope, lead: { screen: z.number().int() } });
}

const writtenScreenSchema = screenUnion({
  data: true,
  lead: {},
  shortAnswers: true,
  situations: true,
});

export type WrittenScreen = z.infer<typeof writtenScreenSchema>;
export type WrittenScreenKind = WrittenScreen["kind"];
export type WrittenLessonMap = z.infer<typeof lessonMapSchema>;

/** A lesson map as it's saved and drawn; maps saved before labels existed have none. */
export type LessonMap = {
  ideas: { label?: string; text: string }[];
  shape: (typeof LESSON_MAP_SHAPES)[number];
};

/** The writer's lesson, its map already through `normalizeLessonMap`. */
export type WrittenLesson = { screens: WrittenScreen[]; summary: LessonMap };

const WRITTEN_KINDS_BY_SCREEN: Readonly<Record<LessonScreenKind, readonly WrittenScreenKind[]>> = {
  activity: ["activity"],
  application: ["check", "mathCheck"],
  check: ["check", "mathCheck"],
  decision: ["decision"],
  explanation: ["explanation"],
  guess: ["hookGuess"],
  hook: ["hookText"],
  wayBack: ["wayBack"],
  workedExample: ["workedExample"],
};

/**
 * Learners would rather pick than type an answer, so a check or the application is typed only for
 * exams that ask short written answers (`shortAnswers`).
 */
export function getWrittenKinds({
  activityTemplate,
  kind,
  shortAnswers,
}: Pick<LessonScreen, "activityTemplate" | "kind"> & {
  shortAnswers: boolean;
}): readonly WrittenScreenKind[] {
  if (isPlannedActivity({ activityTemplate, kind })) {
    return WRITTEN_KINDS_BY_SCREEN.activity;
  }

  const kinds = WRITTEN_KINDS_BY_SCREEN[kind];

  return shortAnswers && (kind === "check" || kind === "application")
    ? [...kinds, "typedAnswer"]
    : kinds;
}
