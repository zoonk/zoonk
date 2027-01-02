import "server-only";
import { type TeamsOwnPart, type TransactionClient, tables } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { matching } from "../access/matching";
import { type OwnDb } from "../access/own-db";
import { type Edition, getEditions } from "../trainings/get-edition";
import { findMissed } from "./_utils/find-missed";
import { getRound } from "./_utils/own-part";
import { OPENS } from "./_utils/set-aside";

type Row<Table extends "teamsTrainings" | "teamsWorks"> = NonNullable<
  Awaited<ReturnType<OwnDb["query"][Table]["findFirst"]>>
>;

type ShownTraining = Row<"teamsTrainings">;
export type ShownWork = Row<"teamsWorks">;

export type Given = { training: ShownTraining; work: ShownWork | null };

export function getGivenId({ training, work }: Given): string {
  return work?.id ?? training.id;
}

async function hasBegunAlone(db: OwnDb, trainingId: string): Promise<boolean> {
  return (
    (await db.$count(
      tables.teamsOwnParts,
      matching.teamsOwnParts({ trainingId, workId: { isNull: true } }),
    )) > 0
  );
}

/**
 * A work's id or a training's. An open course somebody also gave them is that work: they take it once. One
 * they began while it was open is theirs to finish, whatever became of it since. A course that's neither
 * theirs nor open isn't there.
 */
export async function findGiven(db: OwnDb, givenId: string): Promise<Given | null> {
  const work = await db.query.teamsWorks.findFirst({ where: { id: givenId } });

  if (work && (work.kind !== "training" || !work.trainingId)) {
    return null;
  }

  const trainingId = work?.trainingId ?? givenId;

  const [training, open] = await Promise.all([
    db.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    work ??
      db.query.teamsWorks.findFirst({
        where: { doneOn: { isNull: true }, kind: "training", trainingId },
      }),
  ]);

  if (!training) {
    return null;
  }

  const canTake =
    open !== undefined ||
    (training.isOpen && training.state === "ready") ||
    (await hasBegunAlone(db, trainingId));

  return canTake ? { training, work: open ?? null } : null;
}

type OutlinedLesson = {
  /** Null once it left the course. */
  chapterId: string | null;
  id: string;
  isCheck: boolean;
  isKnown: boolean;
  isWritten: boolean;
  minutes: number;
  part: TeamsOwnPart | null;
  title: string;
};

export type GivenLesson = Omit<OutlinedLesson, "isWritten"> & { version: number | null };

export type OutlinedCourse = Given & {
  chapters: { id: string; title: string }[];
  /** It opens with its first chapter, and the others are written as people get to them. */
  isCatalog: boolean;
  /** False for a law's course of ours before all of it is written: they see its lessons by name, and start none. */
  isReady: boolean;
  language: string;
  lessons: OutlinedLesson[];
  title: string;
};

export type OpenedCourse = Omit<OutlinedCourse, "lessons"> & { lessons: GivenLesson[] };

type Scope = { client: TransactionClient; db: OwnDb; organizationId: string };
type KnownLesson = Pick<OutlinedLesson, "id" | "isWritten" | "minutes" | "title">;

type Begun = Given & {
  edition: Edition | null;
  missed: ReadonlySet<string> | null;
  parts: readonly TeamsOwnPart[];
};

/** A lesson that left the course since is still theirs to finish, as long as it opens. */
async function findLeftLessons(
  client: TransactionClient,
  begun: readonly Begun[],
): Promise<Map<string, KnownLesson>> {
  const gone = begun.flatMap(({ edition, parts }) => {
    const inCourse = new Set(edition?.lessons.map(({ id }) => id));
    return parts.filter(({ lessonId }) => !inCourse.has(lessonId));
  });

  const left =
    gone.length === 0
      ? []
      : await client.query.lessons.findMany({
          columns: { contentStatus: true, estimatedMinutes: true, id: true, title: true },
          where: { ...OPENS, id: { in: gone.map(({ lessonId }) => lessonId) } },
        });

  return new Map(
    left.map(({ contentStatus, estimatedMinutes, id, title }) => [
      id,
      { id, isWritten: contentStatus === "completed", minutes: estimatedMinutes, title },
    ]),
  );
}

