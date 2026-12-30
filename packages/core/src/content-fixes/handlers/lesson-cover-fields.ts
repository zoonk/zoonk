import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type Json } from "../_utils/resolved-change";

export const COVER_FIELDS = ["coverLine", "iconId", "setTitle"] as const;

export const COVER_RULES =
  "The cover is coverLine (the one line learners read before opening it), iconId (its picture, a drawn LessonIcon) and setTitle (the name of a stage that starts with it). A new title or description without a coverLine has the whole cover written again, and so does coverLine: null. iconId: null shows its drawing's picture, and setTitle: null its chapter's title. A lesson that isn't written yet takes these too.";

const FIELD_NAMES: ReadonlySet<string> = new Set(COVER_FIELDS);

export function isCoverField(field: string): boolean {
  return FIELD_NAMES.has(field);
}

/** A cover was written from the title and description its lesson had. */
export function owesCover(fields: readonly { after: Json; field: string }[]): boolean {
  const line = fields.find(({ field }) => field === "coverLine");

  return line
    ? line.after === null
    : fields.some(({ field }) => field === "title" || field === "description");
}

export async function coverIconProblem(
  db: TransactionClient,
  { iconId }: Record<string, Json>,
): Promise<string | null> {
  if (iconId === undefined || iconId === null) {
    return null;
  }

  const id = uuidSchema().safeParse(iconId);

  const icon =
    id.success &&
    (await db.query.lessonIcons.findFirst({
      columns: { id: true },
      where: { id: id.data, status: "completed" },
    }));

  return icon ? null : "iconId must be the id of a LessonIcon that's drawn.";
}
