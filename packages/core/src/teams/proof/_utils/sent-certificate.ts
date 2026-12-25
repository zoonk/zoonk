import { type Filter, type TeamsImport, jsonAt, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { matching } from "../../access/matching";
import { type Groups, type Reads } from "../../access/open-door";

const MAX_TEXT = 200;
const textSchema = z.string().trim().min(1).max(MAX_TEXT);

export const saidSchema = z.strictObject({
  doneOn: z.iso.date(),
  givenBy: textSchema.nullable(),
  title: textSchema,
  validUntil: z.iso.date().nullable(),
});

/** In the column that also holds a list. It counts for nothing until somebody says yes. */
export const sentSchema = z.object({
  file: z.string(),
  kind: z.literal("certificate"),
  personId: uuidSchema(),
  said: saidSchema,
});

export type Sent = z.output<typeof sentSchema>;

/** A list of past training can wait beside them, thousands of rows long, so its `kind` is asked of the database. */
const WAITING_CERTIFICATE = {
  RAW: (row) => jsonAt(row.rows, ["kind"]).eq("certificate"),
  appliedAt: { isNull: true },
  kind: "proofs",
  undoneAt: { isNull: true },
} satisfies Filter<"teamsImports">;

/** Sent, and nobody said yes or no. A door's read takes no SQL, so which ones they are comes first. */
export async function listWaitingCertificates(
  db: Groups<"teamsImports"> & Reads<"teamsImports">,
  only: Filter<"teamsImports"> = {},
): Promise<TeamsImport[]> {
  const waiting = await db.$groups(
    tables.teamsImports,
    { by: ["id"] },
    matching.teamsImports({ ...WAITING_CERTIFICATE, ...only }),
  );

  return waiting.length === 0
    ? []
    : db.query.teamsImports.findMany({
        orderBy: { createdAt: "asc" },
        where: { id: { in: waiting.map(({ id }) => id) } },
      });
}
