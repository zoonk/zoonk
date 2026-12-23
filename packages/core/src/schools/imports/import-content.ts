import { z } from "zod";
import { seal, unseal } from "../access/seal";
import { type ListAnswers } from "./list-contract";
import { type ListSheet } from "./read-list";
import { type ChosenColumns } from "./understand-list";

export const answersSchema = z.object({
  classForRest: z.object({ gradeKey: z.string(), name: z.string() }).optional(),
  classes: z.record(z.string(), z.array(z.string())),
  rows: z.record(
    z.string(),
    z.object({
      birthDate: z.iso.date().nullable().optional(),
      name: z.string().optional(),
      skip: z.boolean().optional(),
    }),
  ),
  samePerson: z.record(z.string(), z.boolean()),
}) satisfies z.ZodType<ListAnswers>;

/** What someone the school already had got from the list, to take back if it's undone. */
const filledSchema = z.object({
  birthDate: z.iso.date().optional(),
  givenName: z.string().optional(),
  id: z.string(),
  numberDigest: z.string().optional(),
  /** The first name it had alone, before the list brought the rest. */
  wasNamed: z.string().optional(),
});
export type Filled = z.infer<typeof filledSchema>;

export type ImportContent = {
  answers: ListAnswers;
  chosen: ChosenColumns;
  filled: Filled[];
  leftOut: string[];
  sheets: ListSheet[];
};

const columnSchema = z.custom<ChosenColumns[string]>((value) => typeof value === "object");
const sheetSchema = z.object({ name: z.string().nullable(), rows: z.array(z.array(z.string())) });

const contentSchema = z.object({
  answers: answersSchema,
  chosen: z.record(z.string(), columnSchema),
  filled: z.array(filledSchema),
  leftOut: z.array(z.string()),
  sheets: z.array(sheetSchema),
}) satisfies z.ZodType<ImportContent>;

export function sealContent(content: ImportContent): string {
  return seal(JSON.stringify(content));
}

export function openContent(sealed: string): ImportContent {
  return contentSchema.parse(JSON.parse(unseal(sealed)));
}
