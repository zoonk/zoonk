import { z } from "zod";
import { type CountedThings } from "../images/counted-things";
import { findHeardPickProblems } from "./heard-lesson-checks";
import { type HeardPick, heardPictureRequestSchema } from "./heard-lesson-schema";

/**
 * A picture its lesson already has, by its number in `PICTURES`, or a new one. `from` comes first in both, as the
 * prompt shows it: a provider that holds an answer to this order fails one that starts with anything else.
 */
const pictureSchema = z.union([
  z.object({ from: z.literal("lesson"), number: z.number().int() }),
  z.object({ from: z.literal("new"), ...heardPictureRequestSchema.shape }),
]);

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what's heard comes first, then what's seen, then what's touched. */
const optionSchema = z.object({
  says: z.string(),
  picture: pictureSchema,
  isRight: z.boolean(),
  feedback: z.string(),
});

const questionSchema = z.object({
  difficulty: z.enum(["easy", "medium", "hard"]),
  says: z.string(),
  words: z.string().nullable(),
  picture: pictureSchema.nullable(),
  options: z.array(optionSchema),
});

export const heardQuestionsSchema = z.object({ questions: z.array(questionSchema) });
/* oxlint-enable eslint/sort-keys */

/** More questions on a skill for children who don't read yet, asked like those of its lesson. */
export type HeardQuestions = z.infer<typeof heardQuestionsSchema>;
export type WrittenHeardQuestion = HeardQuestions["questions"][number];
type AskedPicture = z.infer<typeof pictureSchema>;

/** What a picture shows, as whoever draws it was asked. */
export type LessonPictureRequest = { alt: string; counted: CountedThings | null; prompt: string };

const MOST_NEW = 1;

/**
 * Whether somebody has to draw it. Things to count are repeated by code from one drawing, so the lesson's own things
 * in another number cost nothing.
 */
function isDrawnAnew(picture: AskedPicture, lesson: readonly LessonPictureRequest[]): boolean {
  return (
    picture.from === "new" &&
    !(picture.counted && lesson.some(({ counted }) => counted?.look === picture.counted?.look))
  );
}

function listPictures({ options, picture }: WrittenHeardQuestion): AskedPicture[] {
  return [...(picture ? [picture] : []), ...options.map((option) => option.picture)];
}

/** Its pictures as requests, whichever they come from. Null when it names one the lesson doesn't have. */
export function toHeardPick({
  pictures,
  question: { difficulty: _difficulty, options, picture, ...question },
}: {
  pictures: readonly LessonPictureRequest[];
  question: WrittenHeardQuestion;
}): HeardPick | null {
  const find = (asked: AskedPicture): LessonPictureRequest | null => {
    if (asked.from === "lesson") {
      return pictures[asked.number - 1] ?? null;
    }

    const { alt, counted, prompt } = asked;
    return { alt, counted, prompt };
  };

  const shown = picture && find(picture);

  const answers = options.flatMap((option) => {
    const found = find(option.picture);
    return found ? [{ ...option, picture: found }] : [];
  });

  return (picture && !shown) || answers.length < options.length
    ? null
    : {
        ...question,
        kind: "pick",
        options: answers,
        parts: [],
        picture: shown,
        skill: 1,
        standsAlone: true,
      };
}

/** What code can tell of a question before anything is drawn or said. */
export function findHeardQuestionProblems({
  pictures,
  question,
}: {
  pictures: readonly LessonPictureRequest[];
  question: WrittenHeardQuestion;
}): string[] {
  const pick = toHeardPick({ pictures, question });
  const drawn = listPictures(question).filter((picture) => isDrawnAnew(picture, pictures)).length;

  return [
    ...(pick ? findHeardPickProblems(pick) : ["It names a picture the lesson doesn't have."]),
    ...(drawn > MOST_NEW
      ? [
          `It asks for ${drawn} new pictures; ${MOST_NEW} is the most, and the rest are the lesson's.`,
        ]
      : []),
  ];
}
