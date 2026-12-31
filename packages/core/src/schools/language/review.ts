import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readReviewWords } from "../../language/words/learn-lesson-words";
import { orderDueWords } from "../../language/words/pick-returning-lines";
import { moveWordSchedules } from "../../language/words/record-word-recall";
import { loadLanguagePath } from "../../library/courses/load-language-path";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { findSelfInClass } from "../work/student-in-class";
import { ownPath } from "./placement";
import { readLanguagePlace } from "./student-place";

const MAX_MEANING = 500;
const CHOICES = 4;
const id = uuidSchema();
const card = z.object({ id, meaning: z.string() });
const round = z.object({ cards: z.array(card), index: z.int(), shown: z.coerce.date() });
const choice = z.strictObject({ id, meaning: z.string().max(MAX_MEANING), workId: id });
const question = z.object({ choices: z.array(z.string()), id, text: z.string(), workId: id });
const MAX_GAP_MS = 120_000;

async function reviewAssignment({
  db,
  classSubjectId,
  classId,
}: {
  db: SchoolsDb;
  classSubjectId: string;
  classId: string;
}) {
  const previous = await db.query.assignments.findFirst({
    columns: { id: true },
    where: {
      classSubjectId,
      givenById: { isNull: true },
      kind: "lesson",
      lessonId: { isNull: true },
    },
  });

  if (previous) {
    return previous.id;
  }

  const row = foundRow(
    await db
      .insert(tables.assignments)
      .values({ classId, classSubjectId, content: { questions: [] }, kind: "lesson" })
      .returning({ id: tables.assignments.id }),
  );

  return row.id;
}

export const reviewLanguageWords = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({
    answer: choice.nullable(),
    classSubjectId: id,
    courseId: id,
    opener: z.boolean(),
  }),
  isOnPhone: true,
  load: async ({ courseId }) => {
    const path = await loadLanguagePath(courseId);

    const words = path
      ? await readReviewWords(path.lessons.filter((one) => one.ready).map((one) => one.id))
      : [];

    return { path, words };
  },
  name: "reviewLanguageWords",
  needsLessons: true,
  output: z.object({ correct: z.string().nullable(), question: question.nullable() }),
  run: async (given, { classSubjectId, answer, opener }) => {
    const {
      actor: { personId },
      db,
      now,
      school,
      loaded,
    } = given;

    const path = await ownPath(given, loaded.path, classSubjectId);
    const self = await findSelfInClass(given);

    if (!self) {
      return refuse("notForYou");
    }

    const { classId, id: enrollmentId } = self.student;
    const today = getDateInTimeZone({ date: now, timeZone: school.timeZone });
    const language = path.targetLanguage;
    const end = { after: {}, before: null, output: { correct: null, question: null } };

    await db.execute(
      sql`SELECT id FROM class_subjects WHERE id=${classSubjectId}::uuid FOR UPDATE`,
    );

    const { review } = await readLanguagePlace({ db, path, personId });
    const finished = new Set(review.map((one) => one.id));
    const known = loaded.words.filter((one) => finished.has(one.lessonId));
    const glossary = new Map(known.map((one) => [one.wordId, one]));
    const words = await db.query.studentWords.findMany({ where: { language, personId } });
    const due = orderDueWords({ today, words }).filter((word) => glossary.has(word.wordId));

    if (!answer && (due.length === 0 || glossary.size < 2)) {
      return end;
    }

    const assignmentId = await reviewAssignment({ classId, classSubjectId, db });

    const cards = due
      .slice(0, opener ? 3 : 10)
      .map((word) => ({ id: word.id, meaning: foundRow(glossary.get(word.wordId)).translation }));

    return playReview({
      answer,
      assignmentId,
      cards,
      classId,
      db,
      enrollmentId,
      language,
      meanings: known.map((one) => one.translation),
      now,
      personId,
      today,
      words,
    });
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

type Round = z.output<typeof round>;
type ReviewChoice = z.output<typeof choice> | null;

type Student = {
  db: SchoolsDb;
  personId: string;
  language: string;
  today: Date;
  now: Date;
  answer: ReviewChoice;
};

async function recordChoice({
  db,
  personId,
  language,
  today,
  now,
  answer,
  state,
  previousSeconds,
}: Student & { state: Round; previousSeconds: number }) {
  const current = state.cards[state.index];
  let correct: string | null = null;
  let seconds = previousSeconds;

  if (answer) {
    if (!current || answer.id !== current.id) {
      return refuse("notForYou");
    }

    correct = current.meaning;
    const elapsed = now.getTime() - state.shown.getTime();

    if (elapsed > 0 && elapsed <= MAX_GAP_MS) {
      seconds += Math.floor(elapsed / 1000);
    }

    await db.execute(
      sql`SELECT id FROM student_words WHERE person_id=${personId}::uuid AND id=${current.id}::uuid FOR UPDATE`,
    );

    const word = await db.query.studentWords.findFirst({
      where: { id: current.id, language, personId },
    });

    if (!word) {
      return refuse("notFound");
    }

    await moveWordSchedules({
      recall: { isRight: answer.meaning === correct, language, learnedIds: [word.id] },
      table: tables.studentWords,
      today,
      tx: db,
      words: [word],
    });

    state.index += 1;
  }

  return { correct, seconds };
}

async function playReview({
  answer,
  assignmentId,
  cards,
  classId,
  db,
  enrollmentId,
  language,
  meanings,
  now,
  personId,
  today,
  words,
}: Student & {
  assignmentId: string;
  cards: Round["cards"];
  classId: string;
  enrollmentId: string;
  meanings: string[];
  words: { id: string; text: string }[];
}) {
  const previous = await db.query.works.findFirst({
    orderBy: { try: "desc" },
    where: { assignmentId, enrollmentId, personId },
  });

  const open = previous?.state === "started" ? previous : null;

  if (answer && (!open || answer.workId !== open.id)) {
    return refuse("notForYou");
  }

  const state = open ? round.parse(open.place) : { cards, index: 0, shown: now };

  const { correct, seconds } = await recordChoice({
    answer,
    db,
    language,
    now,
    personId,
    previousSeconds: open?.seconds ?? 0,
    state,
    today,
  });

  state.shown = now;
  const next = state.cards[state.index];

  const work =
    open ??
    foundRow(
      await db
        .insert(tables.works)
        .values({
          assignmentId,
          classId,
          enrollmentId,
          personId,
          place: state,
          startedAt: now,
          try: (previous?.try ?? 0) + 1,
        })
        .returning(),
    );

  if (open) {
    await db
      .update(tables.works)
      .set({ place: state, seconds, ...(!next && { finishedAt: now, state: "finished" as const }) })
      .where(eq(tables.works.id, open.id));
  }

  const word = next && words.find((one) => one.id === next.id);

  const choices = next
    ? [...new Set([next.meaning, ...meanings])].slice(0, CHOICES).toSorted()
    : [];

  return {
    after: {},
    before: null,
    output: {
      correct,
      question: next && word ? { choices, id: word.id, text: word.text, workId: work.id } : null,
    },
  };
}
