import "server-only";
import { type TeamsOwnPart, type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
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
  tx: Pick<TransactionClient, "$executeRaw">,
  { lessons, now }: { lessons: readonly { id: string; version: number }[]; now: Date },
): Promise<void> {
  const until = new Date(now);
  until.setUTCFullYear(until.getUTCFullYear() + PIN_YEARS);

  await tx.$executeRaw`
    INSERT INTO lesson_pins (lesson_id, version, until)
    SELECT lesson_id, version, ${until} FROM unnest(
      ${lessons.map(({ id }) => id)}::uuid[], ${lessons.map(({ version }) => version)}::int[]
    ) AS pinned (lesson_id, version) ORDER BY lesson_id
    ON CONFLICT (lesson_id, version) DO UPDATE
    SET until = GREATEST(lesson_pins.until, EXCLUDED.until), updated_at = now()`;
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

  const replaced = await tx.step.count({
    where: {
      lessonId: lesson.id,
      retiredAt: { gte: new Date(now.getTime() - REPLACED_WITHIN_MS) },
      staged: false,
      version,
    },
  });

  return replaced > 0;
}

type Starting = { db: OwnDb; now: Date; organizationId: string; tx: TransactionClient };

/**
 * Fixes what they take: the training's version and language on the work, and every lesson with its version on
 * their own parts. False for a work that's over.
 */
async function fixCourse(
  { db, now, organizationId, tx }: Starting,
  {
    language,
    training,
    work,
    written,
  }: Pick<OpenedCourse, "language" | "training" | "work"> & {
    written: readonly (GivenLesson & { version: number })[];
  },
): Promise<boolean> {
  if (work) {
    const isStarted = await startWork(tx, {
      language,
      now,
      organizationId,
      plannedMinutes: countMinutes(written),
      workId: work.id,
    });

    if (!isStarted) {
      return false;
    }
  }

  const workId = work?.id ?? null;
  const trainingId = training.id;

  // Two devices may answer their first question at once: the first one fixes the course for both.
  await db.teamsOwnPart.createMany({
    data: written.map(({ id: lessonId, isCheck, version: lessonVersion }, position) => ({
      isCheck,
      language,
      lessonId,
      lessonVersion,
      position,
      trainingId,
      workId,
    })),
    skipDuplicates: true,
  });

  await pinLessons(tx, { lessons: written, now });
  return true;
}

/** At their first answer or their second screen. `version` is the one on their screen. */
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
  const { lesson: onScreen, lessons, training, work } = opened;

  const written = lessons.flatMap((lesson) => {
    const taken = lesson.id === onScreen.id ? version : lesson.version;
    return taken === null ? [] : [{ ...lesson, version: taken }];
  });

  if (written.length < lessons.length) {
    return refuse("notWritten");
  }

  if (!(await mayStart(tx, { lesson: onScreen, now, version }))) {
    return notThere();
  }

  const { organizationId } = actor;

  if (!(await fixCourse({ db, now, organizationId, tx }, { ...opened, written }))) {
    return notThere();
  }

  return db.teamsOwnPart.findFirst({
    where: { lessonId: onScreen.id, trainingId: training.id, workId: work?.id ?? null },
  });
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

  const written = course.lessons.flatMap((lesson) =>
    lesson.version === null ? [] : [{ ...lesson, version: lesson.version }],
  );

  const isStarted = course.lessons.some(({ part }) => part);

  if (!isStarted && written.length > 0 && written.length === course.lessons.length) {
    await fixCourse(starting, { ...course, written });
  }

  await db.teamsOwnPart.updateMany({
    data: { isOptional: true },
    where: { isCheck: false, workId },
  });
}

/** One whose screens are gone, begun again on the ones there are now. The time they spent in it is still theirs. */
async function beginAgain(
  { db, now, tx }: Pick<Starting, "db" | "now" | "tx">,
  { gone, version }: { gone: TeamsOwnPart; version: number },
): Promise<TeamsOwnPart | null> {
  const { isCheck, isOptional, language, lessonId, position, trainingId, workId } = gone;
  const held = await holdPart(tx, { db, partId: gone.id });

  // Of two devices that begin it at once, the second finds what the first one made.
  if (held) {
    await db.teamsOwnPart.deleteMany({ where: { id: gone.id } });

    await db.teamsOwnPart.createMany({
      data: [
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
      ],
    });

    await pinLessons(tx, { lessons: [{ id: lessonId, version }], now });
  }

  return db.teamsOwnPart.findFirst({ where: { lessonId, trainingId, workId } });
}

async function findPart({
  opened,
  ...given
}: Parameters<typeof startCourse>[0]): Promise<TeamsOwnPart | null> {
  const { gone, part, version } = opened.lesson;

  if (part) {
    return part;
  }

  if (!gone) {
    return startCourse({ ...given, opened });
  }

  return version === given.version ? beginAgain(given, { gone, version }) : null;
}

/** Their part of this lesson, held, starting the course when this is where it starts. */
export async function holdOpenedPart({
  opened,
  ...given
}: Parameters<typeof startCourse>[0]): Promise<HeldPart> {
  const part = await findPart({ ...given, opened });
  const held = part && (await holdPart(given.tx, { db: given.db, partId: part.id }));

  // One they finished may show newer screens than theirs, once those are gone.
  const isTheirs =
    held?.part.lessonVersion === given.version ||
    (held?.part.doneAt && opened.lesson.version === given.version);

  return held && isTheirs ? held : notThere();
}
