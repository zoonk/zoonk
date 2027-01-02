import { z } from "zod";
import { seal, unseal } from "../access/seal";
import { type DuolingoRow, duolingoRow } from "./duolingo";
import { type ListAnswers } from "./list-contract";
import { type ListSheet } from "./read-list";
import { type ChosenColumns } from "./understand-list";

export const answersSchema = z.object({
  classForRest: z.object({ gradeKeys: z.array(z.string()).min(1), name: z.string() }).optional(),
  classes: z.record(z.string(), z.array(z.string())),
  emails: z.enum(["family", "students"]).optional(),
  language: z.enum(["learning", "home"]).optional(),
  names: z.enum(["byGrade", "together"]).optional(),
  pairs: z.enum(["grades", "section"]).optional(),
  rows: z.record(
    z.string(),
    z.object({
      birthDate: z.iso.date().nullable().optional(),
      gradeKey: z.string().optional(),
      name: z.string().optional(),
      skip: z.boolean().optional(),
    }),
  ),
  samePerson: z.record(z.string(), z.boolean()),
  teaches: z.array(z.string()).min(1).optional(),
}) satisfies z.ZodType<ListAnswers>;

/** What a heading was said to mean, by a person or a model. */
export const chosenSchema = z.record(
  z.string(),
  z.object({
    nth: z.int().min(1),
    of: z.enum(["father", "guardian", "mother", "person", "teacher"]),
    what: z.enum([
      "address",
      "birthDate",
      "calledName",
      "class",
      "email",
      "familyName",
      "givenName",
      "grade",
      "language",
      "name",
      "nameFamilyFirst",
      "officialNumber",
      "phone",
      "relation",
      "role",
      "rollNumber",
      "shift",
      "status",
      "subject",
    ]),
  }),
) satisfies z.ZodType<ChosenColumns>;

/** What someone the school already had got from the list, exactly as written, to take back if it's undone. */
const filledSchema = z.object({
  birthDate: z.iso.date().optional(),
  homeAddress: z.string().optional(),
  id: z.string(),
  /** Its last name, and the first name it had alone before the list brought the rest. */
  name: z
    .object({ familyName: z.string(), givenName: z.string(), wasGivenName: z.string() })
    .optional(),
  numbers: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
});

export type Filled = z.infer<typeof filledSchema>;

export type ImportContent = {
  answers: ListAnswers;
  chosen: ChosenColumns;
  /** The lines of Duolingo's own reports, which have no sheets. */
  duolingo?: DuolingoRow[];
  filled: Filled[];
  leftOut: string[];
  /** Which lines each person came from, by their id at the school. Nobody has one until the list is saved. */
  lines?: Record<string, string[]>;
  sheets: ListSheet[];
};

const sheetSchema = z.object({ name: z.string().nullable(), rows: z.array(z.array(z.string())) });

const contentSchema = z.object({
  answers: answersSchema,
  chosen: chosenSchema,
  duolingo: z.array(duolingoRow).optional(),
  filled: z.array(filledSchema),
  leftOut: z.array(z.string()),
  lines: z.record(z.string(), z.array(z.string())).optional(),
  sheets: z.array(sheetSchema),
}) satisfies z.ZodType<ImportContent>;

export function sealContent(content: ImportContent): string {
  return seal(JSON.stringify(content));
}

export function openContent(sealed: string): ImportContent {
  return contentSchema.parse(JSON.parse(unseal(sealed)));
}
