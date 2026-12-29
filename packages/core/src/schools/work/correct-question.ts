import "server-only";
import { type Filter, type WorkAnswer, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { askingKindSchema } from "./answer-questions";
import { type GivenQuestion, readAssignmentContent } from "./assignment-content";
import { followAnswers } from "./follow-answers";
import { getQuestionPoints, gradeQuestion } from "./grade-question";
import { openWords } from "./own-words";
import { questionAnswerSchema } from "./question-answer";
import { type recordAnswers } from "./record-answers";
import { readSavedAnswer } from "./saved-answer";
import { toJson } from "./to-json";

/** Where a person decided, their word stands, and so does how it went once nobody knows what was answered. */
function regrade(answer: WorkAnswer, question: GivenQuestion) {
  if ((answer.markedById && answer.via !== "tap") || answer.answer === null) {
    return { ...answer, points: question.everyoneGetsPoints ? question.points : answer.points };
  }

  const given =
    answer.words === null
      ? questionAnswerSchema.nullable().parse(readSavedAnswer(answer.answer).given)
      : { text: openWords(answer.words).join("\n") };

  const { verdict } = gradeQuestion({ answer: given, question });
  return { ...answer, points: getQuestionPoints({ question, verdict }), verdict };
}

/**
 * The one change given questions ever take: a key that was wrong. Every answer to it is graded again and
 * keeps the question as that student saw it, and what each of them knows is worked out again.
 */
export async function correctQuestion({
  assignmentId,
  db,
  question: corrected,
  timeZone,
}: Pick<Parameters<typeof recordAnswers>[0], "db" | "timeZone"> & {
  assignmentId: string;
  question: GivenQuestion;
}): Promise<{ after: GivenQuestion; before: GivenQuestion }> {
  await db.execute(sql`SELECT id FROM assignments WHERE id = ${assignmentId}::uuid FOR UPDATE`);

  const assignment = foundRow(
    await db.query.assignments.findFirst({ where: { id: assignmentId } }),
  );

  const kind = askingKindSchema.parse(assignment.kind);
  const content = readAssignmentContent({ content: assignment.content, kind });
  const before = content.questions.find((question) => question.id === corrected.id);

  if (!before) {
    throw new Error("The corrected question isn't one of those given.");
  }

  const next = readAssignmentContent({
    content: {
      ...content,
      questions: content.questions.map((question) =>
        question.id === corrected.id ? corrected : question,
      ),
    },
    kind,
  });

  const answered = { assignmentId, questionKey: corrected.id } satisfies Filter<"workAnswers">;

  await db
    .update(tables.workAnswers)
    .set({ question: toJson(before) })
    .where(matching.workAnswers({ ...answered, question: { isNull: true } }));

  foundRow(
    await db
      .update(tables.assignments)
      .set({ content: toJson(next) })
      .where(eq(tables.assignments.id, assignmentId))
      .returning({ id: tables.assignments.id }),
  );

  const answers = await db.query.workAnswers.findMany({ where: answered });
  const graded = answers.map((answer) => regrade(answer, corrected));
  const groups = Map.groupBy(graded, ({ points, verdict }) => `${verdict}:${points}`);

  for (const group of groups.values()) {
    const [{ points, verdict } = {}] = group;

    // oxlint-disable-next-line no-await-in-loop -- The transaction has one connection, and there are only a few outcomes.
    await db
      .update(tables.workAnswers)
      .set({ points, verdict })
      .where(matching.workAnswers({ id: { in: group.map(({ id }) => id) } }));
  }

  await followAnswers({
    assignmentIds: [assignmentId],
    db,
    pairs: answers.flatMap(({ personId, skillId }) => (skillId ? [{ personId, skillId }] : [])),
    timeZone,
  });

  return { after: corrected, before };
}
