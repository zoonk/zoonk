import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type WorkAnswer, eq, foundRow, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type ReadsOf } from "../access/in-schools";
import { type AskedQuestion } from "./asked-question";
import { type GivenQuestion } from "./assignment-content";
import { findCurrentSkills } from "./current-skills";
import { sealWords } from "./own-words";
import { type PersonSkill, rebuildMastery } from "./rebuild-mastery";
import { type SavedAnswer, readSavedAnswer } from "./saved-answer";
import { toJson } from "./to-json";

type RecorderDb = Parameters<typeof rebuildMastery>[0]["db"] & ReadsOf<"assignments" | "works">;

export type AnswerToRecord = Pick<WorkAnswer, "answeredAt" | "points" | "verdict" | "via"> & {
  answer: SavedAnswer;
  /** Null when code decided. */
  markedById?: string | null;
  /** The question as they saw it. It's kept with the answer only when the given one says something else. */
  question: AskedQuestion | GivenQuestion;
  /** Which time this student answers this question in this work. */
  round?: number;
  skillId: string | null;
  /** Made where the answer was, so sending it twice saves it once. */
  submissionId: string;
  /** The student's own words, sealed here: one text for each box they wrote in. */
  words: readonly string[] | null;
  work: { assignmentId: string; id: string; personId: string };
};

export type RecordedAnswer =
  | { answer: WorkAnswer; status: "recorded" }
  /** The same submission again, or another one got to this round first: `answer` is what stands. */
  | { answer: WorkAnswer; status: "saved" }
  /** The submission's id belongs to another student or question. */
  | { status: "refused" };

async function loadGivenQuestions(db: RecorderDb, answers: readonly AnswerToRecord[]) {
  const assignments = await db.query.assignments.findMany({
    columns: { content: true, id: true },
    where: { id: { in: [...new Set(answers.map(({ work }) => work.assignmentId))] } },
  });

  return new Map(
    assignments.flatMap(({ content, id }) => {
      const questions =
        isJsonObject(content) && Array.isArray(content.questions) ? content.questions : [];

      return questions.flatMap((question: unknown) =>
        isJsonObject(question) && typeof question.id === "string"
          ? [[`${id}:${question.id}`, question] as const]
          : [],
      );
    }),
  );
}

function isSameAnswer(input: AnswerToRecord, saved: WorkAnswer): boolean {
  return (
    saved.workId === input.work.id &&
    saved.questionKey === input.question.id &&
    saved.personId === input.work.personId
  );
}

function isMarked({ verdict }: Pick<WorkAnswer, "verdict">): boolean {
  return verdict === "right" || verdict === "wrong";
}

function getChangedSkills(answers: readonly WorkAnswer[]): PersonSkill[] {
  return answers.flatMap(({ personId, skillId }) => (skillId ? [{ personId, skillId }] : []));
}

/**
 * Every answer a student gives in a school is saved here: from a screen, a card, a sheet or a teacher's
 * tap, one or a class at a time. It's saved once, whoever sends it again, and what the student knows
 * follows. The caller has already found the work, checked who's asking and graded the answer.
 */
