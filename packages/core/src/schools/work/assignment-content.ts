import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { storedItemSchema } from "../../library/items/item-content";
import { itemImageSchema } from "../../library/items/item-image";
import { itemSetViewSchema } from "../../library/items/item-set-view";
import { countedPlaceSchema } from "../../library/lessons/heard/count-places";
import { writingStageSchema } from "../places/writing-stages-schema";
import { stepsSchema } from "../writing/rubric-point";
import { textToReadFirstSchema } from "../writing/text-to-read-first";
import { askedQuestionSchema } from "./asked-question";
import { FILE_ANSWERS } from "./file-answers";
import { countChoices } from "./question-choices";

/** One answer of a question that's heard: what's drawn, and the clips of its name and of its reason. */
const heardAnswerSchema = z.object({
  nameUrl: z.string(),
  picture: itemImageSchema,
  reasonUrl: z.string(),
});

/** What a child who doesn't read yet sees and hears. Its own picture is the question's. */
const givenHeardSchema = z.object({
  /** In the question's own order. */
  answers: z.array(heardAnswerSchema),
  /** Each thing on its picture to count, in the order it's counted. Empty for one with nothing to count. */
  count: z.array(countedPlaceSchema),
  questionUrl: z.string(),
});

/**
 * A question copied into what was given, so nothing written later moves it. What a student answers
 * names a choice by its place in this copy, whatever order their version showed it in.
 */
const givenQuestionSchema = z
  .object({
    /** The official exam's own code it was picked for. One topic of the curriculum may be several of an exam's. */
    askId: uuidSchema().optional(),
    /** Who added a question of their own, by their id at this school. */
    byId: uuidSchema().optional(),
    citation: z.string().nullable(),
    /** Its key was wrong: everyone gets the points, sheets read later included. */
    everyoneGetsPoints: z.literal(true).optional(),
    /** Its key was wrong and nobody has the right one, so an answer to it says nothing of what someone knows. */
    hasNoKey: z.literal(true).optional(),
    /** Only for one written for children who don't read yet. */
    heard: givenHeardSchema.optional(),
    id: uuidSchema(),
    /** The bank's question it was copied from. Null for one the teacher wrote. */
    itemId: uuidSchema().nullable(),
    language: z.string(),
    /** The question it was copied from in an earlier test for many classes, by the first one's id. */
    originalId: uuidSchema().optional(),
    picture: itemImageSchema.nullable(),
    points: z.number().positive(),
    /** The passage, recording or case it shares with the questions beside it. */
    set: itemSetViewSchema.nullable(),
    skillId: uuidSchema().nullable(),
  })
  .and(storedItemSchema);

export type GivenQuestion = z.infer<typeof givenQuestionSchema>;

/** One version's questions in the order they're asked, each with the order of its choices. */
const versionSchema = z
  .array(z.strictObject({ choices: z.array(z.int().min(0)), questionId: uuidSchema() }))
  .min(1);

export type GivenVersion = z.infer<typeof versionSchema>;

/** The one everyone gets, unless more were made. */
export const FIRST_VERSION = "A";

const versionLetterSchema = z.string().regex(/^[A-Z]$/u);

function isEveryPlaceOnce(order: readonly number[], count: number) {
  return order.length === count && new Set(order).size === count && Math.max(-1, ...order) < count;
}

const questionsSchema = z
  .strictObject({
    questions: z.array(givenQuestionSchema).min(1),
    /** By letter. The first is A; a shorter one can be made for who needs it. */
    versions: z
      .record(versionLetterSchema, versionSchema)
      .refine((versions) => "A" in versions, { error: "Version A is missing" }),
  })
  .superRefine(({ questions, versions }, context) => {
    const byId = new Map(questions.map((question) => [question.id, question]));

    if (byId.size !== questions.length) {
      context.addIssue({ code: "custom", message: "Two questions have one id" });
    }

    for (const [letter, version] of Object.entries(versions)) {
      const asked = new Set(version.map(({ questionId }) => questionId));

      const fits = version.every(({ choices, questionId }) => {
        const question = byId.get(questionId);
        return question && isEveryPlaceOnce(choices, countChoices(question));
      });

      if (!fits || asked.size !== version.length) {
        context.addIssue({
          code: "custom",
          message: `Version ${letter} doesn't fit its questions`,
        });
      }
    }
  });

/** A test its teacher is still making, which may have no question yet. Its versions are made when it's given. */
export const testDraftSchema = z.strictObject({
  questions: z.array(givenQuestionSchema),
  versions: z.strictObject({}),
});

const rubricRowSchema = z.strictObject({
  /** The class's own curriculum asks for it by this code. */
  code: z.string().nullable(),
  criterion: z.string(),
  description: z.string(),
  id: uuidSchema(),
  /** Two texts with one key are read for the same thing, step by step. Null for a teacher's own. */
  key: z.string().nullable().default(null),
  /** How a child writes, first to last, in place of steps: the one point of a check of early writing. */
  stages: z.array(writingStageSchema).min(1).nullable().default(null),
  steps: stepsSchema.default(null),
});

const writingSchema = z.strictObject({
  language: z.string(),
  prompt: z.string(),
  /** Empty when the teacher reads without one. */
  rubric: z.array(rubricRowSchema),
  /** Which kind of text it is. Null for one that may be any. */
  textKind: z.enum(WRITING_KINDS).nullable().default(null),
  /** What they read before they write. */
  texts: z.array(textToReadFirstSchema).default([]),
});

const readAloudSchema = z.strictObject({
  /** Whoever wrote a text in the public domain. */
  author: z.string().nullable(),
  language: z.string(),
  text: z.string(),
  title: z.string(),
});

const fileSchema = z.strictObject({
  accepts: z.array(z.enum(FILE_ANSWERS)).min(1),
  prompt: z.string(),
  texts: z.array(textToReadFirstSchema).default([]),
});

/** Its id and version say what's played. This is what its questions said when it was given. */
const lessonSchema = z.strictObject({ questions: z.array(askedQuestionSchema) });

/** `Assignment.content` by kind. */
export const assignmentContentSchemas = {
  file: fileSchema,
  lesson: lessonSchema,
  practice: questionsSchema,
  quickCheck: questionsSchema,
  readAloud: readAloudSchema,
  test: questionsSchema,
  writing: writingSchema,
};

export type RubricRow = z.infer<typeof rubricRowSchema>;

type AssignmentKind = keyof typeof assignmentContentSchemas;

export type AssignmentContent<Kind extends AssignmentKind = AssignmentKind> = z.infer<
  (typeof assignmentContentSchemas)[Kind]
>;

/** Throws on content that doesn't fit its kind: what was given is never half read. */
export function readAssignmentContent<Kind extends AssignmentKind>(assignment: {
  content: unknown;
  kind: Kind;
}): AssignmentContent<Kind> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The schema was picked by `kind`, so what it returns belongs to that kind.
  return assignmentContentSchemas[assignment.kind].parse(
    assignment.content,
  ) as AssignmentContent<Kind>;
}
