import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { libraryItemSchema, namedItemSchema } from "./library-contract";
import { NAMED_BY, findLibraryItem, toItemName, toLibraryItem } from "./shared-items";

/** One item of a curriculum a school brought itself, which only its people read. */
export const listOwnItem = defineSchoolList({
  area: "teaching",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ itemId: uuidSchema(), schoolId: uuidSchema() }),
  name: "listOwnItem",
  output: z.object({
    item: libraryItemSchema.nullable(),
    /** The library's name for its picture, which is read outside the school. */
    picture: z.string().nullable(),
  }),
  run: async ({ reach }, { itemId }) => {
    const row = await findLibraryItem(reach, itemId);
    return { item: row && toLibraryItem(row), picture: row?.picture ?? null };
  },
});

const searchedSchema = z.object({
  code: z.string().nullable(),
  curriculum: z.string(),
  grades: z.array(z.string()),
  id: z.string(),
  otherCodes: z.array(z.string()),
  parent: z.string().nullable(),
  /** The library's name for it. */
  picture: z.string().nullable(),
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
    const rows = await reach.curriculumItems.findMany({
      orderBy: { position: "asc" },
      with: { framework: { columns: { publisherId: true } } },
    });

    return {
      items: rows.map((row) => ({
        code: row.code,
        curriculum: row.framework.publisherId,
        grades: row.gradeKeys,
        id: row.id,
        otherCodes: row.otherCodes,
        parent: row.parentId,
        picture: row.picture,
        shortTitle: row.shortTitle,
        subjects: row.subjectKeys,
        teachable: row.isTeachable,
        text: row.text,
      })),
    };
  },
});

/** What stands for these in a list, when a school of theirs brought them or a teacher wrote them. */
export const listOwnItemNames = defineSchoolList({
  area: "teaching",
  from: () => "everySchool",
  input: z.strictObject({ itemIds: z.array(uuidSchema()) }),
  name: "listOwnItemNames",
  output: z.object({
    /** With the library's name for its picture. */
    items: z.array(namedItemSchema.extend({ picture: z.string().nullable() })),
  }),
  run: async ({ reach }, { itemIds }) => {
    const rows = await reach.curriculumItems.findMany({
      columns: { code: true, id: true, picture: true, shortTitle: true, text: true },
      where: { id: { in: itemIds } },
      with: { framework: NAMED_BY },
    });

    return { items: rows.map((row) => ({ ...toItemName(row), picture: row.picture })) };
  },
});
