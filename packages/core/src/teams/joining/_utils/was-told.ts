import "server-only";
import { db } from "@zoonk/db";
import { systemDb } from "../../access/system-db";

/** Whether whoever runs the company heard of somebody who asked to join, and not only that we mean to tell them. */
export async function wasTold({
  askedAt,
  organizationId,
}: {
  askedAt: Date;
  organizationId: string;
}): Promise<boolean> {
  const told = await systemDb(db, organizationId).query.teamsMessages.findFirst({
    columns: { id: true },
    where: { kind: "asked", person: { role: { in: ["runs", "owns"] } }, sentAt: { gte: askedAt } },
  });

  return told !== undefined;
}