export async function recordAnswers({
  answers,
  db,
  replaced = [],
  timeZone,
}: {
  answers: readonly AnswerToRecord[];
  db: RecorderDb;
  /** What the student had said before and took back, already out of the table. */
  replaced?: readonly WorkAnswer[];
  /** The school's. */
  timeZone: string;
}): Promise<RecordedAnswer[]> {
  if (answers.length === 0) {
    return [];
  }

  const given = await loadGivenQuestions(db, answers);

  const toCurrentSkill = await findCurrentSkills(
    db,
    answers.map((answer) => answer.skillId),
  );

  const rows = answers.map(
    ({ markedById = null, question, round = 1, skillId, words, work, ...row }) => {
      const asked = toJson(question);

      const isAsGiven = isDeepStrictEqual(asked, given.get(`${work.assignmentId}:${question.id}`));

      return {
        ...row,
        answer: toJson(row.answer),
        assignmentId: work.assignmentId,
        id: randomUUIDv7(),
        markedById,
        personId: work.personId,
        question: isAsGiven ? null : asked,
        questionKey: question.id,
        round,
        skillId: skillId && toCurrentSkill(skillId),
        words: words === null ? null : sealWords(words),
        workId: work.id,
      };
    },
  );

  await db.insert(tables.workAnswers).values(rows).onConflictDoNothing();

  const saved = await db.query.workAnswers.findMany({
    where: {
      OR: [
        { submissionId: { in: rows.map((row) => row.submissionId) } },
        ...rows.map(({ questionKey, round, workId }) => ({ questionKey, round, workId })),
      ],
    },
  });

  const recorded = answers.map((input, index): RecordedAnswer => {
    const row = rows[index];
    const own = saved.find((answer) => answer.id === row?.id);

    if (own) {
      return { answer: own, status: "recorded" };
    }

    const standing =
      saved.find((answer) => answer.submissionId === input.submissionId) ??
      saved.find((answer) => isSameAnswer(input, answer) && answer.round === row?.round);

    return standing && isSameAnswer(input, standing)
      ? { answer: standing, status: "saved" }
      : { status: "refused" };
  });

  const fresh = recorded.flatMap((item) =>
    item.status === "recorded" && isMarked(item.answer) ? [item.answer] : [],
  );

  const changed = [...fresh, ...replaced.filter((answer) => isMarked(answer))];
  await rebuildMastery({ db, pairs: getChangedSkills(changed), timeZone });
  return recorded;
}

/** A word on an answer, first or changed. What the student knows is worked out again. */
export async function decideAnswer({
  answerId,
  db,
  markedById,
  points,
  timeZone,
  verdict,
}: Pick<Parameters<typeof recordAnswers>[0], "db" | "timeZone"> &
  Pick<WorkAnswer, "points" | "verdict"> & {
    answerId: string;
    /** The teacher's. Null when the gate let a model read it. */
    markedById: string | null;
  }): Promise<WorkAnswer> {
  const answer = foundRow(
    await db
      .update(tables.workAnswers)
      .set({ markedById, points, verdict })
      .where(eq(tables.workAnswers.id, answerId))
      .returning(),
  );

  await rebuildMastery({ db, pairs: getChangedSkills([answer]), timeZone });

  const waiting = await db.$count(
    tables.workAnswers,
    matching.workAnswers({ verdict: "waiting", workId: answer.workId }),
  );

  // Nothing is left for the teacher in work they don't read whole.
  if (waiting === 0) {
    await db
      .update(tables.works)
      .set({ state: "finished" })
      .where(
        matching.works({
          assignment: { kind: { in: ["lesson", "practice", "quickCheck", "test"] } },
          id: answer.workId,
          state: "handedIn",
        }),
      );
  }

  return answer;
}

/**
 * What a sheet really says, when a person looked and the reading was wrong. Null for a blank. Only that one
 * answer changes, and what the student knows is worked out again.
 */
export async function rereadAnswer({
  answerId,
  db,
  given,
  markedById,
  picked,
  points,
  timeZone,
  verdict,
}: Pick<Parameters<typeof recordAnswers>[0], "db" | "timeZone"> &
  Pick<SavedAnswer, "given" | "picked"> &
  Pick<WorkAnswer, "points" | "verdict"> & {
    answerId: string;
    /** Whoever looked. */
    markedById: string;
  }): Promise<void> {
  const before = foundRow(await db.query.workAnswers.findFirst({ where: { id: answerId } }));
  const saved = readSavedAnswer(before.answer);

  foundRow(
    await db
      .update(tables.workAnswers)
      .set({ answer: toJson({ ...saved, given, picked }), markedById, points, verdict })
      .where(eq(tables.workAnswers.id, answerId))
      .returning({ id: tables.workAnswers.id }),
  );

  await rebuildMastery({ db, pairs: getChangedSkills([before]), timeZone });
}
