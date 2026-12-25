import { db, foundRow } from "@zoonk/db";

export function findDetails(goalId: string | undefined) {
  return db.query.goals
    .findFirst({ columns: { details: true }, where: { id: foundRow(goalId) } })
    .then(foundRow)
    .then((goal) => goal.details);
}
