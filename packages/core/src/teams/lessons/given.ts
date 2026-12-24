import "server-only";
import { type TeamsOwnPart, type TransactionClient } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type OwnDb } from "../access/own-db";
import { type Edition, getEditions } from "../trainings/get-edition";
import { getRound } from "./_utils/own-part";

type Row<Table extends "teamsTraining" | "teamsWork"> = NonNullable<
  Awaited<ReturnType<OwnDb[Table]["findFirst"]>>
>;

export type ShownTraining = Row<"teamsTraining">;
export type ShownWork = Row<"teamsWork">;

/** A course somebody takes: given, or one of the company's open ones they picked, with no work. */
export type Given = { training: ShownTraining; work: ShownWork | null };

/** The one id of theirs a course has: the work they take it in, or the open training they picked. */
export function getGivenId({ training, work }: Given): string {
  return work?.id ?? training.id;
}

/**
 * `givenId` is a work's id or a training's. An open course somebody also gave them is that work: they take it
 * once. A work of another kind, or a course that's neither theirs nor open, isn't there.
 */
export async function findGiven(db: OwnDb, givenId: string): Promise<Given | null> {
  const work = await db.teamsWork.findFirst({ where: { id: givenId } });

  if (work && (work.kind !== "training" || !work.trainingId)) {
    return null;
  }

  const trainingId = work?.trainingId ?? givenId;

  const [training, open] = await Promise.all([
    db.teamsTraining.findFirst({ where: { id: trainingId } }),
    work ?? db.teamsWork.findFirst({ where: { doneOn: null, kind: "training", trainingId } }),
  ]);

  if (!training) {
    return null;
  }

  return open || (training.isOpen && training.state === "ready") ? { training, work: open } : null;
}

type OutlinedLesson = {
  id: string;
  /** The last one of a course with a mark. */
  isCheck: boolean;
  /** Whether anybody has written it. */
  isWritten: boolean;
  /** The same for everybody. */
  minutes: number;
  /** Where they are in it. Null before they start the course. */
  part: TeamsOwnPart | null;
  title: string;
};

export type GivenLesson = Omit<OutlinedLesson, "isWritten"> & {
  /** The one they started, or the current one. Null while nobody has written it. */
  version: number | null;
};

/** What a course holds for somebody, without its lessons' versions, which only opening it needs. */
export type OutlinedCourse = Given & {
  language: string;
  /** What they take, in order: the lessons they started with, or the course's as it is now. */
  lessons: OutlinedLesson[];
};

export type OpenedCourse = Omit<OutlinedCourse, "lessons"> & { lessons: GivenLesson[] };

type Scope = { client: TransactionClient; db: OwnDb; organizationId: string };
type KnownLesson = Pick<OutlinedLesson, "id" | "minutes" | "title">;
type Begun = Given & { edition: Edition | null; parts: readonly TeamsOwnPart[] };

/** A lesson that left the course since is still theirs to finish. */
async function findLeftLessons(
  client: TransactionClient,
  begun: readonly Begun[],
): Promise<Map<string, KnownLesson>> {
  const gone = begun.flatMap(({ edition, parts }) => {
    const inCourse = new Set(edition?.lessons.map(({ id }) => id));
    return parts.map(({ lessonId }) => lessonId).filter((id) => !inCourse.has(id));
  });

  const left =
    gone.length === 0
      ? []
      : await client.lesson.findMany({
          select: { estimatedMinutes: true, id: true, title: true },
          where: { id: { in: [...new Set(gone)] } },
        });

  return new Map(
    left.map(({ estimatedMinutes, id, title }) => [id, { id, minutes: estimatedMinutes, title }]),
  );
}

function toStarted(
  { edition, parts }: Begun,
  left: ReadonlyMap<string, KnownLesson>,
): OutlinedLesson[] {
  return parts.flatMap((part) => {
    const lesson =
      edition?.lessons.find(({ id }) => id === part.lessonId) ?? left.get(part.lessonId);

    return lesson
      ? [
          {
            id: lesson.id,
            isCheck: part.isCheck,
            isWritten: true,
            minutes: lesson.minutes,
            part,
            title: lesson.title,
          },
        ]
      : [];
  });
}

/** Two chapters may hold the same lesson, and nobody takes it twice. */
function listOnce(edition: Edition) {
  return [...new Map(edition.lessons.map((lesson) => [lesson.id, lesson])).values()];
}