function toStarted(
  { edition, missed, parts }: Begun,
  left: ReadonlyMap<string, KnownLesson>,
): OutlinedLesson[] {
  return parts.flatMap((part) => {
    const inCourse = edition?.lessons.find(({ id }) => id === part.lessonId);
    const lesson = inCourse ?? left.get(part.lessonId);

    // A test still has to be passed, so whoever waits for it sees that it isn't there yet.
    return lesson && (part.isCheck || !inCourse?.isSetAside)
      ? [
          {
            chapterId: inCourse?.chapterId ?? null,
            id: lesson.id,
            isCheck: part.isCheck,
            isKnown: !part.isCheck && part.isOptional && missed !== null && !missed.has(lesson.id),
            isWritten: part.lessonVersion !== null || lesson.isWritten,
            minutes: lesson.minutes,
            part,
            title: lesson.title,
          },
        ]
      : [];
  });
}

function toFresh(edition: Edition, { mark }: ShownTraining): OutlinedLesson[] {
  return edition.lessons
    .filter((lesson) => !lesson.isSetAside || (mark !== null && lesson.isTest))
    .map(({ chapterId, id, isTest, isWritten, minutes, title }) => ({
      chapterId,
      id,
      isCheck: mark !== null && isTest,
      isKnown: false,
      isWritten,
      minutes,
      part: null,
      title,
    }));
}

async function readParts(
  db: OwnDb,
  given: readonly Given[],
): Promise<(one: Given) => TeamsOwnPart[]> {
  const workIds = given.flatMap(({ work }) => work?.id ?? []);
  const aloneIds = given.flatMap(({ training, work }) => (work ? [] : training.id));

  const parts = await db.query.teamsOwnParts.findMany({
    orderBy: { position: "asc" },
    where: {
      OR: [
        { workId: { in: [...workIds] } },
        { trainingId: { in: [...aloneIds] }, workId: { isNull: true } },
      ],
    },
  });

  const byCourse = Map.groupBy(parts, ({ trainingId, workId }) => workId ?? trainingId);
  return (one) => byCourse.get(getGivenId(one)) ?? [];
}

export async function outlineCourses(
  { client, db, organizationId }: Scope,
  given: readonly Given[],
): Promise<(OutlinedCourse | null)[]> {
  if (given.length === 0) {
    return [];
  }

  const [person, partsOf] = await Promise.all([
    db.query.teamsPeople.findFirst(),
    readParts(db, given),
  ]);

  const startedIn = (one: Given) => partsOf(one)[0]?.language ?? one.work?.language;

  const practiced = given.flatMap((one) =>
    one.work && partsOf(one).some(({ isOptional }) => isOptional) ? [one.work.id] : [],
  );

  const [editions, missedIn] = await Promise.all([
    getEditions(
      {
        asked: given.map((one) => ({
          language: startedIn(one) ?? person?.language ?? null,
          trainingId: one.training.id,
        })),
        organizationId,
      },
      client,
    ),
    findMissed(db, practiced),
  ]);

  const begun = given.map((one, index) => ({
    ...one,
    edition: editions[index] ?? null,
    missed: missedIn.get(one.work?.id ?? "") ?? null,
    parts: partsOf(one),
  }));

  const left = await findLeftLessons(client, begun);

  return begun.map((one) => {
    const { edition, parts, training, work } = one;

    const course = {
      chapters: edition?.chapters ?? [],
      isCatalog: edition?.isCatalog ?? false,
      isReady: edition?.isReady ?? true,
      title: edition?.title ?? training.title,
      training,
      work,
    };

    if (parts.length > 0) {
      return { ...course, language: startedIn(one) ?? "", lessons: toStarted(one, left) };
    }

    const fresh = edition ? toFresh(edition, training) : [];

    if (edition && fresh.some(({ isCheck, isWritten }) => isWritten || !isCheck)) {
      return { ...course, language: edition.language, lessons: fresh };
    }

    // A document to read and sign has no lessons.
    return training.policyHash && !training.cardId
      ? { ...course, language: "", lessons: [] }
      : null;
  });
}

