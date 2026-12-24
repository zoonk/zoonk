import { type TransactionClient, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { getWayTaught } from "../../requirements/course-hours";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { WITH_SIZE, countPages } from "../documents/_utils/document-size";
import { findFeedback } from "../notes/find-notes";
import { readAsked } from "../notes/send-question";
import { readToday } from "../people/_utils/read-today";
import { listAsks } from "../required/_utils/list-asks";
import { getLawDates } from "../required/law-dates";
import { toRequirementFacts } from "../required/law-facts";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { readBrief } from "./brief";
import { findTeachableCourse } from "./find-teachable-course";
import {
  policySchema,
  readPolicy,
  readTest,
  situationSchema,
  testSchema,
  toWriting,
  writingSchema,
} from "./training-parts";
import { findNotYet, findWhatsLeft } from "./whats-left";

const lessonSchema = z.object({
  id: uuidSchema(),
  /** Somebody opened it since it last changed. */
  isRead: z.boolean(),
  minutes: z.int(),
  title: z.string(),
  writing: writingSchema,
});

const editionSchema = z.object({
  courseId: uuidSchema(),
  id: uuidSchema(),
  /** Another language changed and this one hasn't followed. */
  isBehind: z.boolean(),
  isReady: z.boolean(),
  language: z.string(),
  lessons: z.array(lessonSchema),
  /** Whether its lessons are named yet. */
  naming: z.enum(["done", "failed", "going"]),
  /** The rules the first language teaches and this one doesn't say. */
  untold: z.array(z.string()),
  /** New versions of its lessons that wait for a yes. */
  waiting: z.int(),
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
  /** Whoever was asked instead, while they haven't answered. */
  asked: z.string().nullable(),
  choices: z.array(z.string()),
  id: uuidSchema(),
  question: z.string(),
});

const lawSchema = z.object({
  /** What it asks of a company like this one, by the lines of its card. */
  askIds: z.array(z.string()),
  cardId: z.string(),
  everyMonths: z.int().nullable(),
  isCompanysChoice: z.boolean(),
  taught: z.enum(["elsewhere", "here", "inPerson"]),
});

/** The law a course answers while it's still ours, which has no lessons of the company's to list. */
function readLaw(
  { cardId }: { cardId: string },
  company: Parameters<typeof toRequirementFacts>[0],
): z.input<typeof lawSchema> | null {
  const card = findLawCard(cardId);

  if (!card) {
    return null;
  }

  const facts = toRequirementFacts(company);
  const { everyMonths, isCompanysChoice } = getLawDates(card, facts);

  return {
    askIds: listAsks(card, facts).map(({ id }) => id),
    cardId,
    everyMonths,
    isCompanysChoice,
    taught: getWayTaught(card, facts),
  };
}

async function readEdition(
  db: TransactionClient,
  {
    chapterIds,
    courseId,
    organizationId,
    readLessonIds,
  }: { chapterIds: string[]; courseId: string; organizationId: string; readLessonIds: string[] },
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
  const status = row?.outlineStatus;

  return {
    isOwn: course?.isOwn ?? true,
    lessons: lessons.map(({ id, isWritten, minutes, title }) => ({
      id,
      isRead: read.has(id),
      minutes,
      title,
      writing: toWriting({ isWritten, state: states.get(id)?.status }),
    })),
    naming:
      (status === "failed" && ("failed" as const)) ||
      ((status === "pending" || status === "running") && ("going" as const)) ||
      ("done" as const),
    waiting: waiting.length,
  };
}

/** One of the company's trainings, as whoever writes it reads it: what's in it and what's left before a yes. */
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
    isOpen: z.boolean(),
    /** Its lessons are the company's to change, not ones of Zoonk's it picked. */
    isOwn: z.boolean(),
    /** A law asks for it. */
    isRequired: z.boolean(),
    keeper: personSchema.nullable(),
    /** A law's course they take as we wrote it: its lessons are ours, so `editions` has none. */
    law: lawSchema.nullable(),
    left: z.object({
      isUnchecked: z.boolean(),
      openPoints: z.int(),
      openQuestions: z.int(),
      unread: z.int(),
      unwritten: z.int(),
    }),
    /** The first thing between it and somebody's yes. Null once nothing is. */
    notYet: reasonSchema.nullable(),
    /** The laws and guidelines we wrote it from. Null when it came from their files, their hands or their own AI. */
    official: z.array(z.object({ title: z.string(), url: z.string().nullable() })).nullable(),
    points: z.object({ all: z.int(), leftOut: z.int() }),
    /** What people read and sign, as it was when somebody put it here. */
    policy: policySchema,
    questions: z.array(questionSchema),
    /** What people wrote when it ended, for whoever keeps it right and whoever runs the company. */
    said: z.array(z.string()),
    /** The practice that opens it. */
    situation: situationSchema,
    state: stateSchema,
    /** The questions at its end: the ones people get, or newer ones that wait for a yes. */
    test: testSchema,
    title: z.string(),
    today: z.date(),
    version: z.int(),
  }),
  reach: "company",
  run: async ({ actor, db, now }, { trainingId }) => {
    const { organizationId, seesNames } = actor;

    const [company, training, left, points] = await Promise.all([
      db.teamsCompany.findFirstOrThrow(),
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

    const { documentIds, questions, untold, words } = readBrief(training.brief);
    const untoldKeys = Object.values(untold).flat();

    const [editions, documents, official, asked, untoldPoints, said, { today }] = await Promise.all(
      [
        Promise.all(
          training.editions.map(async (edition) => ({
            ...(await readEdition(prisma, { ...edition, organizationId })),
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
            edition: first.edition,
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
      editions: editions.map(({ edition, lessons, naming, waiting }) => ({
        courseId: edition.courseId,
        id: edition.id,
        isBehind: edition.behindSince !== null,
        isReady: edition.readyAt !== null,
        language: edition.language,
        lessons,
        naming,
        untold: (untold[edition.language] ?? []).flatMap((key) => untoldWords.get(key) ?? []),
        waiting,
      })),
      id,
      isOpen,
      isOwn: editions.every(({ isOwn }) => isOwn),
      isRequired: training.cardId !== null,
      keeper: seesNames ? keeper : null,
      law: cardId && editions.length === 0 ? readLaw({ cardId }, company) : null,
      left: {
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
