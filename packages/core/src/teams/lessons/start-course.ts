import "server-only";
import { type TeamsOwnPart, type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type OwnDb } from "../access/own-db";
import { type TeamsActor } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { startWork } from "../work/finish-work";
import { type HeldPart, holdPart } from "./_utils/own-part";
import { type GivenLesson, type OpenedLesson, countMinutes } from "./given";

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

/**
 * Fixes what they take, at their first answer or their second screen: the training's version and language on
 * the work, and every lesson with its version on their own parts. `version` is the one on their screen.
 */
async function startCourse({
  actor,
  db,
  now,
  opened: { language, lesson: onScreen, lessons, training, work },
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

  if (work) {
    const isStarted = await startWork(tx, {
      language,
      now,
      organizationId: actor.organizationId,
      plannedMinutes: countMinutes(lessons),
      workId: work.id,
    });

    if (!isStarted) {
      return notThere();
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
  return db.teamsOwnPart.findFirst({ where: { lessonId: onScreen.id, trainingId, workId } });
}

/** Their part of this lesson, held, starting the course when this is where it starts. */
export async function holdOpenedPart({
  opened,
  ...given
}: Parameters<typeof startCourse>[0]): Promise<HeldPart> {
  const part = opened.lesson.part ?? (await startCourse({ ...given, opened }));
  const held = part && (await holdPart(given.tx, { db: given.db, partId: part.id }));

  return held?.part.lessonVersion === given.version ? held : notThere();
}
