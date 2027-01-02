import "server-only";
import { type Filter, type TransactionClient, foundRow } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { isTaughtHere } from "../../requirements/course-hours";
import { type SystemDb, systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";
import { findLaw } from "../required/law-reader";
import { type Brief, isGoing, readBrief } from "../trainings/brief";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";

/** A law's course the company takes as we wrote it. Its own copy has editions, and it writes those. */
export const TAKEN_AS_IT_IS = {
  cardId: { isNotNull: true },
  editions: false,
  state: { ne: "retired" },
} satisfies Filter<"teamsTrainings">;

/** Which of these courses are ours, by their law. One this place's law wants more hours for isn't. */
async function listOurs(
  db: SystemDb,
  trainingIds: readonly string[],
): Promise<{ cardOf: ReadonlyMap<string, string>; languages: readonly string[] }> {
  const [company, trainings] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsTrainings.findMany({
      where: { ...TAKEN_AS_IT_IS, id: { in: [...trainingIds] } },
    }),
  ]);

  const laws = trainings.flatMap((training): [string, string][] => {
    const law = findLaw(company, training);
    return law && isTaughtHere(law.card, law.reader) ? [[training.id, law.card.id]] : [];
  });

  return { cardOf: new Map(laws), languages: company.languages };
}

/** Whether it's given with a course of ours, written or not. */
export async function isOurLaw(
  tx: TransactionClient,
  { organizationId, trainingId }: { organizationId: string; trainingId: string },
): Promise<boolean> {
  const { cardOf } = await listOurs(systemDb(tx, organizationId), [trainingId]);
  return cardOf.size > 0;
}

function findByLaw(
  tx: TransactionClient,
  { cardIds, ourId }: { cardIds: string[]; ourId: string },
) {
  return systemDb(tx, ourId).query.teamsTrainings.findMany({
    orderBy: { id: "asc" },
    where: { cardId: { in: cardIds }, state: { ne: "retired" } },
    with: { editions: EDITIONS_IN_ORDER },
  });
}

export type LawCourse = Awaited<ReturnType<typeof findByLaw>>[number];

export function isWholeIn({ editions }: LawCourse, languages: readonly string[]): boolean {
  return pickEditions(editions, languages).every(({ readyAt }) => readyAt !== null);
}

/** The company's languages that the course has, in the company's order. With none of them, the one it's made in. */
export function pickEditions<Edition extends { language: string }>(
  editions: readonly Edition[],
  languages: readonly string[],
): Edition[] {
  const theirs = languages.flatMap(
    (language) => editions.find((edition) => edition.language === language) ?? [],
  );

  return theirs.length > 0 ? theirs : editions.slice(0, 1);
}

/**
 * What a course becoming whole and somebody being given it have to agree on: whichever is second sees the first, so
 * nobody is left waiting for a course that's there. One lock for all of ours, taken after a company's people.
 */
export function lockLawCourses(tx: TransactionClient, ourId: string): Promise<void> {
  return lockCourseHome({ homeId: ourId, transaction: tx });
}

/**
 * Under `lockLawCourses` while any of them has a language to write, which is once in the life of each. Null for a law so
 * new that our daily round hasn't named its lessons (`keepOurTrainings`).
 */
export async function holdLawCourses(
  tx: TransactionClient,
  { organizationId, trainingIds }: { organizationId: string; trainingIds: readonly string[] },
): Promise<{
  cardIds: string[];
  courseOf: ReadonlyMap<string, LawCourse | null>;
  languages: readonly string[];
  ourId: string;
} | null> {
  const { cardOf, languages } =
    trainingIds.length > 0
      ? await listOurs(systemDb(tx, organizationId), trainingIds)
      : { cardOf: new Map<string, string>(), languages: [] };

  const ourId = cardOf.size > 0 ? await findOurCompany(tx) : null;

  if (!ourId) {
    return null;
  }

  const cardIds = [...new Set(cardOf.values())];
  const asked = { cardIds, ourId };
  const seen = await findByLaw(tx, asked);

  const isWritten =
    seen.length === cardIds.length && seen.every((course) => isWholeIn(course, languages));

  if (!isWritten) {
    await lockLawCourses(tx, ourId);
  }

  const courses = isWritten ? seen : await findByLaw(tx, asked);
  const byCard = new Map(courses.map((course) => [course.cardId, course]));

  return {
    cardIds,
    courseOf: new Map(
      [...cardOf].map(([trainingId, cardId]) => [trainingId, byCard.get(cardId) ?? null]),
    ),
    languages,
    ourId,
  };
}

