import { eq, foundRow, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { lockRecords, readHeld } from "../data/hold-records";
import { holdYears } from "../years/saved-year";
import { readHeldLines } from "./forget-list";
import { WHOLE_SCHOOL_MS, count, importId, madeSchema, target } from "./import-capabilities";
import { openContent } from "./import-content";
import { UNDO_DAYS } from "./see-import";
import { undoList } from "./undo-list";

/** Takes the last list back, for as long as it can be. */
export const undoImport = defineSchoolChange({
  alsoChanges: ["classes", "contacts", "custody", "roles", "settings"],
  area: "people",
  input: importId,
  name: "undoImport",
  needsSecondStepIn: ({ keepsRecords }) => keepsRecords,
  output: z.object({ kept: count, removed: count }),
  run: async ({ db, may, now, school }, { importId: id }) => {
    // Before the list, which forgetting a student takes after it too.
    await lockRecords(db, school.id);

    const [row] = (
      await db.execute<{ content: string; made: unknown; savedAt: Date }>(sql`
      SELECT content, made, saved_at AS "savedAt" FROM school_imports
      WHERE id = ${id}::uuid AND state = 'saved' FOR UPDATE`)
    ).rows;

    if (!row || now.getTime() > row.savedAt.getTime() + UNDO_DAYS * MS_PER_DAY) {
      return refuse("tooLate");
    }

    const { everyone, ids } = await readHeld(db, { now, schoolId: school.id });

    // Whoever it brought goes with their family and their class, so one it names stops all of it.
    if (everyone || (await readHeldLines(db, { content: row.content, ids })) !== null) {
      return refuse("held");
    }

    const { filled } = openContent(row.content);
    const made = madeSchema.parse(row.made);

    const areas = [
      made.contacts.length + made.studentEmails.length > 0 && ("contacts" as const),
      made.guardians.length > 0 && ("custody" as const),
      made.roles.length > 0 && ("roles" as const),
    ].filter((area) => area !== false);

    if (!areas.every((area) => may("change", area))) {
      return refuse("notYours");
    }

    const years = await db.query.schoolYears.findMany({
      columns: { id: true },
      where: {
        classes: {
          OR: [
            { id: { in: [...made.classes] } },
            { enrollments: { id: { in: [...made.enrollments] } } },
          ],
        },
      },
    });

    const states = await holdYears(
      db,
      years.map(({ id: yearId }) => yearId),
    );

    if ([...states.values()].includes("closed")) {
      return refuse("yearClosed");
    }

    const output = await undoList({ db, filled, made, savedAt: row.savedAt });

    foundRow(
      await db
        .update(tables.schoolImports)
        .set({ content: "", state: "undone" })
        .where(eq(tables.schoolImports.id, id))
        .returning({ id: tables.schoolImports.id }),
    );

    return { after: { importId: id, ...output }, before: null, output };
  },
  target,
  timeout: WHOLE_SCHOOL_MS,
});
