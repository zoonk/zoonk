import "server-only";
import { type Assignment, type WorkAnswer, sql } from "@zoonk/db";
import { z } from "zod";
import { readAssignmentContent } from "./assignment-content";
import { getQuestionPoints, gradeQuestion } from "./grade-question";
import { type QuestionAnswer, readShownAnswer } from "./question-answer";
import { type RecordedAnswer, recordAnswers } from "./record-answers";

type RecorderDb = Parameters<typeof recordAnswers>[0]["db"];

export type ShownAnswer = Pick<WorkAnswer, "answeredAt" | "via"> & {
  /** As they gave it, its places counted in their version. Null for a question left blank. */
  answer: QuestionAnswer | null;
  /** Null when nobody timed it. */
  durationMs?: number | null;
  /** The adult who tapped it for the student. */
  markedById?: string | null;
  /** The name of the work's file that holds what they wrote on paper, for the teacher to read. */
  picture?: string;
  questionId: string;
  round?: number;
  submissionId: string;
  usedHelp?: boolean;
  work: { id: string; personId: string; variant: string | null };
};

export const askingKindSchema = z.enum(["practice", "quickCheck", "test"]);

/**
 * Holds the questions as they are until the transaction ends, so nobody's answer is graded by a key that a
 * correction is replacing.
 */
async function holdQuestions(db: RecorderDb, assignmentId: string) {
  const [assignment] = (
    await db.execute<Pick<Assignment, "content" | "kind">>(sql`
    SELECT content, kind FROM assignments WHERE id = ${assignmentId}::uuid FOR SHARE`)
  ).rows;

  if (!assignment) {
    throw new Error("The work was given by an assignment that isn't there.");
  }

  const kind = askingKindSchema.parse(assignment.kind);
  return { ...readAssignmentContent({ content: assignment.content, kind }), kind };
}

/**
 * A student's answers to what was given, from a screen, a card, a sheet or a teacher's tap, one or a whole
 * class at a time: read in each student's version, graded by code, saved once, and what they know worked
 * out again. An answer to a question their version doesn't ask is `refused`.
 */
export async function answerQuestions({
  answers,
  assignmentId,
  db,
  replaced,
  timeZone,
}: {
  answers: readonly ShownAnswer[];
  assignmentId: string;
  db: RecorderDb;
  /** Taken back for these: they said something else since. */
  replaced?: readonly WorkAnswer[];
  /** The school's. */
  timeZone: string;
}): Promise<RecordedAnswer[]> {
  const { kind, questions, versions } = await holdQuestions(db, assignmentId);
  const byId = new Map(questions.map((question) => [question.id, question]));

  const graded = answers.map(({ answer, questionId, work, ...shown }) => {
    const asked = versions[work.variant ?? "A"]?.find((item) => item.questionId === questionId);
    const question = byId.get(questionId);

    if (!asked || !question) {
      return null;
    }

    const given = answer && readShownAnswer({ answer, choices: asked.choices, question });
    const { picked, verdict: byCode } = gradeQuestion({ answer: given, question });
    const verdict = shown.picture ? "waiting" : byCode;
    const words = given && "text" in given ? [given.text] : null;

    return {
      answer: {
        durationMs: shown.durationMs ?? null,
        given: words === null ? given : null,
        picked,
        ...(shown.picture && { picture: shown.picture }),
        score: null,
        teaches: kind !== "test",
        usedHelp: shown.usedHelp ?? false,
      },
      answeredAt: shown.answeredAt,
      markedById: shown.markedById,
      points: getQuestionPoints({ question, verdict }),
      question,
      round: shown.round,
      skillId: question.skillId,
      submissionId: shown.submissionId,
      verdict,
      via: shown.via,
      words,
      work: { assignmentId, id: work.id, personId: work.personId },
    };
  });

  const recorded = await recordAnswers({
    answers: graded.filter((answer) => answer !== null),
    db,
    replaced,
    timeZone,
  });

  const outcomes = recorded.values();
  return graded.map((answer) => (answer && outcomes.next().value) ?? { status: "refused" });
}
