import "server-only";
import { createHash } from "node:crypto";
import { type GoalUnderstanding, type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { db, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { GOAL_PURPOSES } from "@zoonk/utils/goal-purpose";
import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { composeGoalWords, readClarifications } from "../../../goals/goal-clarifications";
import { statedLevelSchema } from "../../../learner/placement/placement-contract";
import { isNamedExam } from "./exam-facts";

/** Every field the reading keeps, so a reused reading loses none of them. */
const understoodGoalFields = {
  breadth: z.enum(["field", "bounded"]).optional(),
  classTest: z.literal(true).optional(),
  contentCountry: z.string().optional(),
  countryDependent: z.boolean(),
  displayName: z.string().optional(),
  examCountries: z.array(z.string()).optional(),
  examDay: z.enum(["booked", "official"]).optional(),
  examMonth: z.number().optional(),
  examName: z.string().optional(),
  examNotBooked: z.literal(true).optional(),
  examOption: z.string().optional(),
  examSubjects: z.array(z.string()).optional(),
  examTarget: z.enum(["admission", "position", "score"]).optional(),
  examYear: z.number().optional(),
  institution: z.string().optional(),
  kind: z.enum(["learn", "exam", "language"]),
  languageFocus: z.enum(LANGUAGE_FOCUSES).optional(),
  level: z.string().optional(),
  nativeLanguage: z.string().optional(),
  ownLevel: statedLevelSchema.optional(),
  purpose: z.enum(GOAL_PURPOSES).optional(),
  reason: z.string().optional(),
  role: z.string().optional(),
  subject: z.string(),
  subjectIsDiscipline: z.boolean(),
  targetCourse: z.string().optional(),
  targetDate: z.string().optional(),
  targetLanguage: z.string().optional(),
  targetPosition: z.string().optional(),
  targetRegion: z.string().optional(),
  targetScore: z.string().optional(),
  title: z.string(),
  weakTopics: z.array(z.string()).optional(),
} satisfies Record<keyof UnderstoodGoal, z.ZodType>;

const understoodGoalSchema = z.object(understoodGoalFields);

const storedUnderstandingSchema = z.discriminatedUnion("route", [
  z.object({ question: z.string(), route: z.literal("explain") }),
  z.object({ instrument: z.string(), route: z.literal("instrument") }),
  z.object({
    choices: z.array(z.string()),
    offersMaterial: z.literal(true).optional(),
    question: z.string(),
    route: z.literal("unclear"),
  }),
  z.object({ route: z.literal("unsafe") }),
  z.strictObject({
    goals: z.array(understoodGoalSchema).min(1),
    offersMaterial: z.literal(true).optional(),
    route: z.literal("goals"),
  }),
]) satisfies z.ZodType<GoalUnderstanding>;

/**
 * The learner's first words match however they're cased or accented; an answer matches only as
 * typed, since "avó" and "avô" are different people. A conversation has no turn limit and can
 * outgrow the database's unique index.
 */
export function readingKey({
  prompt,
  clarifications: value,
}: {
  prompt: string;
  clarifications: unknown;
}) {
  const clarifications = readClarifications(value);
  const words = normalizeString(prompt);

  if (clarifications.length === 0) {
    return words;
  }

  const conversation = composeGoalWords({ clarifications, prompt: words });
  return `answers:${createHash("sha256").update(conversation).digest("hex")}`;
}
type CacheKey = { language: string; normalizedPrompt: string; userId: string };

/** Learner-private reuse lasts one day regardless of prompt version; deployments must not reread stored words automatically. */
export async function findCachedUnderstanding({
  language,
  now,
  normalizedPrompt,
  userId,
}: CacheKey & { now: Date }): Promise<GoalUnderstanding | null> {
  const row = await db.query.goalUnderstandings.findFirst({
    where: { language, normalizedPrompt, userId },
  });

  // Relative dates ("this year", "in 6 months") resolve against the day: reuse lasts a day.
  if (!row || now.getTime() - row.generatedAt.getTime() > MS_PER_DAY) {
    return null;
  }

  const parsed = storedUnderstandingSchema.safeParse(row.result);
  return parsed.success ? parsed.data : null;
}

/** Only a reading that names no exam completes without a model call; one that does waits for its run's exam lookup. */
export async function findCompletableUnderstanding(
  key: CacheKey & { now: Date },
): Promise<GoalUnderstanding | null> {
  const cached = await findCachedUnderstanding(key);

  if (cached?.route === "goals" && cached.goals.some(isNamedExam)) {
    return null;
  }

  return cached;
}

export async function saveUnderstanding({
  language,
  normalizedPrompt,
  provenance,
  result,
  userId,
}: CacheKey & {
  provenance: { model: string; promptVersion: string; runId: string };
  result: GoalUnderstanding;
}) {
  const { model, promptVersion, runId } = provenance;

  const data = { generatedAt: new Date(), model, promptVersion, result, runId };

  await db
    .insert(tables.goalUnderstandings)
    .values({ ...data, language, normalizedPrompt, userId })
    .onConflictDoUpdate({
      set: data,
      target: [
        tables.goalUnderstandings.userId,
        tables.goalUnderstandings.language,
        tables.goalUnderstandings.normalizedPrompt,
      ],
    });
}
