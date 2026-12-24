import "server-only";
import { type TeamsEdition, type TransactionClient, prisma } from "@zoonk/db";
import { isTaughtHere } from "../../requirements/course-hours";
import { findLawCard } from "../../requirements/requirements";
import { type SystemDb, systemDb } from "../access/system-db";
import { toRequirementFacts } from "../required/law-facts";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";
import { type TeachableCourse, findTeachableCourse } from "./find-teachable-course";

export type Edition = Pick<TeamsEdition, "chapterIds" | "courseId" | "id" | "language"> & {
  /** Whose rows hold it: ours for a law's course the company didn't change. */
  organizationId: string;
  lessons: TeachableCourse["lessons"];
};

type Asked = {
  /** What somebody reads. */
  language: string | null;
  organizationId: string;
  trainingId: string;
};

async function listEditions(db: SystemDb, trainingId: string) {
  return db.teamsEdition.findMany({ orderBy: { createdAt: "asc" }, where: { trainingId } });
}

/** A law's course that the company took as it is has no editions, and ours answer for it. */
async function findHolder(tx: TransactionClient, { organizationId, trainingId }: Asked) {
  const db = systemDb(tx, organizationId);
  const training = await db.teamsTraining.findFirst({ where: { id: trainingId } });
  const editions = training ? await listEditions(db, training.id) : [];

  if (editions.length > 0 || !training?.cardId) {
    return { editions, organizationId };
  }

  const card = findLawCard(training.cardId);

  // Where a law sets more hours than our lessons fill, taking them would count for nothing.
  if (!card || !isTaughtHere(card, toRequirementFacts(await db.teamsCompany.findFirstOrThrow()))) {
    return { editions, organizationId };
  }

  const ours = await tx.organization.findUnique({
    select: { id: true },
    where: { slug: ZOONK_TEAMS_SLUG },
  });

  if (!ours) {
    return { editions, organizationId };
  }

  const ourDb = systemDb(tx, ours.id);

  const written = await ourDb.teamsTraining.findFirst({
    where: { cardId: training.cardId, state: "ready" },
  });

  return {
    editions: written ? await listEditions(ourDb, written.id) : [],
    organizationId: ours.id,
  };
}

/**
 * The course somebody takes: in their language once every lesson of it is written, else in the company's main
 * one, else in the first there was. Null when none is ready. It says nothing of whether they may take it,
 * which is their work's or the open training's to say.
 */
export async function getEdition(
  asked: Asked,
  tx: TransactionClient = prisma,
): Promise<Edition | null> {
  const [{ languages }, { editions, organizationId }] = [
    await systemDb(tx, asked.organizationId).teamsCompany.findFirstOrThrow({
      select: { languages: true },
    }),
    await findHolder(tx, asked),
  ];

  const ready = editions.filter(({ readyAt }) => readyAt !== null);
  const inLanguage = (wanted?: string | null) => ready.find(({ language }) => language === wanted);
  const edition = inLanguage(asked.language) ?? inLanguage(languages[0]) ?? ready[0];
  const course = edition && (await findTeachableCourse(tx, { ...edition, organizationId }));

  return course
    ? {
        chapterIds: edition.chapterIds,
        courseId: edition.courseId,
        id: edition.id,
        language: edition.language,
        lessons: course.lessons,
        organizationId,
      }
    : null;
}
