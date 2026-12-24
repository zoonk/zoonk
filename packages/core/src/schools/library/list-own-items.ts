import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type LibraryItem, findLibraryItem, toLibraryItem } from "./shared-items";

const itemSchema = z.custom<LibraryItem>((value) => typeof value === "object");

/** One item of a curriculum a school brought itself, which only its people read. */
export const listOwnItem = defineSchoolList({
  area: "teaching",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ itemId: uuidSchema(), schoolId: uuidSchema() }),
  name: "listOwnItem",
  output: z.object({ item: itemSchema.nullable() }),
  run: async ({ reach }, { itemId }) => {
    const row = await findLibraryItem(reach, itemId);
    return { item: row && toLibraryItem(row) };
  },
});

const searchedSchema = z.object({
  code: z.string().nullable(),
  curriculum: z.string(),
  grades: z.array(z.string()),
  id: z.string(),
  otherCodes: z.array(z.string()),
  parent: z.string().nullable(),
  shortTitle: z.string().nullable(),
  subjects: z.array(z.string()),
  teachable: z.boolean(),
  text: z.string(),
});
export type SearchedItem = z.output<typeof searchedSchema>;

/** Everything in the curricula a school brought itself, to be searched and put in order. */
export const listOwnItems = defineSchoolList({
  area: "teaching",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listOwnItems",
  output: z.object({ items: z.array(searchedSchema) }),
  run: async ({ reach }) => {
    const rows = await reach.curriculumItem.findMany({
      include: { framework: { select: { publisherId: true } } },
      orderBy: { position: "asc" },
    });

    return {
      items: rows.map((row) => ({
        code: row.code,
        curriculum: row.framework.publisherId,
        grades: row.gradeKeys,
        id: row.id,
        otherCodes: row.otherCodes,
        parent: row.parentId,
        shortTitle: row.shortTitle,
        subjects: row.subjectKeys,
        teachable: row.isTeachable,
        text: row.text,
      })),
    };
  },
});