export async function openCourse(scope: Scope, given: Given): Promise<OpenedCourse | null> {
  const [course] = await outlineCourses(scope, [given]);

  if (!course) {
    return null;
  }

  const fresh = course.lessons.filter(({ part }) => !part || part.lessonVersion === null);

  const current =
    fresh.length > 0
      ? await scope.client
          .selectDistinct({ lessonId: tables.steps.lessonId, version: tables.steps.version })
          .from(tables.steps)
          .where(matching.steps({ lessonId: { in: fresh.map(({ id }) => id) }, ...CURRENT_STEPS }))
      : [];

  const versions = new Map(current.map(({ lessonId, version }) => [lessonId, version]));

  return {
    ...course,
    lessons: course.lessons.map(({ isWritten, ...lesson }) => ({
      ...lesson,
      version: lesson.part?.lessonVersion ?? (isWritten ? (versions.get(lesson.id) ?? null) : null),
    })),
  };
}

export type OpenedLesson = OpenedCourse & {
  lesson: GivenLesson & {
    /** What they had begun of screens that are gone. They begin this lesson again as it is now. */
    gone: TeamsOwnPart | null;
  };
  round: number;
};

async function hasScreens(
  { client }: Pick<Scope, "client">,
  { lessonId, version }: { lessonId: string; version: number },
): Promise<boolean> {
  return (
    (await client.$count(tables.steps, matching.steps({ lessonId, staged: false, version }))) > 0
  );
}

/**
 * The screens they began stay until a year after their last visit. Once others took their place and those are
 * deleted, it's the lesson as it is now: begun again, or still done.
 */
async function toPlayable(
  scope: Pick<Scope, "client">,
  { lesson, version }: { lesson: GivenLesson; version?: number | null },
): Promise<OpenedLesson["lesson"]> {
  const { part } = lesson;
  const begun = part?.lessonVersion ?? null;

  if (!part || begun === null || version === undefined || version === begun) {
    return { ...lesson, gone: null };
  }

  const current = (await hasScreens(scope, { lessonId: lesson.id, version: begun }))
    ? null
    : await scope.client.query.steps.findFirst({
        columns: { version: true },
        where: { lessonId: lesson.id, ...CURRENT_STEPS },
      });

  if (!current) {
    return { ...lesson, gone: null };
  }

  return part.doneAt
    ? { ...lesson, gone: null, version: current.version }
    : { ...lesson, gone: part, part: null, version: current.version };
}

/**
 * The only way to a lesson of a company's. The work or the open course is theirs, the training may name that
 * course, and the course holds that lesson. Anything else isn't there. `version` is the one on their screen,
 * null when a page is about to pick it, and left out by what's the same for every version.
 */
export async function openGivenLesson(
  scope: Scope,
  { givenId, lessonId, version }: { givenId: string; lessonId: string; version?: number | null },
): Promise<OpenedLesson | null> {
  const given = await findGiven(scope.db, givenId);
  const opened = given && (await openCourse(scope, given));
  const found = opened?.lessons.find(({ id }) => id === lessonId);

  if (!opened || !found) {
    return null;
  }

  const lesson = await toPlayable(scope, { lesson: found, version });
  return { ...opened, lesson, round: getRound(lesson.part) };
}

/** What a law asks, and a check, is answered whole: nothing is skipped, and only fixed answers count. */
export function isStrict({ lesson, training }: Pick<OpenedLesson, "lesson" | "training">): boolean {
  return lesson.isCheck || training.cardId !== null;
}

export function isLeft({ isKnown, part }: Pick<OutlinedLesson, "isKnown" | "part">): boolean {
  return !part?.doneAt && !isKnown;
}

export function countMinutes(lessons: readonly Pick<GivenLesson, "minutes">[]): number {
  return lessons.reduce((sum, { minutes }) => sum + minutes, 0);
}

export function listLeft({ lessons }: Pick<OutlinedCourse, "lessons">): OutlinedLesson[] {
  return lessons.filter((lesson) => isLeft(lesson));
}
