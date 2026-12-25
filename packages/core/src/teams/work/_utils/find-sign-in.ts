import "server-only";
import { type TeamsOwnPart, type TeamsWork, desc, jsonAt } from "@zoonk/db";
import { type SystemDb } from "../../access/system-db";
import { signatureSchema } from "../work-facts";

/**
 * How they had logged in when they did the last thing of it themselves: a lesson, a practice, a signature on a
 * screen. Whoever or whatever finishes it later isn't them. Null when that isn't known.
 */
export async function findSignIn(
  db: SystemDb,
  {
    parts,
    work,
  }: {
    parts: readonly Pick<TeamsOwnPart, "doneAt" | "signedInWith">[];
    work: Pick<TeamsWork, "id" | "practicedOn" | "signature">;
  },
): Promise<string | null> {
  const signed = signatureSchema.safeParse(work.signature).data?.policy;

  const practiced = work.practicedOn
    ? await db.query.practiceRuns.findFirst({
        columns: { endedAt: true, signedInWith: true },
        orderBy: (row) => [desc(row.endedAt), desc(row.id)],
        where: {
          RAW: (row) => jsonAt(row.result, ["counts"]).eq(true),
          endedAt: { isNotNull: true },
          workId: work.id,
        },
      })
    : undefined;

  const [last] = [
    ...parts.map(({ doneAt, signedInWith }) => ({ at: doneAt, signedInWith })),
    { at: practiced?.endedAt, signedInWith: practiced?.signedInWith },
    { at: signed && new Date(signed.at), signedInWith: signed?.signedInWith },
  ]
    .filter(({ at }) => at)
    .toSorted((a, b) => Number(b.at) - Number(a.at));

  return last?.signedInWith ?? null;
}
