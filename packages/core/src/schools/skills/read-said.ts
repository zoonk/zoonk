import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { listRunningTries } from "../tests/list-running-tries";
import { FIRST_VERSION } from "../work/assignment-content";
import { assignmentKindSchema } from "../work/assignment-kind";
import { listGivenQuestions } from "../work/given-questions";
import { listQuestionTexts, toSchoolDay } from "../work/given-rows";
import { openWords } from "../work/own-words";
import { readSavedAnswer } from "../work/saved-answer";

/** An answer of a student's as it reads, with what asked it. */
export const saidAnswerSchema = z
  .object({
    answeredOn: z.iso.date(),
    assignmentId: z.string(),
    /** What kind of question it was, since a true or false one is answered in the reader's own words. */
    format: z.string().nullable(),
    id: z.string(),
    isRight: z.boolean(),
    kind: assignmentKindSchema,
    /** Whose title a lesson goes by. */
    lessonId: z.string().nullable(),
    /** Its place on their own paper, from 1. Null for a lesson's, which has none. */
    number: z.int().nullable(),
    /** What they said. Null for what isn't words, such as an order, or what was deleted since. */
    said: z.string().nullable(),
    text: z.string(),
    /** What the work is called. */
    title: z.string(),
  })
  .meta({ id: "SaidAnswer" });
export type SaidAnswer = z.output<typeof saidAnswerSchema>;

const versionsSchema = z.object({
  versions: z.record(z.string(), z.array(z.object({ questionId: z.string() }))),
});

/** Where their own version asked it. */
function findNumber({
  content,
  questionKey,
  variant,
}: {
  content: unknown;
  questionKey: string;
  variant: string | null;
}): number | null {
  const versions = versionsSchema.safeParse(content).data?.versions;

  const at = versions?.[variant ?? FIRST_VERSION]?.findIndex(
    (one) => one.questionId === questionKey,
  );

  return at === undefined || at < 0 ? null : at + 1;
}

/** A question as it was when they answered it, if the work's own copy changed since. */
function readText({
  content,
  question,
  questionKey,
}: {
  content: unknown;
  question: unknown;
  questionKey: string;
}): string {
  const kept = isJsonObject(question) ? { ...question, id: questionKey } : null;

  return (
    (kept && listQuestionTexts({ content: { questions: [kept] } }).get(questionKey)) ??
    listQuestionTexts({ content: isJsonObject(content) ? content : null }).get(questionKey) ??
    ""
  );
}

/**
 * Of these answers, the ones somebody may read word for word: in a subject that's theirs, and of a test only when
 * they see the class's work and it's over.
 */
export async function listReadable({
  answerIds,
  db,
  now,
  school,
  subjects,
  teaches,
}: Omit<Parameters<typeof listRunningTries>[0], "where"> & {
  answerIds: readonly string[];
  /** The reader's, by key: a skill may be asked in several subjects, and in a class the student left. */
  subjects: readonly { seesTests: boolean; subjectKey: string }[];
}): Promise<string[]> {
  const rows =
    answerIds.length === 0
      ? []
      : await db.query.workAnswers.findMany({
          columns: { id: true, workId: true },
          where: { id: { in: [...answerIds] } },
          with: {
            work: {
              columns: {},
              with: {
                assignment: {
                  columns: { id: true, kind: true },
                  with: { classSubject: { columns: { subjectKey: true } } },
                },
              },
            },
          },
        });

  // Found by the answers, whichever of a student's records they're under.
  const asked = rows.map(({ work: { assignment } }) => assignment.id);

  const running = await listRunningTries({
    db,
    now,
    school,
    teaches,
    where: { id: { in: asked } },
  });

  const readable = new Set(
    rows.flatMap(({ id, work: { assignment }, workId }) => {
      const { subjectKey } = assignment.classSubject;
      const subject = subjects.find((one) => one.subjectKey === subjectKey);

      const isOpen =
        assignment.kind !== "test" || (subject?.seesTests && !running.includes(workId));

      return subject && isOpen ? [id] : [];
    }),
  );

  return answerIds.filter((id) => readable.has(id));
}

/** These answers as they read, in the order asked for. Whoever calls it knows which ones may be read. */
export async function readSaid({
  answerIds,
  db,
  timeZone,
}: {
  answerIds: readonly string[];
  db: SchoolsDb;
  timeZone: string;
}): Promise<SaidAnswer[]> {
  const rows =
    answerIds.length === 0
      ? []
      : await db.query.workAnswers.findMany({
          where: { id: { in: [...answerIds] } },
          with: {
            work: {
              columns: { variant: true },
              with: {
                assignment: {
                  columns: { content: true, id: true, kind: true, lessonId: true, title: true },
                },
              },
            },
          },
        });

  const found = new Map(
    rows.map(({ answer, answeredAt, question, questionKey, verdict, work, words, ...row }) => {
      const { content, id: assignmentId, kind, lessonId, title } = work.assignment;
      const asked = listGivenQuestions(content).find(({ id }) => id === questionKey);
      // Whoever's words were deleted since has only how it went.
      const picked = answer === null ? null : readSavedAnswer(answer).picked;

      return [
        row.id,
        {
          answeredOn: toSchoolDay(answeredAt, timeZone),
          assignmentId,
          format: typeof asked?.format === "string" ? asked.format : null,
          id: row.id,
          isRight: verdict === "right",
          kind,
          lessonId,
          number: findNumber({ content, questionKey, variant: work.variant }),
          said: picked ?? (words ? openWords(words).join(" ") : null),
          text: readText({ content, question, questionKey }),
          title: title ?? "",
        } satisfies SaidAnswer,
      ];
    }),
  );

  return answerIds.flatMap((id) => found.get(id) ?? []);
}