function toFresh(edition: Edition, { mark }: ShownTraining): OutlinedLesson[] {
  return listOnce(edition).map(({ id, isWritten, minutes, title }, index, lessons) => ({
    id,
    isCheck: mark !== null && index === lessons.length - 1,
    isWritten,
    minutes,
    part: null,
    title,
  }));
}

/** Where they are in each course, by the work they take it in or, for one nobody gave them, its training. */
async function readParts(
  db: OwnDb,
  given: readonly Given[],
): Promise<(one: Given) => TeamsOwnPart[]> {
  const workIds = given.flatMap(({ work }) => work?.id ?? []);
  const aloneIds = given.flatMap(({ training, work }) => (work ? [] : training.id));

  const parts = await db.teamsOwnPart.findMany({
    orderBy: [{ position: "asc" }],
    where: { OR: [{ workId: { in: workIds } }, { trainingId: { in: aloneIds }, workId: null }] },
  });

  const byCourse = Map.groupBy(parts, ({ trainingId, workId }) => workId ?? trainingId);
  return (one) => byCourse.get(getGivenId(one)) ?? [];
}

/**
 * What each course holds for this person, read together however many there are: one for each asked, in that
 * order. Null when it names a course nobody may give, or none is ready.
 */
export async function outlineCourses(
  { client, db, organizationId }: Scope,
  given: readonly Given[],
): Promise<(OutlinedCourse | null)[]> {
  if (given.length === 0) {
    return [];
  }

  const [person, partsOf] = await Promise.all([db.teamsPerson.findFirst(), readParts(db, given)]);

  const startedIn = (one: Given) => partsOf(one)[0]?.language ?? one.work?.language;

  const editions = await getEditions(
    {
      asked: given.map((one) => ({
        language: startedIn(one) ?? person?.language ?? null,
        trainingId: one.training.id,
      })),
      organizationId,
    },
    client,
  );

  const begun = given.map((one, index) => ({
    ...one,
    edition: editions[index] ?? null,
    parts: partsOf(one),
  }));

  const left = await findLeftLessons(client, begun);

  return begun.map((one) => {
    const { edition, parts, training, work } = one;

    if (parts.length > 0) {
      const lessons = toStarted(one, left);
      return { language: startedIn(one) ?? "", lessons, training, work };
    }

    return (
      edition && { language: edition.language, lessons: toFresh(edition, training), training, work }
    );
  });
}

/** What a course holds for this person, ready to be taken. Null when they couldn't open it. */
export async function openCourse(scope: Scope, given: Given): Promise<OpenedCourse | null> {
  const [course] = await outlineCourses(scope, [given]);

  if (!course) {
    return null;
  }

  const fresh = course.lessons.filter(({ part }) => !part);

  const current =
    fresh.length > 0
      ? await scope.client.step.findMany({
          distinct: ["lessonId"],
          select: { lessonId: true, version: true },
          where: { lessonId: { in: fresh.map(({ id }) => id) }, ...CURRENT_STEPS },
        })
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
  lesson: GivenLesson;
  /** Which go at a check this is. A lesson has one. */
  round: number;
};

/**
 * The only way to a lesson of a company's. The work or the open course is theirs, the training may name that
 * course, and the course holds that lesson. Anything else isn't there. Pages read with the ordinary client, and
 * a change with its own transaction.
 */
export async function openGivenLesson(
  scope: Scope,
  { givenId, lessonId }: { givenId: string; lessonId: string },
): Promise<OpenedLesson | null> {
  const given = await findGiven(scope.db, givenId);
  const opened = given && (await openCourse(scope, given));
  const lesson = opened?.lessons.find(({ id }) => id === lessonId);

  return opened && lesson ? { ...opened, lesson, round: getRound(lesson.part) } : null;
}

/** What a law asks, and a check, is answered whole: nothing is skipped, and only fixed answers count. */
export function isStrict({ lesson, training }: Pick<OpenedLesson, "lesson" | "training">): boolean {
  return lesson.isCheck || training.cardId !== null;
}

/** What a course takes, the same for everybody. */
export function countMinutes(lessons: readonly Pick<GivenLesson, "minutes">[]): number {
  return lessons.reduce((sum, { minutes }) => sum + minutes, 0);
}

/** What's left of a course they were given. */
export function listLeft({ lessons }: Pick<OutlinedCourse, "lessons">): OutlinedLesson[] {
  return lessons.filter(({ part }) => !part?.doneAt);
}
