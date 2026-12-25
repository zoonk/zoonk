import "server-only";
import { createHash } from "node:crypto";
import {
  type GradeTypedAnswerParams,
  type TypedAnswerGrade,
} from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { db, tables } from "@zoonk/db";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { readSharedGrade } from "../shared-grade-schema";
import { type AnsweredQuestion } from "./model-grading";

/** A longer answer is rarely typed twice, and may say something personal. */
const MAX_SHARED_ANSWER_LENGTH = 80;

const WHITESPACE = /\s+/gu;
const FINAL_PERIOD = /\s*\.$/u;
const FIRST_LETTER = /^\p{L}/u;

export type TypedGrading = Required<
  Pick<
    GradeTypedAnswerParams,
    "acceptedAnswers" | "keyPoints" | "practicedLanguage" | "sampleAnswer"
  >
> &
  Pick<GradeTypedAnswerParams, "answer" | "language" | "question">;

/**
 * Folds only what a phone's keyboard adds on its own. Inner capitals and symbols can make another
 * answer ("Co" and "CO", "1,000" and "1.000").
 */
function toSharedAnswer({ answer, language, practicedLanguage }: TypedGrading): string | null {
  const shared = answer
    .normalize("NFC")
    .replaceAll(WHITESPACE, " ")
    .trim()
    .replace(FINAL_PERIOD, "")
    .replace(FIRST_LETTER, (letter) => letter.toLocaleLowerCase(practicedLanguage ?? language));

  return shared && shared.length <= MAX_SHARED_ANSWER_LENGTH ? shared : null;
}

function hashQuestion(grading: TypedGrading): string {
  const read = [
    grading.question,
    grading.keyPoints,
    grading.acceptedAnswers,
    grading.sampleAnswer,
    grading.language,
    grading.practicedLanguage,
  ];

  return createHash("sha256").update(JSON.stringify(read)).digest("hex");
}

/** What a model already said of the same answer to the same question, whoever typed it. */
export async function findSharedGrade({
  grading,
  question,
}: {
  grading: TypedGrading;
  question: AnsweredQuestion;
}): Promise<TypedAnswerGrade | null> {
  const answer = toSharedAnswer(grading);

  if (!answer) {
    return null;
  }

  const row = await db.query.sharedGrades.findFirst({
    columns: { grade: true },
    where: { ...question, answer, questionHash: hashQuestion(grading) },
  });

  return row ? readSharedGrade(row.grade) : null;
}

/** A question replayed from a learner's notebook may be deleted by now. */
async function isStored(question: AnsweredQuestion): Promise<boolean> {
  const row =
    "itemId" in question
      ? await db.query.items.findFirst({ columns: { id: true }, where: { id: question.itemId } })
      : await db.query.steps.findFirst({ columns: { id: true }, where: { id: question.stepId } });

  return row !== undefined;
}

/** Calls the model, once the caller has claimed it, and keeps its grade for whoever types the same. */
export async function gradeForEveryone({
  analytics,
  grading,
  question,
}: {
  analytics: GradeTypedAnswerParams["analytics"];
  grading: TypedGrading;
  question: AnsweredQuestion;
}): Promise<TypedAnswerGrade> {
  const { gradeTypedAnswer } = await import("@zoonk/ai/tasks/grading/grade-typed-answer");
  const { data, provenance } = await gradeTypedAnswer({ ...grading, analytics });
  const answer = toSharedAnswer(grading);

  if (provenance && answer && (await isStored(question))) {
    await db
      .insert(tables.sharedGrades)
      .values({
        ...question,
        ...toProvenanceData(provenance),
        answer,
        grade: data,
        questionHash: hashQuestion(grading),
      })
      .onConflictDoNothing();
  }

  return data;
}
