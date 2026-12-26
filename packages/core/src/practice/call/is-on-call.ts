import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { runOwn } from "../_utils/run-own";
import { readCallPerson } from "./open-call";

export const onCallInput = z.strictObject({
  company: z.string().min(1),
  connectionId: uuidSchema(),
  runId: uuidSchema(),
});

/** Ringing counts. It only reads. */
export async function isOnCall({
  company,
  connectionId,
  runId,
}: z.output<typeof onCallInput>): Promise<boolean> {
  const person = await runOwn({ capability: readCallPerson, company, sent: { runId } });

  if (person.status !== "ready") {
    return false;
  }

  const { userId } = person.data;

  const connection = await db.query.liveCallConnections.findFirst({
    columns: { id: true },
    where: { conversationId: runId, id: connectionId, state: { ne: "ended" }, userId },
  });

  return connection !== undefined;
}
