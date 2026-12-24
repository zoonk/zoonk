import { z } from "zod";
import { storedItemSchema } from "../../library/items/item-content";
import { type GivenQuestion } from "../work/assignment-content";
import { newQuestionId } from "./hold-test";

const MAX_WORDS = 2000;
const MOST_CHOICES = 5;

export const ownChoiceSchema = z.strictObject({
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
  language,
  own,
  skillId,
}: {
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
