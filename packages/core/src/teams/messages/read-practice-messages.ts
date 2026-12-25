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
    with: { person: { columns: { id: true, name: true } } },
    where: { answeredAt: { isNull: true }, id: about, toId: person.id, until: { gt: now } },
  });

  return shown && { from: shown.person.name, path: `/practice/to-me/${shown.id}` };
}

export async function readShownAnswer({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<ShownAnswerFacts | null> {
  const shown = await db.query.teamsShownPractices.findFirst({
    with: { to: { columns: { name: true } } },
    where: { answerSeenAt: { isNull: true }, id: about, personId: person.id, until: { gt: now } },
  });

  return shown?.answer
    ? { from: shown.to.name, path: `/practice/shown/${shown.id}`, words: shown.answer }
    : null;
}
