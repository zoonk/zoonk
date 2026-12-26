import { asc, desc, tables } from "@zoonk/db";
import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { sha256 } from "@zoonk/utils/sha256";
import { type PeopleDb } from "../access/company-db";
import { matching } from "../access/matching";
import { type SystemDb } from "../access/system-db";
import { IN_NO_MONTH } from "../path/_utils/in-a-month";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { isTheirTurn } from "../work/_utils/list-needs";
import { notExcusedOn } from "../work/_utils/not-excused";
import { isClassOnly, listWorkNeeds, readOpenWorks } from "../work/_utils/open-works";
import { type MessageGiven } from "./message-facts";

export type GivenFacts = {
  by: string | null;
  dueOn: Date | null;
  kind: "language" | "meeting" | "news" | "situation" | "task" | "training";
  language: string | null;
  path: string;
  title: string | null;
};

export type DueSoonFacts = { dueOn: Date; titles: string[] };

/** `path`: the course, while they still have it. */
export type NudgeFacts = { from: string; path: string; title: string | null };

/** `path`: the class to record, with these people ticked. */
export type ToTeachFacts = { dueOn: Date; names: string[]; path: string; title: string };

export type StillRightFacts = { path: string; title: string };

export type LeadWeekFacts = { waiting: { dueOn: Date | null; people: number; title: string }[] };

/** `about` is the course. Null once somebody said it's right, or another person keeps it. */
export async function readStillRight({
  db,
  message: { about: trainingId },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<StillRightFacts | null> {
  const { today } = await readToday(db, now);

  const training = await db.query.teamsTrainings.findFirst({
    where: { askKeeperOn: { lte: today }, id: trainingId, keeperId: person.id, state: "ready" },
  });

  return training ? { path: `/courses/${training.id}/still-right`, title: training.title } : null;
}

type Read = Pick<MessageGiven<SystemDb>, "db" | "now" | "tx">;

async function readOpenWork({ db, now, tx }: Read, workId: string) {
  const [open] = await readOpenWorks(db, { now, tx, workIds: [workId] });
  return open ? { needs: listWorkNeeds(open), open } : null;
}

/** Signing has a page of its own, and what only a person teaches has none: Today says what there is. */
function getCoursePath({ needs, open }: NonNullable<Awaited<ReturnType<typeof readOpenWork>>>) {
  if (needs[0] === "signature") {
    return `/finish/${open.work.id}`;
  }

  return isClassOnly(open) ? "" : `/learn/${open.work.id}`;
}

/** Where somebody opens a course they were given. Empty once they don't have it: Today says what they do have. */
export async function findCoursePath(
  read: Read,
  { personId, trainingId }: { personId: string; trainingId: string | null },
): Promise<string> {
  const work = trainingId
    ? await read.db.query.teamsWorks.findFirst({
        columns: { id: true },
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { kind: "training", personId, trainingId },
      })
    : null;

  const found = work && (await readOpenWork(read, work.id));
  return found ? getCoursePath(found) : "";
}

/** Null for what only a person can teach: whoever teaches it hears of it instead (`readToTeach`). */
export async function readGiven({
  db,
  message: { about: assignmentId },
  now,
  person,
  tx,
}: MessageGiven<SystemDb>): Promise<GivenFacts | null> {
  const work = await db.query.teamsWorks.findFirst({
    where: { assignmentId, doneOn: { isNull: true }, personId: person.id },
    with: { assignment: { with: { givenBy: true } }, situation: true, training: true },
  });

  if (!work || work.assignment.givenById === person.id) {
    return null;
  }

  const { assignment, dueOn, kind, situation, situationId, training } = work;
  const course = kind === "training" ? await readOpenWork({ db, now, tx }, work.id) : null;

  if (course && !isTheirTurn(course.needs)) {
    return null;
  }

  const practice =
    kind === "situation" && situationId ? `/practice/${situationId}?work=${work.id}` : "";

  return {
    by: assignment.givenBy?.name ?? null,
    dueOn,
    kind,
    language: assignment.language,
    path: course ? getCoursePath(course) : practice,
    title: training?.title ?? situation?.title ?? assignment.words,
  };
}

/** `about` is the day. What they finished since isn't on it. */
export async function readDueSoon({
  db,
  message: { about },
  now,
  person,
  tx,
}: MessageGiven<SystemDb>): Promise<DueSoonFacts | null> {
  const dueOn = new Date(about);
  const { today } = await readToday(db, now);

  const works = await db.query.teamsWorks.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      AND: [IN_NO_MONTH],
      doneOn: { isNull: true },
      dueOn: { eq: dueOn },
      personId: person.id,
      ...notExcusedOn(today),
    },
    with: { assignment: true, situation: true, training: true },
  });

  const open = await readOpenWorks(db, {
    now,
    tx,
    workIds: works.flatMap(({ id, kind }) => (kind === "training" ? [id] : [])),
  });

  const notTheirs = new Set(
    open.filter((one) => !isTheirTurn(listWorkNeeds(one))).map(({ work }) => work.id),
  );

  const titles = works
    .filter(({ id }) => !notTheirs.has(id))
    .flatMap(
      ({ assignment, situation, training }) =>
        training?.title ?? situation?.title ?? assignment.words ?? [],
    );

  return titles.length > 0 ? { dueOn, titles } : null;
}

