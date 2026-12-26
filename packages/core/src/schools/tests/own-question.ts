import { z } from "zod";
import { storedItemSchema } from "../../library/items/item-content";
import { type GivenQuestion } from "../work/assignment-content";
import { newQuestionId } from "./hold-test";

const MAX_WORDS = 2000;
const MOST_CHOICES = 5;

const ownChoiceSchema = z.strictObject({
  kind: z.literal("choice"),
  options: z.array(z.string().trim().min(1).max(MAX_WORDS)).min(2).max(MOST_CHOICES),
  right: z
    .int()
    .min(0)
    .max(MOST_CHOICES - 1),
  text: z.string().trim().min(1).max(MAX_WORDS),
});

export const ownQuestionSchema = z.discriminatedUnion("kind", [
  ownChoiceSchema,
  z.strictObject({
    kind: z.literal("written"),
    /** What a good answer says, for whoever checks it. */
    sample: z.string().trim().max(MAX_WORDS),
    text: z.string().trim().min(1).max(MAX_WORDS),
  }),
]);

export type OwnQuestion = z.input<typeof ownQuestionSchema>;

/** A question that's only this test's: a teacher wrote it, or a model did and they accepted it. */
export function toQuestion({
  byId,
  language,
  own,
  skillId,
}: {
  /** The teacher who wrote it. Null for a colleague's, in a copy of their test. */
  byId: string | null;
  language: string;
  own: z.output<typeof ownQuestionSchema>;
  skillId: string | null;
}): GivenQuestion {
  const shared = { context: null, image: null, visual: null };

  const stored =
    own.kind === "choice"
      ? {
          content: {
            ...shared,
            fixedOrder: false,
            options: own.options.map((text, index) => ({
              isCorrect: index === own.right,
              misconception: null,
              reason: "",
              text,
            })),
            question: own.text,
            select: 1,
          },
          format: "multipleChoice",
        }
      : {
          content: {
            ...shared,
            acceptedAnswers: [],
            keyPoints: [own.sample || own.text],
            question: own.text,
            sampleAnswer: own.sample,
          },
          format: "typed",
        };

  return {
    ...storedItemSchema.parse(stored),
    ...(byId && { byId }),
    citation: null,
    id: newQuestionId(),
    itemId: null,
    language,
    picture: null,
    points: 1,
    set: null,
    skillId,
  };
}

/** One a teacher wrote, as they'd type it again. Null for one whose key was wrong and nobody has the right one. */
export function readOwnQuestion(question: GivenQuestion): OwnQuestion | null {
  if (question.hasNoKey) {
    return null;
  }

  if (question.format === "typed") {
    return {
      kind: "written",
      sample: question.content.sampleAnswer,
      text: question.content.question,
    };
  }

  return question.format === "multipleChoice"
    ? {
        kind: "choice",
        options: question.content.options.map(({ text }) => text),
        right: question.content.options.findIndex(({ isCorrect }) => isCorrect),
        text: question.content.question,
      }
    : null;
}