/** Somebody asked for it, it isn't there, and nobody works on it. */
export function hasFailed(
  brief: Brief,
  { courseId, readyAt }: Pick<LawCourse["editions"][number], "courseId" | "readyAt">,
): boolean {
  return (
    readyAt === null &&
    !isGoing(brief, courseId) &&
    brief.asked.some((ask) => ask.courseId === courseId)
  );
}

/** By its law, until when somebody may have waited for a course of ours. */
export async function findWhenLawsCame(
  tx: TransactionClient,
  cardIds: readonly string[],
): Promise<ReadonlyMap<string, Date>> {
  const ourId = cardIds.length > 0 ? await findOurCompany(tx) : null;
  const courses = ourId ? await findByLaw(tx, { cardIds: [...cardIds], ourId }) : [];

  return new Map(
    courses.flatMap(({ brief, cardId }): [string, Date][] => {
      const { settledAt } = readBrief(brief);
      return cardId && settledAt ? [[cardId, new Date(settledAt)]] : [];
    }),
  );
}

/** Nobody gets one before it's whole, and whoever reads a language that's being written waits for that one. */
export function readLawWait(course: LawCourse | null): {
  isReady: boolean;
  onTheirWay: ReadonlySet<string>;
} {
  const editions = course?.editions ?? [];
  const going = readBrief(course?.brief);

  return {
    isReady: editions.some(({ readyAt }) => readyAt !== null),
    onTheirWay: new Set(
      editions.flatMap(({ courseId, language, readyAt }) =>
        readyAt === null && isGoing(going, courseId) ? [language] : [],
      ),
    ),
  };
}

export const UNWRITTEN = ["failed", "writing"] as const;
export type Unwritten = (typeof UNWRITTEN)[number];

function readUnwritten(course: LawCourse | null): Unwritten | null {
  const { isReady, onTheirWay } = readLawWait(course);

  if (!course || isReady) {
    return isReady ? null : "writing";
  }

  const brief = readBrief(course.brief);
  const isFailed = course.editions.some((edition) => hasFailed(brief, edition));
  return isFailed && onTheirWay.size === 0 ? "failed" : "writing";
}

/** Which of these trainings are a course of ours on a law that isn't all there, so nobody has one yet. */
export async function findUnwrittenLaws(
  tx: TransactionClient,
  { organizationId, trainingIds }: { organizationId: string; trainingIds: readonly string[] },
): Promise<ReadonlyMap<string, Unwritten>> {
  const { cardOf } =
    trainingIds.length > 0
      ? await listOurs(systemDb(tx, organizationId), trainingIds)
      : { cardOf: new Map<string, string>() };

  const cardIds = [...new Set(cardOf.values())];
  const ourId = cardIds.length > 0 ? await findOurCompany(tx) : null;
  const courses = ourId ? await findByLaw(tx, { cardIds, ourId }) : [];

  return new Map(
    [...cardOf].flatMap(([trainingId, cardId]) => {
      const unwritten = readUnwritten(courses.find((course) => course.cardId === cardId) ?? null);
      return unwritten ? [[trainingId, unwritten] as const] : [];
    }),
  );
}

/** For a page about something somebody may give: false only for a course on a law that isn't all there. */
export async function isLawWhole(
  tx: TransactionClient,
  {
    organizationId,
    what,
  }: { organizationId: string; what: { kind: string; trainingId?: string | null } },
): Promise<boolean> {
  const trainingIds = what.trainingId ? [what.trainingId] : [];
  return (await findUnwrittenLaws(tx, { organizationId, trainingIds })).size === 0;
}

/** Whether somebody's ask for our course on this law is being written now, in any of its languages. */
export async function isLawGoing(tx: TransactionClient, cardId: string | null): Promise<boolean> {
  const ourId = cardId ? await findOurCompany(tx) : null;
  const [course] = cardId && ourId ? await findByLaw(tx, { cardIds: [cardId], ourId }) : [];
  return course !== undefined && readLawWait(course).onTheirWay.size > 0;
}
