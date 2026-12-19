import { z } from "zod";

/** A typed answer to one question: room for a sentence or two, well inside a goal's details. */
export const MAX_CLARIFICATION_ANSWER_LENGTH = 500;

export const goalClarificationSchema = z.object({
  answer: z.string(),
  choices: z.array(z.string()),
  question: z.string(),
});

/** One question the reading asked about the learner's words, and their answer. */
export type GoalClarification = z.infer<typeof goalClarificationSchema>;

/** A stored list is read through its shape, so a malformed row reads as no answers. */
export function readClarifications(value: unknown): GoalClarification[] {
  const parsed = z.array(goalClarificationSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

/**
 * What a model reads as the learner's goal: their words, then each question asked and the answer.
 * Their words alone are what the app shows back as theirs.
 */
export function composeGoalWords({
  clarifications,
  prompt,
}: {
  clarifications: readonly GoalClarification[];
  prompt: string;
}): string {
  return [prompt, ...clarifications.map(({ answer, question }) => `${question}\n${answer}`)].join(
    "\n\n",
  );
}
