import "server-only";
import { createHash } from "node:crypto";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type PeopleDb } from "../access/company-db";
import { type SystemDb } from "../access/system-db";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { notExcusedOn } from "../work/_utils/not-excused";
import { type MessageGiven } from "./message-facts";

const WEEK_DAYS = 7;

/** A thing as an email names it. */
export type GivenFacts = {
  by: string | null;
  dueOn: Date | null;
  kind: "language" | "meeting" | "news" | "situation" | "task" | "training";
  /** The language to learn. */
  language: string | null;
  path: string;
  title: string | null;
};

export type DueSoonFacts = { dueOn: Date; titles: string[] };

export type NudgeFacts = {
  from: string;
  /** What it's about. Null when only the words say it. */
  title: string | null;
};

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

  const training = await db.teamsTraining.findFirst({
    where: { askKeeperOn: { lte: today }, id: trainingId, keeperId: person.id, state: "ready" },
  });

  return training && { path: `/courses/${training.id}/still-right`, title: training.title };
}

/** Null once they did it, it stopped, or it was theirs to give. */
export async function readGiven({
  db,
  message: { about: assignmentId },
  person,
}: MessageGiven<SystemDb>): Promise<GivenFacts | null> {
  const work = await db.teamsWork.findFirst({
    include: { assignment: { include: { givenBy: true } }, situation: true, training: true },
    where: { assignmentId, doneOn: null, personId: person.id },
  });

  if (!work || work.assignment.givenById === person.id) {
    return null;
  }

  const { assignment, dueOn, id, kind, situation, training } = work;

  return {
    by: assignment.givenBy?.name ?? null,
    dueOn,
    kind,
    language: assignment.language,
    path: kind === "training" ? `/learn/${id}` : "",
    title: training?.title ?? situation?.title ?? assignment.words,
  };
}

/** `about` is the day. What they finished since isn't on it. */
export async function readDueSoon({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<DueSoonFacts | null> {
  const dueOn = new Date(about);
  const { today } = await readToday(db, now);

  const works = await db.teamsWork.findMany({
    include: { assignment: true, situation: true, training: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: {
      assignment: { pathId: null },
      doneOn: null,
      dueOn,
      personId: person.id,
      ...notExcusedOn(today),
    },
  });

  const titles = works.flatMap(
    ({ assignment, situation, training }) =>
      training?.title ?? situation?.title ?? assignment.words ?? [],
  );

  return titles.length > 0 ? { dueOn, titles } : null;
}

const NUDGE = /^(?<from>[^/]+)\/(?<kind>situation|training|words)\/(?<thing>[^/]+)$/u;

/**
 * Who writes and about what, in one id: two people may write about the same course on the same day. About nothing
 * we know, the words tell two messages apart, and one pressed twice leaves once.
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
  return about
    ? `${fromId}/${about.kind}/${about.id}`
    : `${fromId}/words/${createHash("sha256").update(words).digest("hex")}`;
}

export async function readNudge({
  db,
  message: { about },
}: MessageGiven<SystemDb>): Promise<NudgeFacts | null> {
  const { from, kind, thing } = NUDGE.exec(about)?.groups ?? {};

  const sender = await db.teamsPerson.findFirst({ where: { id: from, leftOn: null } });

  if (kind === "words") {
    return sender && { from: sender.name, title: null };
  }

  const found = await (kind === "training"
    ? db.teamsTraining.findFirst({ where: { id: thing } })
    : db.teamsSituation.findFirst({ where: { id: thing } }));

  return sender && found ? { from: sender.name, title: found.title } : null;
}

async function listLedPeople(
  db: PeopleDb,
  { now, personId }: { now: Date; personId: string },
): Promise<string[]> {
  const { today } = await readToday(db, now);

  const people = await db.teamsGroupPerson.findMany({
    distinct: ["personId"],
    select: { personId: true },
    where: {
      group: { people: { some: { leads: true, personId } } },
      person: { leftOn: null, ...hereOn(today) },
      personId: { not: personId },
    },
  });

  return people.map((person) => person.personId);
}

/**
 * `about` is the Monday. `db` holds whoever they lead the day it leaves, so nobody who left the team since is in
 * it. Null when everybody in their teams is fine this week, so nobody hears of it.
 */
export async function readLeadWeek({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<PeopleDb>): Promise<LeadWeekFacts | null> {
  const monday = new Date(about);

  const works = await db.teamsWork.findMany({
    include: { assignment: true, situation: true, training: true },
    orderBy: [{ dueOn: "asc" }, { id: "asc" }],
    where: {
      // A first month says its own, on each day.
      assignment: { pathId: null },
      doneOn: null,
      dueOn: { lt: new Date(monday.getTime() + WEEK_DAYS * MS_PER_DAY) },
      personId: { in: await listLedPeople(db, { now, personId: person.id }) },
      ...notExcusedOn(monday),
    },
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
