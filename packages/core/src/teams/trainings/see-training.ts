import { type TransactionClient, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { WITH_SIZE, countPages } from "../documents/_utils/document-size";
import { findFeedback } from "../notes/find-notes";
import { readAsked } from "../notes/send-question";
import { readToday } from "../people/_utils/read-today";
import { isAsked } from "../required/_utils/is-asked";
import { lawSchema, readLaw } from "../required/_utils/read-law";
import { readPlacedCompany } from "../required/law-facts";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { type Brief, TEST_WORK, isGoing, readBrief } from "./brief";
import { findTeachableCourse } from "./find-teachable-course";
import {
  namingSchema,
  policySchema,
  readPolicy,
  readTest,
  situationSchema,
  testSchema,
  toNaming,
  toWriting,
  writingSchema,
} from "./training-parts";
import { findNotYet, findWhatsLeft } from "./whats-left";

const lessonSchema = z.object({
  id: uuidSchema(),
  isRead: z.boolean(),
  minutes: z.int(),
  title: z.string(),
  writing: writingSchema,
});

const editionSchema = z.object({
  courseId: uuidSchema(),
  id: uuidSchema(),
  isBehind: z.boolean(),
  isGoing: z.boolean(),
  isReady: z.boolean(),
  language: z.string(),
  lessons: z.array(lessonSchema),
  naming: namingSchema,
  untold: z.array(z.string()),
  waiting: z.int(),
  /** Of those, the new versions that aren't written. */
  waitingToWrite: z.int(),
});

const stateSchema = z.enum(["draft", "ready", "retired"]);
const personSchema = z.object({ id: uuidSchema(), name: z.string() });

const reasonSchema = z.enum([
  "openPoints",
  "openQuestions",
  "unchecked",
  "unread",
  "notTested",
  "unwritten",
]);

const questionSchema = z.object({
  answer: z.string().nullable(),
  asked: z.string().nullable(),
  choices: z.array(z.string()),
  id: uuidSchema(),
  question: z.string(),
});

async function readEdition(
  db: TransactionClient,
  {
    brief,
    chapterIds,
    courseId,
    organizationId,
    readLessonIds,
  }: {
    brief: Brief;
    chapterIds: string[];
    courseId: string;
    organizationId: string;
    readLessonIds: string[];
  },
) {
  const [course, row] = await Promise.all([
    findTeachableCourse(db, { chapterIds, courseId, organizationId }),
    db.course.findUnique({ select: { outlineStatus: true }, where: { id: courseId } }),
  ]);

  const lessons = course?.lessons ?? [];

  const waiting = await listWaitingLessons(db, {
    lessonIds: lessons.map(({ id }) => id),
    organizationId,
  });

  const states = await getLessonGenerationStates(
    lessons.map(({ id }) => id),
    db,
  );

  const read = new Set(readLessonIds);
  const isOwn = course?.isOwn ?? true;
  const isWorkedOn = (work: string) => (isOwn ? isGoing(brief, work) : null);

  return {
    isGoing: isGoing(brief, courseId),
    isOwn,
    lessons: lessons.map(({ id, isTest, isWritten, minutes, title }) => ({
      id,
      isRead: read.has(id),
      minutes,
      title,
      writing: toWriting({
        isGoing: isWorkedOn(isTest ? TEST_WORK : courseId),
        isWritten,
        state: states.get(id)?.status,
      }),
    })),
    naming: toNaming({ isGoing: isWorkedOn(courseId), status: row?.outlineStatus }),
    waiting: waiting.length,
    waitingToWrite: waiting.filter(({ isWritten }) => !isWritten).length,
  };
}

export const seeTraining = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeTraining",
  needs: "writes",
  output: z.object({
    documents: z.array(
      z.object({
        id: uuidSchema(),
        isFile: z.boolean(),
        pages: z.int().nullable(),
        title: z.string(),
      }),
    ),
    editions: z.array(editionSchema),
    id: uuidSchema(),
    isAsked: z.boolean(),
    isOpen: z.boolean(),
    isOwn: z.boolean(),
    isRequired: z.boolean(),
    keeper: personSchema.nullable(),
    /** A law's course they take as we wrote it: its lessons are ours, so `editions` has none. */
    law: lawSchema.nullable(),
    left: z.object({
      isEmpty: z.boolean(),
      isLaw: z.boolean(),
      isUnchecked: z.boolean(),
      openPoints: z.int(),
      openQuestions: z.int(),
      unread: z.int(),
      unwritten: z.int(),
    }),
    notYet: reasonSchema.nullable(),
    official: z.array(z.object({ title: z.string(), url: z.string().nullable() })).nullable(),
    points: z.object({ all: z.int(), leftOut: z.int() }),
    policy: policySchema,
    questions: z.array(questionSchema),
    said: z.array(z.string()),
    situation: situationSchema,
    state: stateSchema,
    test: testSchema,
    title: z.string(),
    today: z.date(),
    version: z.int(),
  }),
  reach: "company",
  run: async ({ actor, db, now }, { trainingId }) => {
    const { organizationId, seesNames } = actor;

    const [company, training, left, points] = await Promise.all([
      readPlacedCompany(db),
      db.teamsTraining.findFirst({
        include: {
          editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
          keeper: { select: { id: true, name: true } },
          policy: true,
          situation: { select: { id: true, state: true, title: true } },
        },
        where: { id: trainingId },
      }),
      findWhatsLeft(prisma, { organizationId, trainingId }),
      db.teamsPoint.groupBy({ _count: true, by: ["state"], where: { trainingId } }),
    ]);

    if (!training || !left) {
      return notThere();
    }

    const brief = readBrief(training.brief);
    const { documentIds, questions, untold, words } = brief;
    const untoldKeys = Object.values(untold).flat();

    const [editions, documents, official, asked, untoldPoints, said, { today }] = await Promise.all(
      [
        Promise.all(
          training.editions.map(async (edition) => ({
            ...(await readEdition(prisma, { ...edition, brief, organizationId })),
            edition,
          })),
        ),
        prisma.brandDocument.findMany({
          include: WITH_SIZE,
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          where: { archivedAt: null, id: { in: documentIds }, organizationId },
        }),
        prisma.source.findMany({
          orderBy: { title: "asc" },
          select: { title: true, url: true },
          where: {
            lessons: {
              some: {
                lesson: {
                  homeChapter: {
                    homeCourseId: { in: training.editions.map(({ courseId }) => courseId) },
                  },
                },
              },
            },
          },
        }),
        readAsked(prisma, {
          noteIds: questions.flatMap(({ noteId }) => noteId ?? []),
          organizationId,
        }),
        db.teamsPoint.findMany({ where: { key: { in: untoldKeys }, trainingId } }),
        findFeedback(prisma, { actor, keeperId: training.keeperId, now, trainingId }),
        readToday(db, now),
      ],
    );

    const [first] = editions;

    const test =
      first && !training.cardId
        ? await readTest(prisma, {
            brief,
            editions: [first.edition, ...training.editions.slice(1)],
            lessonIds: first.lessons.map(({ id }) => id),
            mark: training.mark,
          })
        : null;

    const untoldWords = new Map(untoldPoints.map((point) => [point.key, point.words]));

    const counts = new Map(points.map(({ _count, state }) => [state, _count]));
    const { cardId, id, isOpen, keeper, situation, state, title, version } = training;

    return {
      documents: documents.map((document) => ({
        id: document.id,
        isFile: document.origin === "upload",
        pages: countPages(document),
        title: document.title,
      })),
      editions: editions.map(({ edition, lessons, naming, waiting, ...course }) => ({
        courseId: edition.courseId,
        id: edition.id,
        isBehind: edition.behindSince !== null,
        isGoing: course.isGoing,
        isReady: edition.readyAt !== null,
        language: edition.language,
        lessons,
        naming,
        untold: (untold[edition.language] ?? []).flatMap((key) => untoldWords.get(key) ?? []),
        waiting,
        waitingToWrite: course.waitingToWrite,
      })),
      id,
      isAsked: isAsked(company, training),
      isOpen,
      isOwn: editions.every(({ isOwn }) => isOwn),
      isRequired: training.cardId !== null,
      keeper: seesNames ? keeper : null,
      law: cardId && editions.length === 0 ? readLaw({ cardId }, company) : null,
      left: {
        isEmpty: left.isEmpty,
        isLaw: left.isLaw,
        isUnchecked: left.isUnchecked,
        openPoints: left.openPoints,
        openQuestions: left.openQuestions,
        unread: left.unread.length,
        unwritten: left.unwritten.length,
      },
      notYet: findNotYet(left),
      official: words !== "" && documents.length === 0 ? official : null,
      points: {
        all: points.reduce((sum, { _count }) => sum + _count, 0),
        leftOut: counts.get("leftOut") ?? 0,
      },
      policy: training.cardId ? null : await readPolicy({ ...training, organizationId }),
      questions: questions.map(({ answer, choices, id: questionId, noteId, question }) => ({
        answer,
        asked: seesNames ? (asked.get(noteId ?? "") ?? null) : null,
        choices,
        id: questionId,
        question,
      })),
      said,
      situation: situation && {
        id: situation.id,
        isRead: training.editions[0]?.readLessonIds.includes(situation.id) ?? false,
        isTested: situation.state === "ready",
        title: situation.title,
      },
      state,
      test,
      title,
      today,
      version,
    };
  },
  tool: true,
});
