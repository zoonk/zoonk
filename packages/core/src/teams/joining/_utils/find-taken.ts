import "server-only";
import { type SystemDb } from "../../access/system-db";

type Ids = { email?: string | null; number?: string | null };

/** Somebody may have come to have an email or a number of a list since, and it's theirs now. */
export async function findTaken(db: SystemDb, people: readonly Ids[]) {
  const emails = people.flatMap(({ email }) => (email ? [email] : []));
  const numbers = people.flatMap(({ number }) => (number ? [number] : []));

  const others = await db.query.teamsPeople.findMany({
    columns: { email: true, id: true, number: true },
    where: {
      OR: [{ email: { in: [...emails] } }, { number: { in: [...numbers] } }],
      leftOn: { isNull: true },
    },
  });

  return (key: "email" | "number", value: string | null | undefined, id?: string) =>
    Boolean(value) && others.some((other) => other[key] === value && other.id !== id);
}
