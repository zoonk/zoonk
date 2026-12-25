import { asc, db } from "@zoonk/db";

export function listOwed(userId: string) {
  return db.query.followUps.findMany({
    columns: { input: true, key: true, kind: true },
    orderBy: (row) => [asc(row.kind), asc(row.key)],
    where: { userId },
  });
}
