import "server-only";
import { type PeopleDb } from "../access/company-db";
import { type SystemDb } from "../access/system-db";
import { type MessageGiven } from "./message-facts";

export type ShownFacts = { from: string; path: string };
export type ShownAnswerFacts = { from: string | null; path: string; words: string };

/** Null once they took it back, its days passed or it was already answered. Never how it went. */
export async function readShown({
  db,
  message: { about },
  now,
}: MessageGiven<PeopleDb>): Promise<ShownFacts | null> {
  const shown = await db.teamsShownPractice.findFirst({
    include: { person: { select: { id: true, name: true } } },
    where: { answeredAt: null, id: about, until: { gt: now } },
  });

  return shown && { from: shown.person.name, path: `/practice/to-me/${shown.id}` };
}

/** Null once they read it, or took the practice back. */
export async function readShownAnswer({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<ShownAnswerFacts | null> {
  const shown = await db.teamsShownPractice.findFirst({
    include: { to: { select: { name: true } } },
    where: { answerSeenAt: null, id: about, personId: person.id, until: { gt: now } },
  });

  return shown?.answer
    ? { from: shown.to.name, path: `/practice/shown/${shown.id}`, words: shown.answer }
    : null;
}
