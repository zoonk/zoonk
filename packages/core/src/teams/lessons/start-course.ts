import "server-only";
import { type TeamsOwnPart, type TransactionClient, eq, sameAs, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { type OwnDb } from "../access/own-db";
import { type TeamsActor } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { startWork } from "../work/finish-work";
import { type HeldPart, holdPart } from "./_utils/own-part";
import {
  type GivenLesson,
  type OpenedCourse,
  type OpenedLesson,
  countMinutes,
  findGiven,
  openCourse,
} from "./given";

const PIN_YEARS = 1;

/** A version somebody is in keeps its screens until a year after their last visit. */
export async function pinLessons(
  tx: TransactionClient,
  { lessons, now }: { lessons: readonly { id: string; version: number }[]; now: Date },
): Promise<void> {
  const until = new Date(now);
  until.setUTCFullYear(until.getUTCFullYear() + PIN_YEARS);

  await tx.execute(sql`
    INSERT INTO lesson_pins (lesson_id, version, until)
    SELECT lesson_id, version, ${until} FROM unnest(
      ${sql.param(lessons.map(({ id }) => id))}::uuid[], ${sql.param(lessons.map(({ version }) => version))}::int[]
    ) AS pinned (lesson_id, version) ORDER BY lesson_id
    ON CONFLICT (lesson_id, version) DO UPDATE
    SET until = GREATEST(lesson_pins.until, EXCLUDED.until), updated_at = now()`);
}

/** Longer than anybody looks at a first screen before they answer it. */
const REPLACED_WITHIN_MS = MS_PER_DAY;

/** The version on their screen is the lesson's, or was when the page opened. Any other is made up. */
async function mayStart(
  tx: TransactionClient,
  { lesson, now, version }: { lesson: GivenLesson; now: Date; version: number },
): Promise<boolean> {
  if (version === lesson.version) {
    return true;
  }

  const replaced = await tx.$count(
    tables.steps,
    matching.steps({
      lessonId: lesson.id,
      retiredAt: { gte: new Date(now.getTime() - REPLACED_WITHIN_MS) },
      staged: false,
      version,
    }),
  );

  return replaced > 0;
}

/** Whoever finds it fixed already keeps that one, so it never changes under them. */
export async function fixVersion(
  { db, now, tx }: Pick<Starting, "db" | "now" | "tx">,
  { lesson, version }: { lesson: GivenLesson; version: number },
): Promise<boolean> {
  if (!lesson.part || !(await mayStart(tx, { lesson, now, version }))) {
    return false;
  }

  // Before the part, in the order whoever begins the course takes them.
  await pinLessons(tx, { lessons: [{ id: lesson.id, version }], now });

  await db
    .update(tables.teamsOwnParts)
    .set({ createdAt: now, lessonVersion: version })
    .where(matching.teamsOwnParts({ id: lesson.part.id, lessonVersion: { isNull: true } }));

  return true;
}

type Starting = { db: OwnDb; now: Date; organizationId: string; tx: TransactionClient };

async function fixCourse(
  { db, now, organizationId, tx }: Starting,
  { language, lessons, training, work }: Omit<OpenedCourse, "isCatalog">,
): Promise<boolean> {
  if (work) {
    const isStarted = await startWork(tx, {
      language,
      now,
      organizationId,
      plannedMinutes: countMinutes(lessons),
      workId: work.id,
    });

    if (!isStarted) {
      return false;
    }
  }

  const workId = work?.id ?? null;
  const trainingId = training.id;

  // Two devices may answer their first question at once: the first one fixes the course for both.
  if (lessons.length > 0) {
    await db
      .insert(tables.teamsOwnParts)
      .values(
        lessons.map(({ id: lessonId, isCheck, version: lessonVersion }, position) => ({
          isCheck,
          language,
          lessonId,
          lessonVersion,
          position,
          trainingId,
          workId,
        })),
      )
      .onConflictDoNothing();
  }

  await pinLessons(tx, {
    lessons: lessons.flatMap(({ id, version }) => (version === null ? [] : [{ id, version }])),
    now,
  });

  return true;
}

async function startCourse({
  actor,
  db,
  now,
  opened,
  tx,
  version,
}: {
  actor: TeamsActor;
  db: OwnDb;
  now: Date;
  opened: OpenedLesson;
  tx: TransactionClient;
  version: number;
}): Promise<TeamsOwnPart | null> {
  const { isCatalog, lesson: onScreen, training, work } = opened;

  const lessons = opened.lessons.map((lesson) =>
    lesson.id === onScreen.id ? { ...lesson, version } : lesson,
  );

  if (!isCatalog && lessons.some((lesson) => lesson.version === null && !lesson.isCheck)) {
    return refuse("notWritten");
  }

  if (!(await mayStart(tx, { lesson: onScreen, now, version }))) {
    return notThere();
  }

  const { organizationId } = actor;

  if (!(await fixCourse({ db, now, organizationId, tx }, { ...opened, lessons }))) {
    return notThere();
  }

  return db.query.teamsOwnParts
    .findFirst({
      where: { lessonId: onScreen.id, trainingId: training.id, workId: sameAs(work?.id ?? null) },
    })
    .then((row) => row ?? null);
}

/**
 * A course is done when the practice that opens it is, however it went. If it waited for the lessons somebody missed,
 * the company would see who did well by who finished the same day. So the practice starts the course as its first
 * lesson would, with the same paid minutes for everybody, and leaves each lesson theirs to take and no longer
 * needed. A law asks for every lesson, whoever knows it.
 */
export async function startByPractice(starting: Starting, workId: string): Promise<void> {
  const { db, organizationId, tx } = starting;
  const given = await findGiven(db, workId);

  const course =
    given && !given.training.cardId
      ? await openCourse({ client: tx, db, organizationId }, given)
      : null;

  if (!course) {
    return;
  }

  const isStarted = course.lessons.some(({ part }) => part);

  const isWritten =
    course.isCatalog || course.lessons.every(({ isCheck, version }) => isCheck || version !== null);

  if (!isStarted && isWritten && course.lessons.length > 0) {
    await fixCourse(starting, course);
  }

  await db
    .update(tables.teamsOwnParts)
    .set({ isOptional: true })
    .where(matching.teamsOwnParts({ isCheck: false, workId }));
}

async function beginAgain(
  { db, now, tx }: Pick<Starting, "db" | "now" | "tx">,
  { gone, version }: { gone: TeamsOwnPart; version: number },
): Promise<TeamsOwnPart | null> {
  const { isCheck, isOptional, language, lessonId, position, trainingId, workId } = gone;
  const held = await holdPart(tx, { db, partId: gone.id });

  // Of two devices that begin it at once, the second finds what the first one made.
  if (held) {
    await db.delete(tables.teamsOwnParts).where(eq(tables.teamsOwnParts.id, gone.id));

    await db
      .insert(tables.teamsOwnParts)
      .values([
        {
          isCheck,
          isOptional,
          language,
          lessonId,
          lessonVersion: version,
          position,
          seconds: held.part.seconds,
          trainingId,
          workId,
        },
      ]);

    await pinLessons(tx, { lessons: [{ id: lessonId, version }], now });
  }

  return db.query.teamsOwnParts
    .findFirst({ where: { lessonId, trainingId, workId: sameAs(workId) } })
    .then((row) => row ?? null);
}

async function findPart({
  opened,
  ...given
}: Parameters<typeof startCourse>[0]): Promise<TeamsOwnPart | null> {
  const { gone, part, version } = opened.lesson;

  if (part?.lessonVersion === null) {
    return (await fixVersion(given, { lesson: opened.lesson, version: given.version }))
      ? part
      : null;
  }

  if (part) {
    return part;
  }

  if (!gone) {
    return startCourse({ ...given, opened });
  }

  return version === given.version ? beginAgain(given, { gone, version }) : null;
}

/** One they finished may show newer screens than theirs, once those are gone. */
export function isOnScreen(
  { part }: Pick<HeldPart, "part">,
  { lesson, version }: { lesson: GivenLesson; version: number },
): boolean {
  return part.lessonVersion === version || (part.doneAt !== null && lesson.version === version);
}

export async function holdOpenedPart({
  opened,
  ...given
}: Parameters<typeof startCourse>[0]): Promise<HeldPart> {
  const part = await findPart({ ...given, opened });
  const held = part && (await holdPart(given.tx, { db: given.db, partId: part.id }));
  const { lesson } = opened;
  return held && isOnScreen(held, { lesson, version: given.version }) ? held : notThere();
}
