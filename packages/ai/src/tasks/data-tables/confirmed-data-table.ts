import { z } from "zod";

/**
 * A cell of an official table that code rebuilt from the fetched artifact (a CSV, a JSON record, an
 * HTML or office table cell). `printed` is the cell as published; `value` is null when the cell is
 * missing or suppressed, which is never drawn as zero.
 */
export const dataObservationSchema = z.object({
  id: z.string(),
  row: z.string(),
  /** The column header when the table has several measures or periods; null for one column. */
  column: z.string().nullable(),
  printed: z.string(),
  value: z.number().nullable(),
  status: z.enum(["value", "missing", "suppressed"]),
});

/**
 * An official table confirmed once and shared by every lesson, set and question that shows it.
 * Its publication, population and period each appear in text fetched from the official domains,
 * and its labels are in the publisher's language (`language`).
 */
export const confirmedDataTableSchema = z.object({
  id: z.string(),
  publisher: z.string(),
  publication: z.string(),
  title: z.string(),
  measure: z.string(),
  population: z.string().nullable(),
  geography: z.string().nullable(),
  period: z.string(),
  unit: z.string().nullable(),
  language: z.string(),
  /** The official page a learner opens from the caption. */
  url: z.string(),
  sourceId: z.string(),
  sourceHash: z.string(),
  observations: z.array(dataObservationSchema).min(2),
});

export type DataObservation = z.infer<typeof dataObservationSchema>;
export type ConfirmedDataTable = z.infer<typeof confirmedDataTableSchema>;
