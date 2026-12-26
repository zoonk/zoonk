import { asc, db, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { WITH_SIZE, countPages } from "../documents/_utils/document-size";
import { getLawGiving, lawGivingSchema } from "../giving/_utils/law-giving";
import { findFeedback } from "../notes/find-notes";
import { readAsked } from "../notes/send-question";
import { readToday } from "../people/_utils/read-today";
import { isAsked } from "../required/_utils/is-asked";
import { lawSchema, readLaw } from "../required/_utils/read-law";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { findOurTrainings } from "../required/our-trainings";
import { readBrief } from "./brief";
import { EDITIONS_IN_ORDER } from "./in-order";
import { editionSchema, readEdition } from "./read-edition";
import { policySchema, readPolicy, readTest, situationSchema, testSchema } from "./training-parts";
import { findNotYet, findWhatsLeft } from "./whats-left";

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
    lawGiving: lawGivingSchema,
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
  run: async ({ actor, db: client, now }, { trainingId }) => {
    const { organizationId, seesNames } = actor;

    const [company, training, left, points, ours] = await Promise.all([
      readPlacedCompany(client),
      client.query.teamsTrainings.findFirst({
        where: { id: trainingId },
        with: {
          editions: EDITIONS_IN_ORDER,
          keeper: { columns: { id: true, name: true } },
          policy: true,
          situation: { columns: { id: true, state: true, title: true } },
        },
      }),
      findWhatsLeft(db, { organizationId, trainingId }),
      client.$groups(
        tables.teamsPoints,
        { by: ["state"] },
        eq(tables.teamsPoints.trainingId, trainingId),
      ),
      findOurTrainings(),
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
          training.editions.map(async (edition, place) => ({
            ...(await readEdition(db, { ...edition, brief, isMain: place === 0 })),
            edition,
          })),
        ),
        db.query.brandDocuments.findMany({
          ...WITH_SIZE,
          orderBy: (row) => [asc(row.createdAt), asc(row.id)],
          where: { archivedAt: { isNull: true }, id: { in: [...documentIds] }, organizationId },
        }),
        db.query.sources.findMany({
          columns: { title: true, url: true },
          orderBy: (row) => [asc(row.title), asc(row.id)],
          where: {
            lessons: {
              lesson: {
                homeChapter: {
                  homeCourseId: { in: training.editions.map(({ courseId }) => courseId) },
                },
              },
            },
          },
        }),
        readAsked(db, { noteIds: questions.flatMap(({ noteId }) => noteId ?? []), organizationId }),
        client.query.teamsPoints.findMany({ where: { key: { in: [...untoldKeys] }, trainingId } }),
        findFeedback(db, { actor, keeperId: training.keeperId, now, trainingId }),
        readToday(client, now),
      ],
    );

    const [first] = editions;

    const test =
      first && !training.cardId
        ? await readTest(db, {
            brief,
            editions: [first.edition, ...training.editions.slice(1)],
            lessonIds: first.lessons.map(({ id }) => id),
            mark: training.mark,
          })
        : null;

    const untoldWords = new Map(untoldPoints.map((point) => [point.key, point.words]));

    const counts = new Map(points.map(({ count, state }) => [state, count]));
    const { cardId, id, isOpen, keeper, situation, state, title, version } = training;

    return {
      documents: documents.map((document) => ({
        id: document.id,
        isFile: document.origin === "upload",
        pages: countPages(document),
        title: document.title,
      })),
      editions: editions.map(({ edition, lessons, naming, waiting, ...course }) => ({
        chapters: course.chapters,
        courseId: edition.courseId,
        id: edition.id,
        isBehind: course.isBehind,
        isCatalog: course.isCatalog,
        isGoing: course.isGoing,
        isReady: edition.readyAt !== null,
        isWhole: course.isWhole,
        language: edition.language,
        lessons,
        naming,
        toWrite: course.toWrite,
        untold: course.lost.flatMap((key) => untoldWords.get(key) ?? []),
        waiting,
        waitingToWrite: course.waitingToWrite,
      })),
      id,
      isAsked: isAsked(company, training),
      isOpen,
      isOwn: editions.every(({ isOwn }) => isOwn),
      isRequired: training.cardId !== null,
      keeper: seesNames ? keeper : null,
      law: cardId && editions.length === 0 ? readLaw({ cardId }, { company, ours }) : null,
      lawGiving: getLawGiving(cardId, toRequirementFacts(company)),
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
        all: points.reduce((sum, { count }) => sum + count, 0),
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