const NUDGE = /^(?<from>[^/]+)\/(?<kind>situation|training|words)\/(?<thing>[^/]+)$/u;

/**
 * Two people may write about the same course on the same day. About nothing we know, the words tell two
 * messages apart, and one pressed twice leaves once.
 */
export function toNudgeAbout({
  about,
  fromId,
  words,
}: {
  about?: { id: string; kind: "situation" | "training" };
  fromId: string;
  words: string;
}): string {
  return about ? `${fromId}/${about.kind}/${about.id}` : `${fromId}/words/${sha256(words)}`;
}

export async function readNudge({
  db,
  message: { about },
  now,
  person,
  tx,
}: MessageGiven<SystemDb>): Promise<NudgeFacts | null> {
  const { from, kind, thing } = NUDGE.exec(about)?.groups ?? {};

  if (!from || !thing) {
    return null;
  }

  const sender = await db.query.teamsPeople.findFirst({
    where: { id: from, leftOn: { isNull: true } },
  });

  if (kind === "words") {
    return sender ? { from: sender.name, path: "", title: null } : null;
  }

  const found = await (kind === "training"
    ? db.query.teamsTrainings.findFirst({ where: { id: thing } })
    : db.query.teamsSituations.findFirst({ where: { id: thing } }));

  if (!sender || !found) {
    return null;
  }

  const path =
    kind === "training"
      ? await findCoursePath({ db, now, tx }, { personId: person.id, trainingId: thing })
      : "";

  return { from: sender.name, path, title: found.title };
}

const TO_TEACH = /^(?<trainingId>[^/]+)\/(?<day>.+)$/u;

/** One message a day for each training, to whoever teaches it. */
export function toTeachAbout({ dueOn, trainingId }: { dueOn: Date; trainingId: string }): string {
  return `${trainingId}/${toIsoDay(dueOn)}`;
}

/**
 * What only a person can teach, to whoever leads the people it's for, or runs the company. `db` holds whoever they
 * reach the day it leaves. Null once everybody was taught.
 */
export async function readToTeach({
  db,
  message: { about },
  now,
  person: { id: readerId, role },
}: MessageGiven<PeopleDb>): Promise<ToTeachFacts | null> {
  const { day, trainingId } = TO_TEACH.exec(about)?.groups ?? {};

  if (!day || !trainingId) {
    return null;
  }

  const { today } = await readToday(db, now);
  const dueOn = new Date(day);

  const works = await db.query.teamsWorks.findMany({
    orderBy: (row) => [asc(row.personId), asc(row.id)],
    where: {
      doneOn: { isNull: true },
      dueOn: { eq: dueOn },
      person: { leftOn: { isNull: true }, ...hereOn(today) },
      taughtOn: { isNull: true },
      trainingId,
      // Whoever only leads a team can't record their own.
      ...(role !== "runs" && role !== "owns" && { personId: { ne: readerId } }),
      ...notExcusedOn(today),
    },
    with: { person: { columns: { name: true } }, training: { columns: { title: true } } },
  });

  const [first] = works;

  return first?.training
    ? {
        dueOn,
        names: [...new Map(works.map(({ person, personId }) => [personId, person.name])).values()],
        path: `/required/${trainingId}/taught?by=${day}`,
        title: first.training.title,
      }
    : null;
}

async function listLedPeople(
  db: PeopleDb,
  { now, personId }: { now: Date; personId: string },
): Promise<string[]> {
  const { today } = await readToday(db, now);

  const people = await db.$groups(
    tables.teamsGroupPeople,
    { by: ["personId"] },
    matching.teamsGroupPeople({
      group: { people: { leads: true, personId } },
      person: { leftOn: { isNull: true }, ...hereOn(today) },
      personId: { ne: personId },
    }),
  );

  return people.map((person) => person.personId);
}

/**
 * `about` is the Monday. `db` holds whoever they lead the day it leaves, so nobody who left the team since is
 * in it. Null when everybody in their teams is fine this week.
 */
export async function readLeadWeek({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<PeopleDb>): Promise<LeadWeekFacts | null> {
  const monday = new Date(about);

  const works = await db.query.teamsWorks.findMany({
    orderBy: (row) => [asc(row.dueOn), asc(row.id)],
    where: {
      AND: [IN_NO_MONTH],
      doneOn: { isNull: true },
      dueOn: { lt: new Date(monday.getTime() + MS_PER_WEEK) },
      personId: { in: await listLedPeople(db, { now, personId: person.id }) },
      ...notExcusedOn(monday),
    },
    with: { assignment: true, situation: true, training: true },
  });

  const byTitle = Map.groupBy(
    works,
    ({ assignment, situation, training }) =>
      training?.title ?? situation?.title ?? assignment.words ?? "",
  );

  const waiting = [...byTitle].map(([title, them]) => ({
    dueOn: them[0]?.dueOn ?? null,
    people: new Set(them.map(({ personId }) => personId)).size,
    title,
  }));

  return waiting.length > 0 ? { waiting } : null;
}
