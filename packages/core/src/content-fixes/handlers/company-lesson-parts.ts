import { toTypedAnswerKey } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type TransactionClient, asc, foundRow, matching, tables } from "@zoonk/db";
import { z } from "zod";
import { getContentOwner } from "../../library/_utils/content-organization";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import {
  questionItemData,
  screenQuestionSchema,
} from "../../library/lessons/_utils/screen-question-item";
import { toCheckQuestion } from "../../library/steps/_utils/check-question";
import {
  describeContentIssues,
  safeParseStepContent,
} from "../../library/steps/contract/step-contract";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import { isAskedAs } from "../_utils/origin-id";
import { PRIVATE_CONTENT, refuse } from "../_utils/resolved-change";
import { QUESTION_READERS, questionPartProblem } from "./bank-item";
import { createHandler } from "./company-create";
import { buddyAnswerRemoval, explanationRemoval } from "./company-removals";
import { idSchema } from "./fix-handler";
import { fillAddedContent } from "./lesson-screens/added";
import { nameOwnIds } from "./lesson-screens/own-ids";
import { findLessonPage } from "./page-screen";
import { resolveItemRetire } from "./practice";
import { screenPartProblem } from "./screen-part";

const text = z.string().trim().min(1);

async function loadScreen(db: TransactionClient, id: string, scope: FixScope) {
  const step = foundRow(await db.query.steps.findFirst({ where: { id }, with: { lesson: true } }));
  return { problem: screenPartProblem(step, scope), step };
}

const buddyAnswerFields = z.strictObject({
  answer: text,
  stepId: idSchema.meta({ description: "The screen" }),
  suggestion: z
    .enum(["simpler", "deeper", "example"])
    .meta({ description: "What the person taps: say it simpler, go deeper, or show an example" }),
});

export const buddyAnswerCreate = createHandler({
  fields: buddyAnswerFields,
  model: "TutorSharedAnswer",
  prepare: async (db, { fields, scope }) => {
    const { problem, step } = await loadScreen(db, fields.stepId, scope);
    const { stepId, suggestion } = fields;

    const taken = await db.$count(
      tables.tutorSharedAnswers,
      matching.tutorSharedAnswers({ stepId, suggestion }),
    );

    if (problem || taken > 0) {
      return { problem: problem ?? "That screen already has this answer. Set it instead." };
    }

    return { row: { ...fields, lessonId: step.lessonId } };
  },
  row: buddyAnswerFields.extend({ lessonId: idSchema }),
  rules:
    "create: { stepId, suggestion, answer }. What the buddy says when someone taps simpler, deeper or example on a screen. Written here, it's ready at once and uses none of the company's AI.",
  table: "tutor_shared_answers",
  toFields: ({ lessonId: _lessonId, ...fields }) => fields,
  undo: buddyAnswerRemoval.undoCreate,
  unit: (_id, { lessonId }) => ({ id: lessonId, kind: "lesson" }),
  write: (tx, { id, row: { lessonId: _lessonId, ...row } }, { fixId, now, writer }) =>
    tx
      .insert(tables.tutorSharedAnswers)
      .values({
        ...row,
        generatedAt: now,
        id,
        model: writer,
        promptVersion: "create",
        question: row.suggestion,
        runId: fixId,
      })
      .returning()
      .then(foundRow),
  writes: ["answer"],
});

const explanationFields = z
  .strictObject({
    answer: text.meta({ description: "The wrong answer it explains, as someone types it" }),
    explanation: text,
    itemId: idSchema.optional().meta({ description: "The practice question" }),
    stepId: idSchema.optional().meta({ description: "Or the screen that asks" }),
  })
  .refine(({ itemId, stepId }) => (itemId === undefined) !== (stepId === undefined), {
    error: "Name one stepId or one itemId.",
  });

const explanationRow = z.object({
  answer: text,
  explanation: text,
  itemId: idSchema.optional(),
  language: z.string(),
  lessonId: idSchema.optional(),
  stepId: idSchema.optional(),
});

