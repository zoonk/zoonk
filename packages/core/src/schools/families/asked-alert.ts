import "server-only";
import { type Guardian } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { toJson } from "../work/to-json";

type Asker = Pick<Guardian, "asked" | "id">;

const askedSchema = z.looseObject({
  /** Sealed, since it's about a child's health. */
  alert: z.object({ id: z.string(), words: z.string() }).nullable().default(null),
});

const readAsked = ({ asked }: Pick<Guardian, "asked">) => askedSchema.parse(asked ?? {});

/** What this adult said is wrong or missing in what everyone knows about their child. */
export function readAskedAlert(guardian: Pick<Guardian, "asked">) {
  return readAsked(guardian).alert;
}

/** It shares `Guardian.asked` with what a family asks about its adults, so the rest stays as it is. */
export async function saveAskedAlert({
  alert,
  db,
  guardian,
}: {
  alert: { id: string; words: string } | null;
  db: SchoolsDb;
  guardian: Asker;
}): Promise<void> {
  await db.guardian.update({
    data: { asked: toJson({ ...readAsked(guardian), alert }) },
    where: { id: guardian.id },
  });
}
