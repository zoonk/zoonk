import "server-only";
import { type SystemDb } from "../access/system-db";
import { type MessageGiven } from "./message-facts";

export type ShownFacts = { from: string; path: string };
export type ShownAnswerFacts = { from: string | null; path: string; words: string };

/** Null once they took it back, its days passed or it was already answered. Never how it went. */
export async function readShown({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<ShownFacts | null> {
  const shown = await db.query.teamsShownPractices.findFirst({
    where: { answeredAt: { isNull: true }, id: about, toId: person.id, until: { gt: now } },
    with: { person: { columns: { id: true, name: true } } },
  });

  return shown ? { from: shown.person.name, path: `/practice/to-me/${shown.id}` } : null;
}

export async function readShownAnswer({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<ShownAnswerFacts | null> {
  const shown = await db.query.teamsShownPractices.findFirst({
    where: { answerSeenAt: { isNull: true }, id: about, personId: person.id, until: { gt: now } },
    with: { to: { columns: { name: true } } },
  });

  return shown?.answer
    ? { from: shown.to.name, path: `/practice/shown/${shown.id}`, words: shown.answer }
    : null;
}
