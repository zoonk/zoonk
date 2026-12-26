import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";

const daySchema = z.iso.date();

const lineSchema = z.object({
  doneOn: daySchema.nullable(),
  email: z.string().nullable(),
  isTaken: z.boolean(),
  name: z.string(),
  number: z.string().nullable(),
  teacher: z.string().nullable(),
  training: z.string().nullable(),
  unclear: z.string().nullable(),
  validUntil: daySchema.nullable(),
});

/** Told apart from a certificate somebody sent, which is in the same column. */
export const pastListSchema = z.object({
  /** Somebody keeps it for when its people are there. */
  isKept: z.boolean().default(false),
  /** Some of its pages are pictures, which nobody was read from. */
  isPart: z.boolean().default(false),
  kind: z.literal("list"),
  lines: z.array(lineSchema),
  unread: z.array(z.string()),
});

export async function findPastList(db: PeopleDb, listId: string) {
  const list = await db.query.teamsImports.findFirst({ where: { id: listId, kind: "proofs" } });
  const read = pastListSchema.safeParse(list?.rows);
  return list && read.success ? { ...read.data, list } : null;
}

export async function readListedPeople(db: PeopleDb) {
  return db.query.teamsPeople.findMany({
    columns: { email: true, id: true, name: true, number: true },
    where: { approvedAt: { isNotNull: true }, leftOn: { isNull: true } },
  });
}