export const explanationCreate = createHandler({
  fields: explanationFields,
  model: "AnswerExplanation",
  prepare: async (db, { fields, scope }) => {
    const { answer, itemId, stepId } = fields;
    const screen = stepId ? await loadScreen(db, stepId, scope) : null;

    const item = itemId
      ? foundRow(
          await db.query.items.findFirst({
            columns: { ...QUESTION_READERS.columns, language: true },
            where: { id: itemId },
            with: QUESTION_READERS.with,
          }),
        )
      : null;

    const problem = screen?.problem ?? (item ? questionPartProblem(scope, item) : undefined);

    if (problem) {
      return { problem };
    }

    const language = screen?.step.lesson.language ?? item?.language ?? "";
    const normalizedAnswer = toTypedAnswerKey(answer);

    // Ours for the same answer isn't told: what the company writes takes its place.
    const taken = await db.$count(
      tables.answerExplanations,
      matching.answerExplanations({
        ...(itemId && { itemId }),
        ...(stepId && { stepId }),
        language,
        model: COMPANY_WRITER,
        normalizedAnswer,
      }),
    );

    return taken > 0 || !normalizedAnswer
      ? { problem: "That answer already has an explanation. Set it instead." }
      : { row: { ...fields, language, ...(screen && { lessonId: screen.step.lessonId }) } };
  },
  row: explanationRow,
  rules:
    "create: { stepId or itemId, answer, explanation }. What someone who types that wrong answer reads when they ask why. A question with options explains each in its option's reason instead.",
  table: "answer_explanations",
  toFields: ({ language: _language, lessonId: _lessonId, ...fields }) => fields,
  undo: explanationRemoval.undoCreate,
  unit: (_id, { itemId, lessonId }) =>
    lessonId ? { id: lessonId, kind: "lesson" } : { id: itemId ?? "", kind: "item" },
  write: async (tx, { id, row }, { fixId, now, writer }) => {
    const { answer, explanation, itemId, language, stepId } = row;
    const normalizedAnswer = toTypedAnswerKey(answer);

    await tx
      .delete(tables.answerExplanations)
      .where(
        matching.answerExplanations({
          ...(itemId && { itemId }),
          ...(stepId && { stepId }),
          language,
          model: { ne: COMPANY_WRITER },
          normalizedAnswer,
        }),
      );

    return tx
      .insert(tables.answerExplanations)
      .values({
        explanation,
        generatedAt: now,
        id,
        itemId,
        language,
        model: writer,
        normalizedAnswer,
        promptVersion: "create",
        runId: fixId,
        stepId,
      })
      .returning()
      .then(foundRow);
  },
  writes: ["explanation"],
});

const questionFields = z.strictObject({
  content: z.record(z.string(), z.json()),
  lessonId: idSchema.meta({ description: "The lesson it practices" }),
  /** By hand only: what one that's gone went by, when it's added again. */
  originId: idSchema.optional(),
});

const questionRow = questionFields.extend({ question: screenQuestionSchema, skillId: idSchema });

export const questionCreate = createHandler({
  example: {
    content: {
      options: [
        { isCorrect: true, reason: "A bent knee there means it's too low.", text: "Raise it" },
        { isCorrect: false, reason: "That bends the knee even more.", text: "Lower it" },
      ],
      question: "Your heel is on the low pedal and your knee is bent. What do you do?",
    },
    lessonId: "0193cfe6-604d-7fb2-ad00-f968c7542841",
  },
  fields: questionFields,
  model: "Item",
  named: ({ lessonId }) => lessonId,
  planRoots: ({ skillId }) => ({ skillIds: [skillId] }),
  prepare: async (db, { fields, scope }) => {
    const { originId } = fields;

    if (originId && !(scope.kind === "company" && scope.byHand)) {
      return { problem: "originId: leave it out, since Zoonk names what you add." };
    }

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: fields.lessonId },
        with: { skills: { orderBy: (row) => [asc(row.createdAt), asc(row.skillId)] } },
      }),
    );

    if (isPrivateTo(scope, lesson)) {
      return { problem: PRIVATE_CONTENT };
    }

    if (await findLessonPage(db, { lessonId: lesson.id, scope })) {
      return { problem: "A lesson on your page shows the product and asks nothing afterwards." };
    }

    const named = nameOwnIds({ content: fields.content });
    const content = fillAddedContent({ content: named, kind: "check" });
    const parsed = safeParseStepContent("check", content);
    const question = toCheckQuestion(content);
    const [skill] = lesson.skills;

    if (!parsed.success) {
      return { problem: `content: ${describeContentIssues(parsed.error).join("; ")}` };
    }

    if (originId && skill && (await isAskedAs(db, { originId, skillId: skill.skillId }))) {
      return { problem: "originId: practice asks it already." };
    }

    return question && skill
      ? { row: { ...fields, content: named, question, skillId: skill.skillId } }
      : {
          problem: "A practice question has words only, and a lesson that's still in its chapter.",
        };
  },
  row: questionRow,
  rules:
    "create: { lessonId, content: { context?, question, options } }, like a check screen. Practice and review ask it after the lesson; the lesson itself stays as it is. Item.retire takes one out.",
  table: "items",
  toFields: ({ content, lessonId, originId }) => ({
    content,
    lessonId,
    ...(originId && { originId }),
  }),
  undo: async (db, id, scope) => {
    const retired = await resolveItemRetire(db, id, scope);

    return retired.ok && retired.stored.taken?.answers.length
      ? refuse("Someone explained an answer to this question since. Delete it instead.")
      : retired;
  },
  unit: (id) => ({ id, kind: "item" }),
  write: async (tx, { id, row }, { fixId, now, writer }) => {
    const lesson = foundRow(
      await tx.query.lessons.findFirst({
        columns: {
          language: true,
          organizationId: true,
          ownerId: true,
          stage: true,
          visibility: true,
        },
        where: { id: row.lessonId },
      }),
    );

    await tx
      .insert(tables.items)
      .values({
        ...questionItemData({
          contentOwner: getContentOwner(lesson),
          language: lesson.language,
          question: row.question,
          skillId: row.skillId,
          stage: lesson.stage,
        }),
        generatedAt: now,
        id,
        model: writer,
        originId: row.originId,
        promptVersion: "create",
        runId: fixId,
      });
  },
  writes: ["content", "retired"],
});
