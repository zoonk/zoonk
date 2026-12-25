import { db } from "@zoonk/db";

export function ownersOf(organizationId: string) {
  return db.query.members.findMany({
    columns: { role: true, userId: true },
    where: { organizationId },
  });
}
