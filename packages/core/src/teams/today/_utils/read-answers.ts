import "server-only";
import { asc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnDb } from "../../access/own-db";
import { shownPersonSchema } from "../../people/person-look-contract";

export const answerSchema = z.object({
  /** Their own words, which the answer is to. Null for a practice they showed, which its page has. */
  asked: z.string().nullable(),
  from: shownPersonSchema.nullable(),
  id: uuidSchema(),
  kind: z.enum(["note", "practice"]),
  words: z.string(),
});

/** What somebody said back, until they read it. */
export async function readAnswersWaiting(
  database: OwnDb,
): Promise<z.output<typeof answerSchema>[]> {
  const [notes, shown] = await Promise.all([
    database.query.teamsNotes.findMany({
      orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
      where: { answerSeenAt: { isNull: true }, answeredAt: { isNotNull: true } },
    }),
    database.query.teamsShownPractices.findMany({
      orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
      where: { answerSeenAt: { isNull: true }, answeredAt: { isNotNull: true } },
    }),
  ]);

  const ids = [...notes, ...shown].flatMap(({ toId }) => toId ?? []);

  const [names, lookOf] = await Promise.all([
    database.names.findMany({ where: { id: { in: ids } } }),
    database.findLooks(ids),
  ]);

  const toAnswer = ({
    answer,
    id,
    toId,
  }: {
    answer: string | null;
    id: string;
    toId: string | null;
  }) => {
    const person = names.find((one) => one.id === toId);

    return {
      from: person ? { id: person.id, look: lookOf(person.id), name: person.name } : null,
      id,
      words: answer ?? "",
    };
  };

  return [
    ...notes.map((note) => ({ ...toAnswer(note), asked: note.words, kind: "note" as const })),
    ...shown.map((practice) => ({ ...toAnswer(practice), asked: null, kind: "practice" as const })),
  ];
}
