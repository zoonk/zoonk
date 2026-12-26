import "server-only";
import { foundRow } from "@zoonk/db";
import { type ReadsOf } from "../access/in-schools";

/** What was given to a class, with the class and its year. */
export async function readAssignment(db: ReadsOf<"assignments">, id: string) {
  return foundRow(
    await db.query.assignments.findFirst({
      where: { id },
      with: { classSubject: { with: { schoolClass: { with: { year: true } } } } },
    }),
  );
}
