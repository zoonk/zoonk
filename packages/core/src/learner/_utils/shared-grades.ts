import "server-only";
import { createHash } from "node:crypto";
import {
  type GradeTypedAnswerParams,
  type TypedAnswerGrade,
} from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { type TransactionClient, db, eq, tables } from "@zoonk/db";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { readSharedGrade } from "../shared-grade-schema";
import { type AnsweredQuestion } from "./model-grading";

/** A longer answer is rarely typed twice, and may say something personal. */
const MAX_SHARED_ANSWER_LENGTH = 80;

export type TypedGrading = Required<
  Pick<
    GradeTypedAnswerParams,
    "acceptedAnswers" | "keyPoints" | "practicedLanguage" | "sampleAnswer"
  >
> &
  Pick<GradeTypedAnswerParams, "answer" | "language" | "question">;

/**
 * As typed: a capital, a symbol or a line's indent can make another answer ("mW" and "MW"), and the
 * corrections quote it.
 */
function toSharedAnswer({ answer }: TypedGrading): string | null {
  const typed = answer.trim();
  return typed && typed.length <= MAX_SHARED_ANSWER_LENGTH ? typed : null;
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

/** Holds the question until its grade is saved. One replayed from a notebook may be deleted by now. */
async function holdsQuestion(tx: TransactionClient, question: AnsweredQuestion): Promise<boolean> {
  const rows =
    "itemId" in question
      ? await tx
          .select({ id: tables.items.id })
          .from(tables.items)
          .where(eq(tables.items.id, question.itemId))
          .for("key share")
      : await tx
          .select({ id: tables.steps.id })
          .from(tables.steps)
          .where(eq(tables.steps.id, question.stepId))
          .for("key share");

  return rows.length > 0;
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

  if (provenance && answer) {
    await db.transaction(async (tx) => {
      if (await holdsQuestion(tx, question)) {
        await tx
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
    });
  }

  return data;
}
