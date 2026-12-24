import "server-only";
import { type TeamsOwnPart, type TransactionClient } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type OwnDb } from "../access/own-db";
import { type Edition, getEdition } from "../trainings/get-edition";
import { getRound } from "./_utils/own-part";
import { readMissed } from "./_utils/read-missed";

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

export type GivenLesson = {
  id: string;
  /** The last one of a course with a mark. */
  isCheck: boolean;
  /** Their practice showed they know it, so it's only there to open. */
  isKnown: boolean;
  /** The same for everybody. */
  minutes: number;
  /** Where they are in it. Null before they start the course. */
  part: TeamsOwnPart | null;
  title: string;
  /** The one they started, or the current one. Null while nobody has written it. */
  version: number | null;
};

export type OpenedCourse = Given & {
  language: string;
  /** What they take, in order: the lessons they started with, or the course's as it is now. */
  lessons: GivenLesson[];
};

/** A lesson that left the course since is still theirs to finish. */
async function toStarted(
  client: TransactionClient,
  {
    edition,
    missed,
    parts,
  }: {
    edition: Edition | null;
    /** What their last practice says they missed. Null while nothing says it. */
    missed: ReadonlySet<string> | null;
    parts: readonly TeamsOwnPart[];
  },
): Promise<GivenLesson[]> {
  const current = edition?.lessons ?? [];
  const inCourse = new Set(current.map(({ id }) => id));
  const gone = parts.map(({ lessonId }) => lessonId).filter((id) => !inCourse.has(id));

  const left =
    gone.length === 0
      ? []
      : await client.lesson.findMany({
          select: { estimatedMinutes: true, id: true, title: true },
          where: { id: { in: gone } },
        });

  const lessons = [
    ...current,
    ...left.map(({ estimatedMinutes, id, title }) => ({ id, minutes: estimatedMinutes, title })),
  ];

  return parts.flatMap((part) => {
    const lesson = lessons.find(({ id }) => id === part.lessonId);

    return lesson
      ? [
          {
            id: lesson.id,
            isCheck: part.isCheck,
            isKnown: !part.isCheck && part.isOptional && missed !== null && !missed.has(lesson.id),
            minutes: lesson.minutes,
            part,
            title: lesson.title,
            version: part.lessonVersion,
          },
        ]
      : [];
  });
}

/** Two chapters may hold the same lesson, and nobody takes it twice. */
function listOnce(edition: Edition) {
  return [...new Map(edition.lessons.map((lesson) => [lesson.id, lesson])).values()];
}

async function toFresh(
  client: TransactionClient,
  { edition, training }: { edition: Edition; training: ShownTraining },
): Promise<GivenLesson[]> {
  const lessons = listOnce(edition);

  const current = await client.step.findMany({
    distinct: ["lessonId"],
    select: { lessonId: true, version: true },
    where: { lessonId: { in: lessons.map(({ id }) => id) }, ...CURRENT_STEPS },
  });

  const versions = new Map(current.map(({ lessonId, version }) => [lessonId, version]));

  // One a company sent with its own questions at the end is a test by its place alone.
  const test = lessons.find(({ isTest }) => isTest) ?? lessons.at(-1);

  return lessons.map(({ id, isWritten, minutes, title }) => ({
    id,
    isCheck: training.mark !== null && id === test?.id,
    isKnown: false,
    minutes,
    part: null,
    title,
    version: isWritten ? (versions.get(id) ?? null) : null,
  }));
}

/** What a course holds for this person. Null when it names a course nobody may give, or none is ready. */
export async function openCourse(
  { client, db, organizationId }: { client: TransactionClient; db: OwnDb; organizationId: string },
  given: Given,
): Promise<OpenedCourse | null> {
  const { training, work } = given;
  const trainingId = training.id;

  const [person, parts] = await Promise.all([
    db.teamsPerson.findFirst(),
    db.teamsOwnPart.findMany({
      orderBy: [{ position: "asc" }],
      where: work ? { workId: work.id } : { trainingId, workId: null },
    }),
  ]);

  const started = parts[0]?.language ?? work?.language;
  const language = started ?? person?.language ?? null;
  const edition = await getEdition({ language, organizationId, trainingId }, client);

  if (parts.length > 0) {
    const missed = work ? await readMissed(db, work.id) : null;
    const lessons = await toStarted(client, { edition, missed, parts });
    return { ...given, language: started ?? "", lessons };
  }

  if (!edition) {
    // A document to read and sign has no lessons.
    return training.policyHash && !training.cardId ? { ...given, language: "", lessons: [] } : null;
  }

  return {
    ...given,
    language: edition.language,
    lessons: await toFresh(client, { edition, training }),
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
  scope: Parameters<typeof openCourse>[0],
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

/** What's left of a course for them. One a practice showed they know is theirs to open and isn't left. */
export function isLeft({ isKnown, part }: Pick<GivenLesson, "isKnown" | "part">): boolean {
  return !part?.doneAt && !isKnown;
}

/** What a course takes, the same for everybody. */
export function countMinutes(lessons: readonly Pick<GivenLesson, "minutes">[]): number {
  return lessons.reduce((sum, { minutes }) => sum + minutes, 0);
}
