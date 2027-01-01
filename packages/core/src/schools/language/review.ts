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
import { oweTallies } from "../results/owe-tallies";
import { findSelfInClass } from "../work/student-in-class";
import { ownPath } from "./placement";
import { MAX_MEANING, reviewCards } from "./review-cards";
import { readLanguagePlace } from "./student-place";

const id = uuidSchema();
const card = z.object({ choices: z.array(z.string()), id, meaning: z.string(), text: z.string() });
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
  const find = () =>
    db.query.assignments.findFirst({
      columns: { id: true },
      where: {
        classSubjectId,
        givenById: { isNull: true },
        kind: "lesson",
        lessonId: { isNull: true },
      },
    });

  const previous = await find();

  if (previous) {
    return previous.id;
  }

  await db.execute(sql`SELECT id FROM class_subjects WHERE id=${classSubjectId}::uuid FOR UPDATE`);
  const created = await find();

  if (created) {
    return created.id;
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
  load: async ({ answer, courseId }) => {
    const path = await loadLanguagePath(courseId);
    const lessons = path && !answer ? path.lessons.filter((one) => one.ready) : [];
    const review = await readReviewWords(lessons.map((one) => one.id));

    return { path, review };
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

    await db.execute(sql`SELECT id FROM school_people WHERE id=${personId}::uuid FOR UPDATE`);

    const cards = answer
      ? []
      : await startReview({ db, language, opener, path, personId, review: loaded.review, today });

    if (!answer && cards.length === 0) {
      return end;
    }

    const assignmentId = await reviewAssignment({ classId, classSubjectId, db });

    return playReview({
      answer,
      assignmentId,
      cards,
      classId,
      db,
      enrollmentId,
      language,
      now,
      personId,
      today,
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

async function startReview({
  db,
  language,
  opener,
  path,
  personId,
  review,
  today,
}: Pick<Student, "db" | "language" | "personId" | "today"> & {
  opener: boolean;
  path: NonNullable<Awaited<ReturnType<typeof loadLanguagePath>>>;
  review: Awaited<ReturnType<typeof readReviewWords>>;
}) {
  const place = await readLanguagePlace({ db, path, personId });
  const finished = new Set(place.review.map((one) => one.id));
  const words = await db.query.studentWords.findMany({ where: { language, personId } });
  const due = orderDueWords({ today, words });

  return reviewCards({ due, finished, language, opener, ...review });
}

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
    if (!current || answer.id !== current.id || !current.choices.includes(answer.meaning)) {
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
  now,
  personId,
  today,
}: Student & {
  assignmentId: string;
  cards: Round["cards"];
  classId: string;
  enrollmentId: string;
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

    await oweTallies(db, { assignmentIds: next ? [] : [assignmentId] });
  }

  return {
    after: {},
    before: null,
    output: {
      correct,
      question: next
        ? { choices: next.choices, id: next.id, text: next.text, workId: work.id }
        : null,
    },
  };
}
