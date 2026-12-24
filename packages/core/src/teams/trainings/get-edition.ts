import "server-only";
import { type TeamsEdition, type TransactionClient, prisma } from "@zoonk/db";
import { isTaughtHere } from "../../requirements/course-hours";
import { findLawCard } from "../../requirements/requirements";
import { type SystemDb, systemDb } from "../access/system-db";
import { type PlacedCompany, readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";
import { type TeachableCourse, findTeachableCourses } from "./find-teachable-course";

export type Edition = Pick<TeamsEdition, "chapterIds" | "courseId" | "id" | "language"> & {
  /** Whose rows hold it: ours for a law's course the company didn't change. */
  organizationId: string;
  lessons: TeachableCourse["lessons"];
  /** What the course is called in this language. Null in the company's main one, which the training is named in. */
  title: string | null;
};

type Asked = {
  /** What somebody reads. */
  language: string | null;
  trainingId: string;
};

type Holder = { editions: TeamsEdition[]; organizationId: string };

const NONE: TeamsEdition[] = [];

/** By training, the first there was first. */
async function listEditions(db: SystemDb, trainingIds: string[]) {
  const editions =
    trainingIds.length > 0
      ? await db.teamsEdition.findMany({
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          where: { trainingId: { in: trainingIds } },
        })
      : [];

  return Map.groupBy(editions, ({ trainingId }) => trainingId);
}

/** Ours for these laws, by card. */
async function findOurs(tx: TransactionClient, cardIds: string[]): Promise<Map<string, Holder>> {
  const ours =
    cardIds.length > 0
      ? await tx.organization.findUnique({
          select: { id: true },
          where: { slug: ZOONK_TEAMS_SLUG },
        })
      : null;

  if (!ours) {
    return new Map();
  }

  const db = systemDb(tx, ours.id);

  const written = await db.teamsTraining.findMany({
    where: { cardId: { in: cardIds }, state: "ready" },
  });

  const editions = await listEditions(
    db,
    written.map(({ id }) => id),
  );

  return new Map(
    written.flatMap(({ cardId, id }) =>
      cardId ? [[cardId, { editions: editions.get(id) ?? NONE, organizationId: ours.id }]] : [],
    ),
  );
}

/** Where a law sets more hours than our lessons fill, taking them would count for nothing. */
function isOursEnough(cardId: string, company: PlacedCompany): boolean {
  const card = findLawCard(cardId);
  return card !== null && isTaughtHere(card, toRequirementFacts(company));
}

/** Who holds each training's editions. A law's course that the company took as it is has none, and ours answer. */
async function findHolders(
  tx: TransactionClient,
  {
    company,
    trainingIds,
  }: { company: Awaited<ReturnType<typeof readPlacedCompany>>; trainingIds: string[] },
): Promise<Map<string, Holder>> {
  const { organizationId } = company;
  const db = systemDb(tx, organizationId);

  const [trainings, editions] = await Promise.all([
    db.teamsTraining.findMany({ where: { id: { in: trainingIds } } }),
    listEditions(db, trainingIds),
  ]);

  const ours = await findOurs(
    tx,
    trainings.flatMap(({ cardId, id }) =>
      cardId && !editions.has(id) && isOursEnough(cardId, company) ? cardId : [],
    ),
  );

  return new Map(
    trainings.flatMap(({ cardId, id }) => {
      const own = editions.get(id);
      const holder = own ? { editions: own, organizationId } : cardId && ours.get(cardId);
      return holder ? [[id, holder]] : [];
    }),
  );
}

function pickEdition(
  { editions }: Holder,
  { language, main }: { language: string | null; main?: string },
): TeamsEdition | undefined {
  const ready = editions.filter(({ readyAt }) => readyAt !== null);
  const inLanguage = (wanted?: string | null) => ready.find((one) => one.language === wanted);
  return inLanguage(language) ?? inLanguage(main) ?? ready[0];
}

type AskedOf = { asked: readonly Asked[]; organizationId: string };

/** The edition each one asked gets, in that order, and the company's main language. */
async function pickEditions(tx: TransactionClient, { asked, organizationId }: AskedOf) {
  const trainingIds = [...new Set(asked.map(({ trainingId }) => trainingId))];

  const company = await readPlacedCompany(systemDb(tx, organizationId));
  const holders = await findHolders(tx, { company, trainingIds });
  const main = company.languages[0];

  const picked = asked.map(({ language, trainingId }) => {
    const holder = holders.get(trainingId);
    const edition = holder && pickEdition(holder, { language, main });
    return edition ? { edition, organizationId: holder.organizationId } : null;
  });

  return { main, picked };
}

/** What each course is called in what somebody reads, in the order asked. Null in the company's main language. */
export async function getEditionTitles(
  ask: AskedOf,
  tx: TransactionClient = prisma,
): Promise<(string | null)[]> {
  if (ask.asked.length === 0) {
    return [];
  }

  const { main, picked } = await pickEditions(tx, ask);

  const others = picked.map((one) =>
    one && one.edition.language !== main ? one.edition.courseId : null,
  );

  const courses = await tx.course.findMany({
    select: { id: true, title: true },
    where: { id: { in: others.filter((id) => id !== null) } },
  });

  const titleOf = new Map(courses.map(({ id, title }) => [id, title]));
  return others.map((id) => (id && titleOf.get(id)) ?? null);
}

/** The same for many courses of one company, read together: one for each asked, in that order. */
export async function getEditions(
  { asked, organizationId }: AskedOf,
  tx: TransactionClient = prisma,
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

    return course
      ? {
          chapterIds: one.edition.chapterIds,
          courseId: one.edition.courseId,
          id: one.edition.id,
          language: one.edition.language,
          lessons: course.lessons,
          organizationId: one.organizationId,
          title: one.edition.language === main ? null : course.title,
        }
      : null;
  });
}

/**
 * The course somebody takes: in their language once every lesson of it is written, else in the company's main
 * one, else in the first there was. Null when none is ready. It says nothing of whether they may take it,
 * which is their work's or the open training's to say.
 */
export async function getEdition(
  { organizationId, ...ask }: Asked & { organizationId: string },
  tx: TransactionClient = prisma,
): Promise<Edition | null> {
  const [edition = null] = await getEditions({ asked: [ask], organizationId }, tx);
  return edition;
}
