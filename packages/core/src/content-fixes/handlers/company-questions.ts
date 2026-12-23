import { type TransactionClient, sql } from "@zoonk/db";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { toStoredItem } from "../../library/items/item-content";
import {
  MAX_CHOICE_OPTIONS,
  MIN_CHOICE_OPTIONS,
} from "../../library/steps/contract/content-schemas";
import { createHandler } from "./company-create";
import { idSchema } from "./fix-handler";
import { checkItemContent } from "./item-content-rules";
import { MAX_SCREEN_TEXT } from "./lesson-screens/limits";
import { retireItem } from "./practice";

const text = z.string().trim().min(1).max(MAX_SCREEN_TEXT);

const questionFields = z.strictObject({
  context: text.optional(),
  lessonId: idSchema,
  options: z
    .array(z.strictObject({ isCorrect: z.boolean(), reason: text, text }))
    .min(MIN_CHOICE_OPTIONS)
    .max(MAX_CHOICE_OPTIONS),
  question: text,
});

type QuestionFields = z.infer<typeof questionFields>;

/** The options as stored, since practice shuffles them once, and what the question trains. */
const questionRow = questionFields.extend({
  content: z.record(z.string(), z.json()),
  skillId: idSchema,
});

function toContent({ context, options, question }: QuestionFields) {
  const { content } = toStoredItem({
    context: context ?? null,
    difficulty: "medium",
    fixedOrder: false,
    format: "multipleChoice",
    image: null,
    options: options.map((option) => ({ ...option, misconception: null })),
    question,
    visual: null,
  });

  return z.record(z.string(), z.json()).parse(content);
}

function findLesson(db: TransactionClient, id: string) {
  return db.lesson.findUniqueOrThrow({
    select: {
      language: true,
      skills: { orderBy: [{ createdAt: "asc" }, { skillId: "asc" }], take: 1 },
      visibility: true,
    },
    where: { id },
  });
}

/** A question practice and review ask about a lesson, besides the ones its own screens ask. */
export const itemCreate = createHandler({
  example: {
    lessonId: "0193cfe6-604d-7fb2-ad00-f968c7542841",
    options: [
      { isCorrect: true, reason: "A bent knee means it's too low.", text: "Raise the saddle" },
      { isCorrect: false, reason: "That bends the knee more.", text: "Lower the saddle" },
    ],
    question: "Your knee is bent with your heel on the low pedal. What do you do?",
  },
  fields: questionFields,
  model: "Item",
  named: ({ lessonId }) => lessonId,
  planRoots: ({ skillId }) => ({ skillIds: [skillId] }),
  prepare: async (db, { allocated, fields, id }) => {
    const { language, skills } = await findLesson(db, fields.lessonId);
    const [taught] = skills;

    if (!taught) {
      return { problem: "Learners don't get this lesson now, so nobody would be asked." };
    }

    const content = allocated?.content ?? toContent(fields);

    const checked = checkItemContent({
      allowUnchanged: true,
      byCompany: true,
      inPlace: false,
      item: { content, format: "multipleChoice", id, language },
      sent: content,
    });

    return "ok" in checked
      ? { problem: checked.problem }
      : { row: { ...fields, content, skillId: taught.skillId } };
  },
  row: questionRow,
  rules:
    "create: { lessonId, question, options: [{ text, isCorrect, reason }], context? } adds a question practice and review ask about the lesson, which its own screens don't. 2 to 5 options, exactly one correct, a reason on every one. A check in the lesson is asked again already.",
  table: sql`items`,
  toFields: ({ content: _content, skillId: _skillId, ...fields }) => fields,
  undo: retireItem,
  unit: (id) => ({ id, kind: "item" }),
  write: async (tx, { id, organizationId, row }, { fixId, now }) => {
    const { language, visibility } = await findLesson(tx, row.lessonId);

    await tx.item.create({
      data: {
        content: row.content,
        difficulty: 0,
        format: "multipleChoice",
        generatedAt: now,
        id,
        language,
        model: COMPANY_WRITER,
        organizationId,
        promptVersion: "create",
        runId: fixId,
        skillId: row.skillId,
        teamOnly: visibility === "private",
      },
    });
  },
});
