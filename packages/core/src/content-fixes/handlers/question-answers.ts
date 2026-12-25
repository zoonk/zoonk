import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type Item, type TransactionClient, matching, tables } from "@zoonk/db";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type FixContext } from "./fix-handler";
import { type CompanyAnswers } from "./lesson-screens/schema";

const text = z.string().trim().min(1);

/** What people read after a wrong answer once another question asks it; null takes one out. */
export const newAnswersSchema = z.array(z.strictObject({ after: text.nullable(), answer: text }));

/** The same, with what they read before, so nobody's newer words are written over. */
export const changedAnswersSchema = z.array(
  z.object({ after: z.string().nullable(), answer: z.string(), before: z.string().nullable() }),
);

type NewAnswers = z.infer<typeof newAnswersSchema>;
export type ChangedAnswers = z.infer<typeof changedAnswersSchema>;

/** What the company wrote for wrong answers to a question. */
export async function readQuestionAnswers(
  db: TransactionClient,
  itemId: string,
): Promise<CompanyAnswers> {
  const rows = await db.query.answerExplanations.findMany({
    orderBy: { id: "asc" },
    where: { itemId, model: COMPANY_WRITER },
  });

  return rows.map(({ explanation, normalizedAnswer }) => ({
    asked: { kind: "answer", words: normalizedAnswer },
    text: explanation,
  }));
}

async function readByAnswer(db: TransactionClient, itemId: string) {
  const answers = await readQuestionAnswers(db, itemId);

  return new Map(
    answers.flatMap(({ asked, text: said }) =>
      asked.kind === "answer" ? [[asked.words, said] as const] : [],
    ),
  );
}

/** Reads what each answer says on the question asked now. */
export async function resolveAnswers(
  db: TransactionClient,
  { answers, itemId }: { answers: NewAnswers; itemId: string },
): Promise<{ answers?: ChangedAnswers }> {
  if (answers.length === 0) {
    return {};
  }

  const now = await readByAnswer(db, itemId);

  return {
    answers: answers.map(({ after, answer }) => ({
      after,
      answer,
      before: now.get(normalizeTypedAnswer(answer)) ?? null,
    })),
  };
}

/** Takes back what a change wrote, except where someone wrote something else since. */
export async function revertAnswers(
  db: TransactionClient,
  { answers = [], itemId }: { answers?: ChangedAnswers; itemId: string },
): Promise<NewAnswers> {
  const now = await readByAnswer(db, itemId);

  return answers.flatMap(({ after, answer, before }) =>
    after !== before && (now.get(normalizeTypedAnswer(answer)) ?? null) === after
      ? [{ after: before, answer }]
      : [],
  );
}

/** One answer to a question, which holds one explanation in each language. */
function toKey({ language, normalizedAnswer }: { language: string; normalizedAnswer: string }) {
  return JSON.stringify([language, normalizedAnswer]);
}

/**
 * What a company wrote for a question goes on with the one that takes its place, with what a person
 * changed in it now. The one that goes keeps its own, for whoever is still answering it. One that
 * comes back keeps the rows that already say it, so an earlier change can still be undone.
 */
export async function moveCompanyAnswers(
  tx: TransactionClient,
  {
    answers = [],
    context: { fixId, now, writer },
    from,
    to: itemId,
  }: {
    answers?: ChangedAnswers;
    context: FixContext;
    from: Pick<Item, "id" | "language">;
    to: string;
  },
): Promise<void> {
  const written = await tx.query.answerExplanations.findMany({
    where: { itemId: from.id, model: COMPANY_WRITER },
  });

  const changed = new Map(
    answers.map(({ after, answer }) => [normalizeTypedAnswer(answer), after]),
  );

  const kept = written.filter((row) => !changed.has(row.normalizedAnswer));

  const added = [...changed].flatMap(([normalizedAnswer, explanation]) =>
    explanation === null
      ? []
      : [
          {
            explanation,
            generatedAt: now,
            language: from.language,
            model: writer,
            normalizedAnswer,
            promptVersion: "replace",
            runId: fixId,
          },
        ],
  );

  const rows = [...kept.map(({ createdAt: _createdAt, id: _id, ...row }) => row), ...added];

  const wanted = new Map(rows.map((row) => [toKey(row), row]));
  const there = await tx.query.answerExplanations.findMany({ where: { itemId } });

  const stays = there.filter(
    (row) =>
      row.model === COMPANY_WRITER && row.explanation === wanted.get(toKey(row))?.explanation,
  );

  const goes = there.filter(
    (row) => !stays.includes(row) && (row.model === COMPANY_WRITER || wanted.has(toKey(row))),
  );

  await tx
    .delete(tables.answerExplanations)
    .where(matching.answerExplanations({ id: { in: goes.map(({ id }) => id) } }));

  for (const row of stays) {
    wanted.delete(toKey(row));
  }

  const missing = [...wanted.values()].map((row) => ({ ...row, itemId }));

  if (missing.length > 0) {
    await tx.insert(tables.answerExplanations).values(missing);
  }
}
