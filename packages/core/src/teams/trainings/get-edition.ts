import "server-only";
import {
  type TeamsCompany,
  type TeamsEdition,
  type TransactionClient,
  asc,
  db,
  foundRow,
} from "@zoonk/db";
import { isTaughtHere } from "../../requirements/course-hours";
import { type SystemDb, systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";
import { type PlacedCompany, type TrackedLaw, findLaw } from "../required/law-reader";
import { type TeachableCourse, findTeachableCourses } from "./find-teachable-course";

export type Edition = Pick<TeamsEdition, "chapterIds" | "courseId" | "id" | "language"> & {
  /** Whose rows hold it: ours for a law's course the company didn't change. */
  organizationId: string;
  /** False for a law's course of ours that isn't whole yet: its lessons are only names, and none of them opens. */
  isReady: boolean;
  title: string | null;
} & Pick<TeachableCourse, "chapters" | "isCatalog" | "lessons">;

type Asked = { language: string | null; trainingId: string };

type Holder = { editions: TeamsEdition[]; isOurs: boolean; organizationId: string };

const NONE: TeamsEdition[] = [];

async function listEditions(client: SystemDb, trainingIds: string[]) {
  const editions =
    trainingIds.length > 0
      ? await client.query.teamsEditions.findMany({
          orderBy: (row) => [asc(row.createdAt), asc(row.id)],
          where: { trainingId: { in: [...trainingIds] } },
        })
      : [];

  return Map.groupBy(editions, ({ trainingId }) => trainingId);
}

async function findOurs(tx: TransactionClient, cardIds: string[]): Promise<Map<string, Holder>> {
  const organizationId = cardIds.length > 0 ? await findOurCompany(tx) : null;

  if (!organizationId) {
    return new Map();
  }

  const client = systemDb(tx, organizationId);

  const trainings = await client.query.teamsTrainings.findMany({
    where: { cardId: { in: [...cardIds] }, state: { ne: "retired" } },
  });

  const editions = await listEditions(
    client,
    trainings.map(({ id }) => id),
  );

  return new Map(
    trainings.flatMap(({ cardId, id }) =>
      cardId
        ? [[cardId, { editions: editions.get(id) ?? NONE, isOurs: true, organizationId }]]
        : [],
    ),
  );
}

/** Where a law sets more hours than our lessons fill, taking them would count for nothing. */
function isOursEnough(training: TrackedLaw, company: PlacedCompany): boolean {
  const law = findLaw(company, training);
  return law !== null && isTaughtHere(law.card, law.reader);
}

/** A law's course that the company took as it is has no editions, and ours answer. */
async function findHolders(
  tx: TransactionClient,
  { company, trainingIds }: { company: TeamsCompany; trainingIds: string[] },
): Promise<Map<string, Holder>> {
  const { organizationId } = company;
  const client = systemDb(tx, organizationId);

  const [trainings, editions] = await Promise.all([
    client.query.teamsTrainings.findMany({ where: { id: { in: [...trainingIds] } } }),
    listEditions(client, trainingIds),
  ]);

  const ours = await findOurs(
    tx,
    trainings.flatMap((training) =>
      training.cardId && !editions.has(training.id) && isOursEnough(training, company)
        ? training.cardId
        : [],
    ),
  );

  return new Map(
    trainings.flatMap(({ cardId, id }) => {
      const own = editions.get(id);

      const holder = own
        ? { editions: own, isOurs: false, organizationId }
        : cardId && ours.get(cardId);

      return holder ? [[id, holder]] : [];
    }),
  );
}

/** One of ours that nobody asked for yet, or that's being written, has its name and its lessons' already. */
function pickEdition(
  { editions, isOurs }: Holder,
  { language, main }: { language: string | null; main?: string },
): TeamsEdition | undefined {
  const ready = editions.filter(({ readyAt }) => readyAt !== null);
  const shown = ready.length === 0 && isOurs ? editions : ready;
  const inLanguage = (wanted?: string | null) => shown.find((one) => one.language === wanted);
  return inLanguage(language) ?? inLanguage(main) ?? shown[0];
}

type AskedOf = { asked: readonly Asked[]; organizationId: string };

async function pickEditions(tx: TransactionClient, { asked, organizationId }: AskedOf) {
  const trainingIds = [...new Set(asked.map(({ trainingId }) => trainingId))];

  const company = foundRow(await systemDb(tx, organizationId).query.teamsCompanies.findFirst());
  const holders = await findHolders(tx, { company, trainingIds });
  const main = company.languages[0];

  const picked = asked.map(({ language, trainingId }) => {
    const holder = holders.get(trainingId);
    const edition = holder && pickEdition(holder, { language, main });
    return edition ? { edition, organizationId: holder.organizationId } : null;
  });

  return { main, picked };
}

export async function getEditionTitles(
  ask: AskedOf,
  tx: TransactionClient = db,
): Promise<(string | null)[]> {
  if (ask.asked.length === 0) {
    return [];
  }

  const { main, picked } = await pickEditions(tx, ask);

  const others = picked.map((one) =>
    one && one.edition.language !== main ? one.edition.courseId : null,
  );

  const courses = await tx.query.courses.findMany({
    columns: { id: true, title: true },
    where: { id: { in: others.filter((id) => id !== null) } },
  });

  const titleOf = new Map(courses.map(({ id, title }) => [id, title]));
  return others.map((id) => (id && titleOf.get(id)) ?? null);
}

export async function getEditions(
  { asked, organizationId }: AskedOf,
  tx: TransactionClient = db,
): Promise<(Edition | null)[]> {
  if (asked.length === 0) {
    return [];
  }

  const { main, picked } = await pickEditions(tx, { asked, organizationId });

  // Whose rows hold a course decides which it may name, so ours are asked for as ours.
  const byHolder = Map.groupBy(
    picked.filter((one) => one !== null),
    (one) => one.organizationId,
  );

  const found = await Promise.all(
    [...byHolder].map(async ([holderId, ones]) => {
      const courses = await findTeachableCourses(tx, {
        asked: ones.map(({ edition }) => edition),
        organizationId: holderId,
      });

      return ones.map((one, index) => [one, courses[index]] as const);
    }),
  );

  const courseOf = new Map(found.flat());

  return picked.map((one) => {
    const course = one && courseOf.get(one);
    const isReady = one !== null && one.edition.readyAt !== null;

    return course
      ? {
          chapterIds: one.edition.chapterIds,
          chapters: course.chapters,
          courseId: one.edition.courseId,
          id: one.edition.id,
          isCatalog: course.isCatalog,
          isReady,
          language: one.edition.language,
          lessons: isReady
            ? course.lessons
            : course.lessons.map((lesson) => ({ ...lesson, isSetAside: false, isWritten: false })),
          organizationId: one.organizationId,
          title: one.edition.language === main ? null : course.title,
        }
      : null;
  });
}

/**
 * In their language once every lesson of it is written, else in the company's main one, else in the first
 * there was. Null when none is ready, unless it's one of ours (`isReady`). It says nothing of whether they may take it, which is their work's or
 * the open training's to say.
 */
export async function getEdition(
  { organizationId, ...ask }: Asked & { organizationId: string },
  tx: TransactionClient = db,
): Promise<Edition | null> {
  const [edition = null] = await getEditions({ asked: [ask], organizationId }, tx);
  return edition;
}
