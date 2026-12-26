import "server-only";
import { type PeopleDb } from "../../access/company-db";
import { readWhatsLeft } from "../../required/_utils/read-whats-left";

/** Whoever took a training and has only a signature left, theirs on a screen or on the company's sheet. */
export async function readSignatures(
  db: PeopleDb,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<{ count: number; trainings: { id: string; title: string }[] }> {
  const left = await readWhatsLeft(db, { now, organizationId, trainings: {} });

  const ids = [...left].flatMap(([id, what]) =>
    what === "sheet" || what === "signature" ? [id] : [],
  );

  const works = await db.query.teamsWorks.findMany({
    columns: { id: true },
    // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
    orderBy: { training: { title: "asc" }, id: "asc" },
    where: { id: { in: ids }, person: { leftOn: { isNull: true } } },
    with: { training: { columns: { id: true, title: true } } },
  });

  const trainings = new Map(
    works.flatMap(({ training }) => (training ? [[training.id, training] as const] : [])),
  );

  return { count: works.length, trainings: [...trainings.values()] };
}
